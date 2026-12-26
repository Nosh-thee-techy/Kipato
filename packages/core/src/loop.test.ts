import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { askMoney } from "./ask.js";
import { classifyIncome, labelStatement, ownNumberFromStatement } from "./classify.js";
import { provableMonthlyIncome, restockCycleDays, weeklyInOut } from "./flow.js";
import { checkOrder } from "./orders.js";
import { parseStatementText } from "./parse.js";
import { buildIncomeProfile } from "./profile.js";

const samples = join(dirname(fileURLToPath(import.meta.url)), "../../../samples");

function wanjiruTxs() {
  return parseStatementText(readFileSync(join(samples, "wanjiru-statement.txt"), "utf8"));
}

describe("classifyIncome", () => {
  it("labels Fuliza as a loan so it cannot inflate a proof", () => {
    const loan = wanjiruTxs().find((tx) => /fuliza/i.test(tx.details));
    expect(loan).toBeTruthy();
    expect(classifyIncome(loan!, { ownNumber: "254700000210" })).toBe("loan");
  });

  it("labels a transfer from the seller's own number as own", () => {
    const own = wanjiruTxs().find((tx) => tx.details.includes("254700000210"));
    expect(own).toBeTruthy();
    expect(classifyIncome(own!, { ownNumber: "254700000210" })).toBe("own");
  });

  it("labels a refund as a refund", () => {
    const refund = wanjiruTxs().find((tx) => /refund/i.test(tx.details));
    expect(refund).toBeTruthy();
    expect(classifyIncome(refund!, {})).toBe("refund");
  });

  it("labels a customer payment as a sale", () => {
    const sale = wanjiruTxs().find((tx) => tx.id.startsWith("WAN09SL001"));
    expect(classifyIncome(sale!, { ownNumber: "254700000210" })).toBe("sale");
  });

  it("upgrades a verified receipt to a sale even if the text looks like a loan", () => {
    const loan = wanjiruTxs().find((tx) => /fuliza/i.test(tx.details))!;
    const receipt = loan.id.split("-")[0]!;
    expect(classifyIncome(loan, { verifiedReceipts: [receipt] })).toBe("sale");
  });

  it("keeps a one-tap override", () => {
    const txs = wanjiruTxs();
    const sale = txs.find((tx) => tx.id.startsWith("WAN09SL001"))!;
    const labels = labelStatement(txs, { ownNumber: "254700000210" }, { [sale.id]: "other" });
    expect(labels[sale.id]).toBe("other");
  });
});

describe("checkOrder", () => {
  const chat = "Hi I am Achieng Buyer. Total KES 18000.00 for two pairs. Date 2026-09-04";
  const sms = "WAN09SL001 Confirmed. You have received Ksh18000.00 from ACHIENG BUYER 254711000301 on 2026-09-04";

  it("releases a matching chat and SMS, but does not call it confirmed without a statement", () => {
    const result = checkOrder({ chat, sms });
    expect(result.verdict).toBe("RELEASE");
    expect(result.confirmedOnStatement).toBe(false);
    expect(result.reasons.join(" ")).toMatch(/not confirmed/i);
  });

  it("confirms only when the receipt is on the loaded statement", () => {
    const result = checkOrder({ chat, sms, statementTxs: wanjiruTxs() });
    expect(result.verdict).toBe("RELEASE");
    expect(result.confirmedOnStatement).toBe(true);
  });

  it("holds a reused receipt code", () => {
    const result = checkOrder({ chat, sms, seenReceipts: ["WAN09SL001"] });
    expect(result.verdict).toBe("HOLD");
    expect(result.reasons.join(" ")).toMatch(/already used/i);
  });

  it("holds an edited amount with leftover cents", () => {
    const result = checkOrder({
      chat: "Hi I am Achieng Buyer. Total KES 18000.00. Date 2026-10-05",
      sms: "WAN10SL001 Confirmed. You have received Ksh18000.50 from ACHIENG BUYER 254711000301 on 2026-10-05",
    });
    expect(result.verdict).toBe("HOLD");
    expect(result.reasons.join(" ")).toMatch(/edited/i);
  });

  it("holds when the SMS amount does not match the order total", () => {
    const result = checkOrder({
      chat,
      sms: "WAN09SL001 Confirmed. You have received Ksh17000.00 from ACHIENG BUYER 254711000301 on 2026-09-04",
    });
    expect(result.verdict).toBe("HOLD");
  });

  it("reviews a payer name that does not match the buyer chat", () => {
    const result = checkOrder({
      chat,
      sms: "WAN09SL001 Confirmed. You have received Ksh18000.00 from NJOKI BUYER 254711000303 on 2026-09-04",
    });
    expect(result.verdict).toBe("REVIEW");
  });

  it("holds a missing receipt code", () => {
    const result = checkOrder({ chat: "I paid", sms: "thanks" });
    expect(result.verdict).toBe("HOLD");
  });
});

