import { centsToKesWhole } from "./money.js";
import type { IncomeLabel } from "./classify.js";
import type { SpendCategory, StatementTx } from "./parse.js";

export type MonthIncome = {
  month: string;
  incomeCents: bigint;
  incomeKes: bigint;
  inCount: number;
};

export type IncomeProfile = {
  months: MonthIncome[];
  totalIncomeCents: bigint;
  medianMonthlyKes: bigint;
  minMonthlyKes: bigint;
  maxMonthlyKes: bigint;
  steadiness: "steady" | "mixed" | "uneven" | "thin";
  steadinessNote: string;
  split: { needs: number; wants: number; savings: number; reason: string } | null;
  provableMonths: MonthIncome[];
};

export type ProfileOptions = {
  labels?: Record<string, IncomeLabel>;
};

function median(values: bigint[]): bigint {
  if (values.length === 0) return 0n;
  const sorted = [...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2n;
}

function steadinessOf(months: MonthIncome[]): { steadiness: IncomeProfile["steadiness"]; note: string } {
  if (months.length < 2) {
    return { steadiness: "thin", note: "Need at least two months of income to judge steadiness." };
  }
  const values = months.map((month) => month.incomeKes);
  const min = values.reduce((a, b) => (a < b ? a : b));
  const max = values.reduce((a, b) => (a > b ? a : b));
  const mid = median(values);
  if (mid === 0n) {
    return { steadiness: "thin", note: "No incoming payments were found in these months." };
  }
  const spread = max - min;
  if (spread * 100n <= mid * 20n) {
    return { steadiness: "steady", note: "Monthly income stayed within 20% of the typical month." };
  }
  if (spread * 100n <= mid * 50n) {
    return { steadiness: "mixed", note: "Monthly income moved, but stayed in a recognisable band." };
  }
  return { steadiness: "uneven", note: "Monthly income jumped around. A verifier may ask for more months." };
}

function suggestedSplit(txs: StatementTx[]): IncomeProfile["split"] {
  const totals: Record<SpendCategory, bigint> = { needs: 0n, wants: 0n, savings: 0n, income: 0n, other: 0n };
  for (const tx of txs) {
    if (tx.direction === "out") totals[tx.category] += tx.amountCents;
  }
  const sum = totals.needs + totals.wants + totals.savings;
  if (sum <= 0n) {
    return {
      needs: 50,
      wants: 30,
      savings: 20,
      reason: "A common start is 50% needs, 30% wants, 20% savings. Outgoing labels were thin.",
    };
  }
  let needs = Number((totals.needs * 100n) / sum);
  let wants = Number((totals.wants * 100n) / sum);
  if (needs + wants > 100) wants = Math.max(0, 100 - needs);
  return {
    needs,
    wants,
    savings: 100 - needs - wants,
    reason: "Suggested from outgoing payments labelled on this device. Other spending is left out.",
  };
}

function monthsFrom(txs: StatementTx[], keep: (tx: StatementTx) => boolean): MonthIncome[] {
  const byMonth = new Map<string, { incomeCents: bigint; inCount: number }>();
  for (const tx of txs) {
    if (tx.direction !== "in" || !keep(tx)) continue;
    const current = byMonth.get(tx.month) ?? { incomeCents: 0n, inCount: 0 };
    current.incomeCents += tx.amountCents;
    current.inCount += 1;
    byMonth.set(tx.month, current);
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, value]) => ({
      month,
      incomeCents: value.incomeCents,
      incomeKes: centsToKesWhole(value.incomeCents),
      inCount: value.inCount,
    }));
}

export function buildIncomeProfile(txs: StatementTx[], options: ProfileOptions = {}): IncomeProfile {
  const months = monthsFrom(txs, () => true);
  const labels = options.labels;
  // Provable income counts sales only when labels are supplied. Otherwise it matches raw income.
  const provableMonths = labels
    ? monthsFrom(txs, (tx) => labels[tx.id] === "sale")
    : months;
  const kesValues = months.map((month) => month.incomeKes);
  const { steadiness, note } = steadinessOf(months);
  return {
    months,
    totalIncomeCents: months.reduce((sum, month) => sum + month.incomeCents, 0n),
    medianMonthlyKes: median(kesValues),
    minMonthlyKes: kesValues.length ? kesValues.reduce((a, b) => (a < b ? a : b)) : 0n,
    maxMonthlyKes: kesValues.length ? kesValues.reduce((a, b) => (a > b ? a : b)) : 0n,
    steadiness,
    steadinessNote: note,
    split: suggestedSplit(txs),
    provableMonths,
  };
}

export function lastNMonths(profile: IncomeProfile, n: number): MonthIncome[] {
  return profile.months.slice(-n);
}

export function clearsThreshold(months: MonthIncome[], thresholdKes: bigint): boolean {
  if (months.length === 0) return false;
  return months.every((month) => month.incomeKes >= thresholdKes);
}
