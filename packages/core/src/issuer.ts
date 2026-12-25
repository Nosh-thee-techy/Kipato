import { secp256k1 } from "@noble/curves/secp256k1";
import { bytesToHex, hexToBytes, randomBytes } from "./bytes.js";
import { bytes32ToFieldPair, fieldToBytes32, monthId, nextMonthId } from "./fields.js";
import { poseidon2 } from "./poseidon.js";

export const MAX_MONTHS = 6;
export const SIMULATED_ISSUER_LABEL = "SIMULATED issuer — signs the monthly totals it is given";

export type MonthTotal = {
  month: string;
  amountKes: bigint;
};

export type SignedIncome = {
  simulated: true;
  issuerLabel: string;
  issuerPublicKeyHex: string;
  issuerId: string;
  months: MonthTotal[];
  salts: string[];
  signatureHex: string;
  pubkeyXHex: string;
  pubkeyYHex: string;
};

function pubkeyParts(secret: Uint8Array): { x: Uint8Array; y: Uint8Array; uncompressed: Uint8Array } {
  const uncompressed = secp256k1.getPublicKey(secret, false);
  return { x: uncompressed.subarray(1, 33), y: uncompressed.subarray(33, 65), uncompressed };
}

export async function issuerIdFromPublicKey(pubkeyX: Uint8Array, pubkeyY: Uint8Array): Promise<bigint> {
  const [x0, x1] = bytes32ToFieldPair(pubkeyX);
  const [y0, y1] = bytes32ToFieldPair(pubkeyY);
  return poseidon2([x0, x1, y0, y1]);
}

export async function monthCommitment(month: string, amountKes: bigint, salt: bigint): Promise<bigint> {
  return poseidon2([monthId(month), amountKes, salt]);
}

export async function summaryDigest(args: {
  nMonths: number;
  wallet: Uint8Array;
  nonce: Uint8Array;
  expiry: bigint;
  thresholdKes: bigint;
  firstMonth: string;
  commitments: bigint[];
}): Promise<bigint> {
  const [wallet0, wallet1] = bytes32ToFieldPair(args.wallet);
  const [nonce0, nonce1] = bytes32ToFieldPair(args.nonce);
  const fields: Array<string | number | bigint> = [
    0x6b697061746fn,
    args.nMonths,
    wallet0,
    wallet1,
    nonce0,
    nonce1,
    args.expiry,
    args.thresholdKes,
    monthId(args.firstMonth),
  ];
  for (let i = 0; i < MAX_MONTHS; i += 1) {
    fields.push(args.commitments[i] ?? 0n);
  }
  return poseidon2(fields);
}

/** Simulated issuer. Signs whatever monthly totals it is given. */
export async function signMonthlyTotals(
  months: MonthTotal[],
  wallet: Uint8Array,
  nonce: Uint8Array,
  expiry: bigint,
  thresholdKes: bigint,
  issuerSecret = randomBytes(32),
): Promise<SignedIncome> {
  if (months.length < 1 || months.length > MAX_MONTHS) {
    throw new Error("month count must be 1 to 6");
  }
  for (let i = 1; i < months.length; i += 1) {
    if (monthId(months[i]!.month) !== nextMonthId(monthId(months[i - 1]!.month))) {
      throw new Error("months must be consecutive");
    }
  }

  const salts = months.map(() => BigInt(`0x${bytesToHex(randomBytes(16))}`));
  const commitments: bigint[] = [];
  for (let i = 0; i < months.length; i += 1) {
    commitments.push(await monthCommitment(months[i]!.month, months[i]!.amountKes, salts[i]!));
  }

  const digest = await summaryDigest({
    nMonths: months.length,
    wallet,
    nonce,
    expiry,
    thresholdKes,
    firstMonth: months[0]!.month,
    commitments,
  });

  const { x, y } = pubkeyParts(issuerSecret);
  const signature = secp256k1.sign(fieldToBytes32(digest), issuerSecret, { prehash: false, lowS: true });
  const issuerId = await issuerIdFromPublicKey(x, y);

  // The issuer secret stays on the server. The signed summary is enough to prove.
  return {
    simulated: true,
    issuerLabel: SIMULATED_ISSUER_LABEL,
    issuerPublicKeyHex: bytesToHex(secp256k1.getPublicKey(issuerSecret, true)),
    issuerId: issuerId.toString(),
    months,
    salts: salts.map((salt) => salt.toString()),
    signatureHex: bytesToHex(signature.toCompactRawBytes()),
    pubkeyXHex: bytesToHex(x),
    pubkeyYHex: bytesToHex(y),
  };
}

export function publicInputs(args: {
  wallet: Uint8Array;
  thresholdKes: bigint;
  nMonths: number;
  firstMonth: string;
  issuerId: string;
  nonce: Uint8Array;
  expiry: bigint;
}): string[] {
  const [wallet0, wallet1] = bytes32ToFieldPair(args.wallet);
  const [nonce0, nonce1] = bytes32ToFieldPair(args.nonce);
  return [
    wallet0,
    wallet1,
    args.thresholdKes.toString(),
    String(args.nMonths),
    String(monthId(args.firstMonth)),
    args.issuerId,
    nonce0,
    nonce1,
    args.expiry.toString(),
  ];
}

export { hexToBytes };
