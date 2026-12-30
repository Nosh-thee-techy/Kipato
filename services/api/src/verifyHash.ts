import type { ChainReceipt } from "./chain.js";

export type VerifyEvent = {
  txHash: string;
  ledgerClosedAt: string;
  thresholdKes?: string | null;
  nMonths?: number | null;
};

export function eventMatchesReceipt(event: VerifyEvent, receipt: ChainReceipt): boolean {
  const closedAt = Math.floor(new Date(event.ledgerClosedAt).getTime() / 1000);
  if (Math.abs(closedAt - Number(receipt.verifiedAt)) > 2) return false;
  if (event.thresholdKes != null && String(event.thresholdKes) !== receipt.thresholdKes) return false;
  if (event.nMonths != null && Number(event.nMonths) !== receipt.nMonths) return false;
  return true;
}

/** Pick the verify hash from decoded contract events. A mismatch returns null. */
export function selectVerifyTxHash(events: VerifyEvent[], receipt: ChainReceipt): string | null {
  const match = events.find((event) => event.txHash && eventMatchesReceipt(event, receipt));
  return match?.txHash ?? null;
}