describe("flow and profile", () => {
  it("shows Wanjiru provable sales below raw incoming money", () => {
    const text = readFileSync(join(samples, "wanjiru-statement.txt"), "utf8");
    const txs = parseStatementText(text);
    const labels = labelStatement(txs, { ownNumber: ownNumberFromStatement(text) });
    const profile = buildIncomeProfile(txs, { labels });
    const raw = profile.months.reduce((sum, month) => sum + month.incomeKes, 0n);
    const sales = profile.provableMonths.reduce((sum, month) => sum + month.incomeKes, 0n);
    expect(sales < raw).toBe(true);
    expect(profile.months.find((month) => month.month === "2026-09")?.incomeKes).toBe(52500n);
    expect(profile.provableMonths.find((month) => month.month === "2026-09")?.incomeKes).toBe(32000n);
  });

  it("measures restock gaps between supplier payments", () => {
    const gaps = restockCycleDays(wanjiruTxs());
    expect(gaps.length).toBeGreaterThanOrEqual(2);
    expect(gaps.every((days) => days > 0)).toBe(true);
  });

  it("builds weekly in and out totals", () => {
    const weeks = weeklyInOut(wanjiruTxs());
    expect(weeks.length).toBeGreaterThan(0);
    expect(weeks.some((week) => week.inCents > 0n && week.outCents > 0n)).toBe(true);
  });

  it("counts only sales in provable monthly income", () => {
    const text = readFileSync(join(samples, "wanjiru-statement.txt"), "utf8");
    const txs = parseStatementText(text);
    const labels = labelStatement(txs, { ownNumber: ownNumberFromStatement(text) });
    const months = provableMonthlyIncome(txs, labels);
    expect(months.find((month) => month.month === "2026-09")?.salesKes).toBe(32000n);
  });
});

describe("askMoney", () => {
  const text = readFileSync(join(samples, "wanjiru-statement.txt"), "utf8");
  const txs = parseStatementText(text);
  const labels = labelStatement(txs, { ownNumber: ownNumberFromStatement(text) });

  it("answers income this month from sales only", () => {
    const result = askMoney("income this month", txs, labels);
    expect(result.intent).toBe("income");
    expect(result.answer).toMatch(/35,000|35000/);
  });

  it("answers whether rent of 15000 is covered", () => {
    const result = askMoney("can I afford rent of 15000", txs, labels);
    expect(result.intent).toBe("rent");
    expect(result.answer).toMatch(/covers rent/i);
  });

  it("answers spend by category", () => {
    expect(askMoney("spend by category", txs).intent).toBe("spend");
  });

  it("answers the best week", () => {
    expect(askMoney("best week", txs).intent).toBe("week");
  });

  it("answers the biggest supplier", () => {
    const result = askMoney("biggest supplier", txs);
    expect(result.intent).toBe("supplier");
    expect(result.answer).toMatch(/EASTLEIGH/i);
  });

  it("rejects an unknown question without inventing a number", () => {
    const result = askMoney("what is the weather", txs);
    expect(result.intent).toBe("unknown");
  });
});
