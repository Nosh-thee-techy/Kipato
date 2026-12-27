import { describe, expect, it } from "vitest";
import { selectVerifyTxHash, type VerifyEvent } from "./verifyHash.js";
import type { ChainReceipt } from "./chain.js";

const receipt: ChainReceipt = {
  walletHex: "aa".repeat(32),
  thresholdKes: "30000",
  nMonths: 3,
  firstMonth: 202609,
  issuerIdHex: "bb".repeat(32),
  verifiedAt: "1766800000",
};

function event(overrides: Partial<VerifyEvent> = {}): VerifyEvent {
  return {
    txHash: "c".repeat(64),
    ledgerClosedAt: new Date(1766800000 * 1000).toISOString(),
    thresholdKes: "30000",
    nMonths: 3,
    ...overrides,
  };
}

describe("selectVerifyTxHash", () => {
  it("returns the hash when the event matches the receipt", () => {
    expect(selectVerifyTxHash([event()], receipt)).toBe("c".repeat(64));
  });

  it("returns null when no event matches the receipt time", () => {
    expect(
      selectVerifyTxHash(
        [event({ ledgerClosedAt: new Date(1766800100 * 1000).toISOString() })],
        receipt,
      ),
    ).toBeNull();
  });

  it("returns null when the event threshold does not match", () => {
    expect(selectVerifyTxHash([event({ thresholdKes: "45000" })], receipt)).toBeNull();
  });

  it("returns null when there are no events", () => {
    expect(selectVerifyTxHash([], receipt)).toBeNull();
  });
});
