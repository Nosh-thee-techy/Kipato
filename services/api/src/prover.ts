import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Noir } from "@noir-lang/noir_js";
import { BackendType, Barretenberg, UltraHonkBackend } from "@aztec-foundation/bb.js";
import {
  MAX_MONTHS,
  bytesToHex,
  concatPublicInputs,
  hexToBytes,
  monthId,
  publicInputs,
  type SignedIncome,
} from "@kipato/core";

const circuitPath = join(dirname(fileURLToPath(import.meta.url)), "../../../circuits/income/target/income.json");

export type ProveRequest = {
  signed: SignedIncome;
  walletHex: string;
  nonceHex: string;
  expiry: string;
  thresholdKes: string;
};

export type ProveResult = {
  simulatedIssuer: true;
  issuerLabel: string;
  issuerIdHex: string;
  walletHex: string;
  nonceHex: string;
  expiry: string;
  thresholdKes: string;
  nMonths: number;
  firstMonth: number;
  proofHex: string;
  publicInputsHex: string;
};

function padMonths(signed: SignedIncome) {
  const amounts: string[] = [];
  const salts: string[] = [];
  const months: string[] = [];
  for (let i = 0; i < MAX_MONTHS; i += 1) {
    const row = signed.months[i];
    amounts.push(row ? row.amountKes.toString() : "0");
    salts.push(signed.salts[i] ?? "0");
    months.push(row ? String(monthId(row.month)) : "0");
  }
  return { amounts, salts, months };
}

function hexToNumberBytes(hex: string): number[] {
  return [...hexToBytes(hex)];
}

export async function proveIncome(request: ProveRequest): Promise<ProveResult> {
  const circuit = JSON.parse(readFileSync(circuitPath, "utf8"));
  const pubs = publicInputs({
    wallet: hexToBytes(request.walletHex),
    thresholdKes: BigInt(request.thresholdKes),
    nMonths: request.signed.months.length,
    firstMonth: request.signed.months[0]!.month,
    issuerId: request.signed.issuerId,
    nonce: hexToBytes(request.nonceHex),
    expiry: BigInt(request.expiry),
  });
  const padded = padMonths(request.signed);

  // Solve the witness. Monthly amounts stay inside this process.
  const noir = new Noir(circuit);
  const { witness } = await noir.execute({
    amounts: padded.amounts,
    salts: padded.salts,
    months: padded.months,
    pubkey_x: hexToNumberBytes(request.signed.pubkeyXHex),
    pubkey_y: hexToNumberBytes(request.signed.pubkeyYHex),
    signature: hexToNumberBytes(request.signed.signatureHex),
    wallet_0: pubs[0],
    wallet_1: pubs[1],
    threshold: pubs[2],
    n_months: pubs[3],
    first_month: pubs[4],
    issuer_id: pubs[5],
    nonce_0: pubs[6],
    nonce_1: pubs[7],
    expiry: pubs[8],
  });

  const api = await Barretenberg.new({ backend: BackendType.Wasm });
  try {
    const backend = new UltraHonkBackend(circuit.bytecode, api);
    const proofData = await backend.generateProof(witness, { verifierTarget: "evm" });
    const ok = await backend.verifyProof(proofData, { verifierTarget: "evm" });
    if (!ok) throw new Error("local UltraHonk verification failed");
    return {
      simulatedIssuer: true,
      issuerLabel: request.signed.issuerLabel,
      issuerIdHex: bytesToHex(
        (() => {
          const hex = BigInt(request.signed.issuerId).toString(16).padStart(64, "0");
          return hexToBytes(hex);
        })(),
      ),
      walletHex: request.walletHex,
      nonceHex: request.nonceHex,
      expiry: request.expiry,
      thresholdKes: request.thresholdKes,
      nMonths: request.signed.months.length,
      firstMonth: monthId(request.signed.months[0]!.month),
      proofHex: bytesToHex(proofData.proof),
      publicInputsHex: bytesToHex(concatPublicInputs(pubs)),
    };
  } finally {
    await api.destroy();
  }
}
