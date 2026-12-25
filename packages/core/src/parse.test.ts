import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseStatementText } from "./parse.js";
import { buildIncomeProfile, clearsThreshold, lastNMonths } from "./profile.js";

const samples = join(dirname(fileURLToPath(import.meta.url)), "../../../samples");

describe("parseStatementText", () => {
  it("reads paid-in rows and ignores noise, reversals and Fuliza", () => {
    const text = `
M-PESA STATEMENT (synthetic)
Customer: Test
Receipt  Completion time  Details  Status  Paid in  Withdrawn  Balance
QA10AA07  2026-09-28 08:05  Customer Transfer from 254700000301 - ACME DIGITAL LTD  Completed  Paid in 45000.00  Balance 46790.00
QA10AA01  2026-09-02 08:12  Pay Bill to 888001 - GREENVIEW APARTMENTS Acc. RENT  Completed  Withdrawn 15000.00  Balance 7400.00
QA10AA15  2026-09-06 14:17  Fuliza M-PESA used. Outstanding Fuliza M-PESA balance 500.00  Completed
QA99RV01  2026-09-19 08:01  Reversal of transaction QA10AA06  Completed  Balance 2640.00
`.trim();
    const txs = parseStatementText(text);
    expect(txs).toHaveLength(2);
    expect(txs[0]?.direction).toBe("out");
    expect(txs[0]?.amountCents).toBe(1_500_000n);
    expect(txs[1]?.direction).toBe("in");
    expect(txs[1]?.amountCents).toBe(4_500_000n);
  });

  it("builds a profile from the Amina sample and clears 45,000 for three months", () => {
    const text = readFileSync(join(samples, "amina-statement.txt"), "utf8");
    const profile = buildIncomeProfile(parseStatementText(text));
    expect(profile.months).toHaveLength(3);
    expect(profile.steadiness).toBe("steady");
    expect(clearsThreshold(lastNMonths(profile, 3), 45_000n)).toBe(true);
  });

  it("marks Brian below the same rent threshold", () => {
    const text = readFileSync(join(samples, "brian-statement.txt"), "utf8");
    const profile = buildIncomeProfile(parseStatementText(text));
    expect(clearsThreshold(lastNMonths(profile, 3), 45_000n)).toBe(false);
  });
});
