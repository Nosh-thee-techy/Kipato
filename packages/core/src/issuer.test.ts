import { describe, expect, it } from "vitest";
import { bytes32ToFieldPair, fieldToBytes32 } from "./fields.js";
import { publicInputs, signMonthlyTotals } from "./issuer.js";

const wallet = Uint8Array.from({ length: 32 }, () => 0x11);
const nonce = Uint8Array.from({ length: 32 }, () => 0x22);

describe("simulated issuer", () => {
  it("signs consecutive monthly totals and binds wallet, nonce and threshold", async () => {
    const signed = await signMonthlyTotals(
      [
        { month: "2026-09", amountKes: 48_000n },
        { month: "2026-10", amountKes: 47_000n },
        { month: "2026-11", amountKes: 50_000n },
      ],
      wallet,
      nonce,
      1_893_456_000n,
      45_000n,
    );
    expect(signed.simulated).toBe(true);
    expect(signed.issuerLabel).toMatch(/SIMULATED/);
    expect(signed.signatureHex).toHaveLength(128);
    expect(Object.keys(signed)).not.toContain("issuerSecretHex");

    const pubs = publicInputs({
      wallet,
      thresholdKes: 45_000n,
      nMonths: 3,
      firstMonth: "2026-09",
      issuerId: signed.issuerId,
      nonce,
      expiry: 1_893_456_000n,
    });
    expect(pubs).toHaveLength(9);
    const [wallet0, wallet1] = bytes32ToFieldPair(wallet);
    expect(pubs[0]).toBe(wallet0);
    expect(pubs[1]).toBe(wallet1);
    expect(pubs[2]).toBe("45000");
    expect(fieldToBytes32(pubs[5]!)).toHaveLength(32);
  });

  it("rejects a gap between months", async () => {
    await expect(
      signMonthlyTotals(
        [
          { month: "2026-09", amountKes: 48_000n },
          { month: "2026-11", amountKes: 50_000n },
        ],
        wallet,
        nonce,
        1_893_456_000n,
        45_000n,
      ),
    ).rejects.toThrow(/consecutive/);
  });
});
