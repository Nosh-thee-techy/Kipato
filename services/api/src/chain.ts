import {
  Contract,
  Keypair,
  Networks,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import { hexToBytes, testnetExplorerTxUrl } from "@kipato/core";
import { env } from "./env.js";

const networkPassphrase = Networks.TESTNET;

export type IncomeProofBundle = {
  expectedWalletHex: string;
  walletHex: string;
  thresholdKes: string;
  nMonths: number;
  firstMonth: number;
  issuerIdHex: string;
  nonceHex: string;
  expiry: string;
  proofHex: string;
  publicInputsHex: string;
};

export type ChainVerifyResult = {
  pass: boolean;
  txHash: string;
  explorer: string;
};

function bytesVal(hex: string) {
  return nativeToScVal(Buffer.from(hexToBytes(hex)), { type: "bytes" });
}

export type ChainReceipt = {
  walletHex: string;
  thresholdKes: string;
  nMonths: number;
  firstMonth: number;
  issuerIdHex: string;
  verifiedAt: string;
};

function hexFromUnknown(value: unknown): string {
  if (typeof value === "string") return value.replace(/^0x/, "");
  if (value instanceof Uint8Array) return Buffer.from(value).toString("hex");
  if (Buffer.isBuffer(value)) return value.toString("hex");
  throw new Error("receipt field was not bytes");
}

async function simulateCall(method: string, ...args: unknown[]) {
  if (!env.contractId) throw new Error("CONTRACT_ID is not set. Run npm run setup.");
  if (!env.deployerSecret) throw new Error("DEPLOYER_SECRET is not set. Run npm run setup.");

  const server = new rpc.Server(env.rpc);
  const source = Keypair.fromSecret(env.deployerSecret);
  const account = await server.getAccount(source.publicKey());
  const contract = new Contract(env.contractId);
  const tx = new TransactionBuilder(account, {
    fee: "1000000",
    networkPassphrase,
  })
    .addOperation(contract.call(method, ...(args as never[])))
    .setTimeout(30)
    .build();

  const simulated = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(simulated)) {
    throw new Error(`${method} read failed: ${simulated.error}`);
  }
  return simulated.result?.retval ? scValToNative(simulated.result.retval) : null;
}

/** Free read of is_trusted. A removed issuer is an expired signer on the passport. */
export async function readTrusted(issuerIdHex: string): Promise<boolean> {
  const raw = await simulateCall("is_trusted", bytesVal(issuerIdHex));
  return Boolean(raw);
}

function topicXdr(value: unknown, type: "symbol" | "bytes"): string {
  return nativeToScVal(value, { type }).toXDR("base64");
}

function eventMatchesReceipt(event: rpc.Api.EventResponse, receipt: ChainReceipt): boolean {
  const closedAt = Math.floor(new Date(event.ledgerClosedAt).getTime() / 1000);
  if (Math.abs(closedAt - Number(receipt.verifiedAt)) > 2) return false;
  const payload = event.value ? scValToNative(event.value) : null;
  if (!payload) return true;
  const threshold = Array.isArray(payload) ? payload[0] : payload.threshold_kes ?? payload[0];
  const months = Array.isArray(payload) ? payload[1] : payload.n_months ?? payload[1];
  if (threshold != null && String(threshold) !== receipt.thresholdKes) return false;
  if (months != null && Number(months) !== receipt.nMonths) return false;
  return true;
}

/** Recover the verify transaction hash from contract events when the API no longer has it in memory. */
export async function findVerifyTxHash(receipt: ChainReceipt): Promise<string | null> {
  if (!env.contractId) throw new Error("CONTRACT_ID is not set. Run npm run setup.");

  const server = new rpc.Server(env.rpc);
  const latest = await server.getLatestLedger();
  const health = await server.getHealth();
  const ageSec = Math.max(0, Math.floor(Date.now() / 1000) - Number(receipt.verifiedAt));
  const estimatedLedgers = Math.ceil(ageSec / 4) + 400;
  const startLedger = Math.max(health.oldestLedger, latest.sequence - estimatedLedgers);
  const filters = [
    {
      type: "contract" as const,
      contractIds: [env.contractId],
      topics: [[topicXdr("verified", "symbol"), topicXdr(Buffer.from(hexToBytes(receipt.walletHex)), "bytes")]],
    },
  ];

  let cursor: string | undefined;
  for (let page = 0; page < 8; page += 1) {
    const response = cursor
      ? await server.getEvents({ filters, cursor, limit: 100 })
      : await server.getEvents({ filters, startLedger, limit: 100 });
    const match = response.events.find((event) => eventMatchesReceipt(event, receipt));
    if (match?.txHash) return match.txHash;
    if (!response.events.length || !response.cursor || response.cursor === cursor) break;
    cursor = response.cursor;
  }
  return null;
}

/** Free read of get_receipt. No signing. A missing receipt returns null. */
export async function readReceipt(nonceHex: string): Promise<ChainReceipt | null> {
  if (!env.contractId) throw new Error("CONTRACT_ID is not set. Run npm run setup.");
  if (!env.deployerSecret) throw new Error("DEPLOYER_SECRET is not set. Run npm run setup.");

  const raw = await simulateCall("get_receipt", bytesVal(nonceHex));
  if (raw == null) return null;
  return {
    walletHex: hexFromUnknown(raw.wallet),
    thresholdKes: String(raw.threshold_kes),
    nMonths: Number(raw.n_months),
    firstMonth: Number(raw.first_month),
    issuerIdHex: hexFromUnknown(raw.issuer_id),
    verifiedAt: String(raw.verified_at),
  };
}

export async function verifyOnChain(proof: IncomeProofBundle): Promise<ChainVerifyResult> {
  if (!env.contractId) throw new Error("CONTRACT_ID is not set. Run npm run setup.");
  if (!env.deployerSecret) throw new Error("DEPLOYER_SECRET is not set. Run npm run setup.");

  const server = new rpc.Server(env.rpc);
  const source = Keypair.fromSecret(env.deployerSecret);
  const account = await server.getAccount(source.publicKey());
  const contract = new Contract(env.contractId);

  const tx = new TransactionBuilder(account, {
    fee: "1000000",
    networkPassphrase,
  })
    .addOperation(
      contract.call(
        "verify",
        bytesVal(proof.expectedWalletHex),
        bytesVal(proof.walletHex),
        nativeToScVal(BigInt(proof.thresholdKes), { type: "u64" }),
        nativeToScVal(proof.nMonths, { type: "u32" }),
        nativeToScVal(proof.firstMonth, { type: "u32" }),
        bytesVal(proof.issuerIdHex),
        bytesVal(proof.nonceHex),
        nativeToScVal(BigInt(proof.expiry), { type: "u64" }),
        bytesVal(proof.proofHex),
        bytesVal(proof.publicInputsHex),
      ),
    )
    .setTimeout(60)
    .build();

  const prepared = await server.prepareTransaction(tx);
  prepared.sign(source);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") {
    throw new Error(`contract submit failed: ${sent.errorResult?.toXDR("base64") ?? sent.status}`);
  }

  const hash = sent.hash;
  for (let i = 0; i < 30; i += 1) {
    const got = await server.getTransaction(hash);
    if (got.status === "SUCCESS") {
      const value = got.returnValue ? scValToNative(got.returnValue) : null;
      return {
        pass: Boolean(value?.pass ?? true),
        txHash: hash,
        explorer: testnetExplorerTxUrl(hash),
      };
    }
    if (got.status === "FAILED") {
      throw new Error("contract verification transaction failed");
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("timed out waiting for Stellar confirmation");
}
