import { sha256 } from "@noble/hashes/sha256";
import { concatBytes, u64be, utf8 } from "./bytes.js";

export type MonthOpening = {
  month: string;
  amountKes: bigint;
  saltHex: string;
};

export type MonthCommitment = {
  month: string;
  commitmentHex: string;
};

const MONTH_DOMAIN = utf8("kipato-month-v1");
const SUMMARY_DOMAIN = utf8("kipato-summary-v1");

export function commitMonth(month: string, amountKes: bigint, salt: Uint8Array): Uint8Array {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error("month must be YYYY-MM");
  if (salt.length !== 32) throw new Error("salt must be 32 bytes");
  if (amountKes < 0n) throw new Error("amount must be a whole number of shillings");
  return sha256(concatBytes(MONTH_DOMAIN, utf8(month), u64be(amountKes), salt));
}

export function encodeSummary(commitments: MonthCommitment[]): Uint8Array {
  const parts: Uint8Array[] = [SUMMARY_DOMAIN, utf8(String(commitments.length).padStart(2, "0"))];
  for (const item of commitments) {
    if (!/^\d{4}-\d{2}$/.test(item.month)) throw new Error("month must be YYYY-MM");
    const commitment = hexToFixed(item.commitmentHex, 32);
    parts.push(utf8(item.month), commitment);
  }
  return concatBytes(...parts);
}

export function summaryDigest(commitments: MonthCommitment[]): Uint8Array {
  return sha256(encodeSummary(commitments));
}

function hexToFixed(hex: string, length: number): Uint8Array {
  const cleaned = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (cleaned.length !== length * 2) throw new Error(`expected ${length} bytes`);
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) {
    out[i] = Number.parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}
