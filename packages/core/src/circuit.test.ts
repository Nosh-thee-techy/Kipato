import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Noir } from "@noir-lang/noir_js";
import { describe, expect, it } from "vitest";
import { hexToBytes } from "./bytes.js";
import { monthId } from "./fields.js";
import { publicInputs, signMonthlyTotals } from "./issuer.js";

const circuitPath = join(dirname(fileURLToPath(import.meta.url)), "../../../circuits/income/target/income.json");
const wallet = Uint8Array.from({ length: 32 }, () => 0x11);
const nonce = Uint8Array.from({ length: 32 }, () => 0x22);

function hexBytes(hex: string): number[] {
  return [...hexToBytes(hex)];
}

async function executeClaim(amounts: bigint[], thresholdKes: bigint) {
  const months = [
    { month: "2026-09", amountKes: amounts[0]! },
    { month: "2026-10", amountKes: amounts[1]! },
    { month: "2026-11", amountKes: amounts[2]! },
  ];
  const signed = await signMonthlyTotals(months, wallet, nonce, 1_893_456_000n, thresholdKes);
  const pubs = publicInputs({
    wallet,
    thresholdKes,
    nMonths: 3,
    firstMonth: "2026-09",
    issuerId: signed.issuerId,
    nonce,
    expiry: 1_893_456_000n,
  });
  const circuit = JSON.parse(readFileSync(circuitPath, "utf8"));
  const noir = new Noir(circuit);
  return noir.execute({
    amounts: [...amounts.map(String), "0", "0", "0"],
    salts: [...signed.salts, "0", "0", "0"],
    months: [String(monthId("2026-09")), String(monthId("2026-10")), String(monthId("2026-11")), "0", "0", "0"],
    pubkey_x: hexBytes(signed.pubkeyXHex),
    pubkey_y: hexBytes(signed.pubkeyYHex),
    signature: hexBytes(signed.signatureHex),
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
}

describe("income circuit", () => {
  it("accepts a signed claim where every month meets the threshold", async () => {
    const result = await executeClaim([48_000n, 47_000n, 50_000n], 45_000n);
    expect(result.witness.length).toBeGreaterThan(0);
  });

  it("rejects a signed claim with one month below the threshold", async () => {
    await expect(executeClaim([48_000n, 47_000n, 22_000n], 45_000n)).rejects.toThrow();
  });
});
