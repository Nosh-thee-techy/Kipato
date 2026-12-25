import { describe, expect, it } from "vitest";
import { hexToBytes } from "./bytes.js";
import { issueSummary, proveThreshold, publicProofView, verifyThresholdProof } from "./proof.js";

const issuer = hexToBytes("11".repeat(32));
const prover = hexToBytes("22".repeat(32));

describe("threshold proof", () => {
  it("passes when every month clears the threshold and hides amounts from the public view", () => {
    const summary = issueSummary(
      [
        { month: "2026-09", amountKes: 48_000n },
        { month: "2026-10", amountKes: 47_000n },
        { month: "2026-11", amountKes: 50_000n },
      ],
      issuer,
    );
    const proof = proveThreshold(summary, 45_000n, 3, prover);
    expect(proof.pass).toBe(true);
    expect(verifyThresholdProof(proof)).toBe(true);
    const view = publicProofView(proof);
    expect(JSON.stringify(view)).not.toMatch(/48000|47000|50000|salt/i);
  });

  it("fails when one month is short, and still verifies as a valid fail proof", () => {
    const summary = issueSummary(
      [
        { month: "2026-09", amountKes: 28_000n },
        { month: "2026-10", amountKes: 31_000n },
        { month: "2026-11", amountKes: 22_000n },
      ],
      issuer,
    );
    const proof = proveThreshold(summary, 45_000n, 3, prover);
    expect(proof.pass).toBe(false);
    expect(verifyThresholdProof(proof)).toBe(true);
  });
});
