import { centsToKesWhole } from "./money.js";
import type { StatementTx } from "./parse.js";
import type { IncomeLabel } from "./classify.js";

export type WeekFlow = {
  week: string;
  inCents: bigint;
  outCents: bigint;
};

function weekId(date: string): string {
  const value = new Date(`${date}T00:00:00Z`);
  const day = value.getUTCDay() || 7;
  value.setUTCDate(value.getUTCDate() - day + 1);
  return value.toISOString().slice(0, 10);
}

export function weeklyInOut(txs: StatementTx[]): WeekFlow[] {
  const weeks = new Map<string, WeekFlow>();
  for (const tx of txs) {
    const week = weekId(tx.date);
    const current = weeks.get(week) ?? { week, inCents: 0n, outCents: 0n };
    if (tx.direction === "in") current.inCents += tx.amountCents;
    else current.outCents += tx.amountCents;
    weeks.set(week, current);
  }
  return [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week));
}

/** Days between supplier or restock payments. Empty if fewer than two such payments. */
export function restockCycleDays(txs: StatementTx[]): number[] {
  const dates = txs
    .filter((tx) => tx.direction === "out" && /supplier|restock|wholesale|shoes|stock/i.test(tx.details))
    .map((tx) => tx.date)
    .sort();
  const gaps: number[] = [];
  for (let i = 1; i < dates.length; i += 1) {
    const prev = Date.parse(`${dates[i - 1]}T00:00:00Z`);
    const next = Date.parse(`${dates[i]}T00:00:00Z`);
    gaps.push(Math.round((next - prev) / 86_400_000));
  }
  return gaps;
}

export function provableMonthlyIncome(
  txs: StatementTx[],
  labels: Record<string, IncomeLabel>,
): { month: string; salesCents: bigint; salesKes: bigint }[] {
  const byMonth = new Map<string, bigint>();
  for (const tx of txs) {
    if (tx.direction !== "in") continue;
    // Only labelled sales count as provable income.
    if (labels[tx.id] !== "sale") continue;
    byMonth.set(tx.month, (byMonth.get(tx.month) ?? 0n) + tx.amountCents);
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, salesCents]) => ({ month, salesCents, salesKes: centsToKesWhole(salesCents) }));
}
