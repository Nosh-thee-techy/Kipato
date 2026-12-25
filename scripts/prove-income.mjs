// Build a ZK UltraHonk proof for the income circuit.
// Native `bb` 6.1.0 crashes on this machine, so proving uses bb.js WASM.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Noir } from "@noir-lang/noir_js";
import { BackendType, Barretenberg, UltraHonkBackend } from "@aztec-foundation/bb.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const circuitDir = path.join(root, "circuits", "income");
const artifactPath = path.join(circuitDir, "target", "income.json");
const outDir = path.join(circuitDir, "target");

function parseToml(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^([a-z0-9_]+)\s*=\s*(.+)$/i);
    if (!match) continue;
    const key = match[1];
    const raw = match[2].trim();
    if (raw.startsWith("[")) {
      values[key] = raw
        .slice(1, -1)
        .split(",")
        .map((item) => item.trim().replaceAll('"', ""))
        .filter(Boolean);
    } else {
      values[key] = raw.replaceAll('"', "");
    }
  }
  return values;
}

function flattenPublicInputs(fields) {
  const out = new Uint8Array(fields.length * 32);
  for (let i = 0; i < fields.length; i += 1) {
    const hex = BigInt(fields[i]).toString(16).padStart(64, "0");
    out.set(Buffer.from(hex, "hex"), i * 32);
  }
  return out;
}

const started = Date.now();
const circuit = JSON.parse(await readFile(artifactPath, "utf8"));
const prover = parseToml(await readFile(path.join(circuitDir, "Prover.toml"), "utf8"));

// Solve the witness from the signed monthly totals. Amounts stay private.
const noir = new Noir(circuit);
const { witness } = await noir.execute({
  amounts: prover.amounts,
  salts: prover.salts,
  months: prover.months,
  pubkey_x: prover.pubkey_x.map((v) => Number(v)),
  pubkey_y: prover.pubkey_y.map((v) => Number(v)),
  signature: prover.signature.map((v) => Number(v)),
  wallet_0: prover.wallet_0,
  wallet_1: prover.wallet_1,
  threshold: prover.threshold,
  n_months: prover.n_months,
  first_month: prover.first_month,
  issuer_id: prover.issuer_id,
  nonce_0: prover.nonce_0,
  nonce_1: prover.nonce_1,
  expiry: prover.expiry,
});

const api = await Barretenberg.new({ backend: BackendType.Wasm });
const backend = new UltraHonkBackend(circuit.bytecode, api);
const proofData = await backend.generateProof(witness, { verifierTarget: "evm" });
const vk = await backend.getVerificationKey({ verifierTarget: "evm" });
const locallyValid = await backend.verifyProof(proofData, { verifierTarget: "evm" });
if (!locallyValid) throw new Error("income proof failed local UltraHonk verification");

await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "proof"), proofData.proof);
await writeFile(path.join(outDir, "vk"), vk);
await writeFile(path.join(outDir, "public_inputs"), flattenPublicInputs(proofData.publicInputs));

console.log("income proof written");
console.log(`proof_bytes=${proofData.proof.length}`);
console.log(`vk_bytes=${vk.length}`);
console.log(`public_inputs=${proofData.publicInputs.length}`);
console.log(`prove_ms=${Date.now() - started}`);

await api.destroy();
