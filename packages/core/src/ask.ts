import { formatKes } from "./money.js";
import type { IncomeLabel } from "./classify.js";
import type { StatementTx } from "./parse.js";
import { weeklyInOut } from "./flow.js";

export type AskResult = {
  intent: string;
  answer: string;
};

function monthNow(txs: StatementTx[]): string {
  return [...txs.map((tx) => tx.month)].sort().at(-1) ?? "";
}

function incomingCents(txs: StatementTx[], month: string, labels?: Record<string, IncomeLabel>): bigint {
  return txs
    .filter((tx) => {
      if (tx.direction !== "in" || tx.month !== month) return false;
      // When labels exist, only sales count as income for rent and monthly questions.
      if (labels) return labels[tx.id] === "sale";
      return true;
    })
    .reduce((sum, tx) => sum + tx.amountCents, 0n);
}

/** Answer money questions from parsed rows on the device. No server call. */
export function askMoney(
  question: string,
  txs: StatementTx[],
  labels?: Record<string, IncomeLabel>,
): AskResult {
  const text = question.trim().toLowerCase();
  if (!text) return { intent: "empty", answer: "Ask about spending, a week, a supplier, this month, or rent." };

  if (/rent/.test(text)) {
    const amount = text.match(/(\d[\d,]*)/);
    const rentKes = BigInt((amount?.[1] ?? "0").replace(/,/g, ""));
    const month = monthNow(txs);
    const income = incomingCents(txs, month, labels);
    const incomeKes = income / 100n;
    if (rentKes <= 0n) return { intent: "rent", answer: "Name the rent in whole shillings, for example 15000." };
    return {
      intent: "rent",
      answer: incomeKes >= rentKes
        ? `Incoming money in ${month} is KES ${formatKes(income)}. That covers rent of KES ${rentKes.toString()}.`
        : `Incoming money in ${month} is KES ${formatKes(income)}. That does not cover rent of KES ${rentKes.toString()}.`,
    };
  }

  if (/categor|spend|needs|wants/.test(text)) {
    const totals = { needs: 0n, wants: 0n, savings: 0n, other: 0n };
    for (const tx of txs) {
      if (tx.direction !== "out") continue;
      if (tx.category === "needs") totals.needs += tx.amountCents;
      else if (tx.category === "wants") totals.wants += tx.amountCents;
      else if (tx.category === "savings") totals.savings += tx.amountCents;
      else totals.other += tx.amountCents;
    }
    return {
      intent: "spend",
      answer: `Outgoing: needs KES ${formatKes(totals.needs)}, wants KES ${formatKes(totals.wants)}, savings KES ${formatKes(totals.savings)}, other KES ${formatKes(totals.other)}.`,
    };
  }

  if (/best week|week/.test(text)) {
    const weeks = weeklyInOut(txs);
    const best = [...weeks].sort((a, b) => (a.inCents < b.inCents ? 1 : -1))[0];
    if (!best) return { intent: "week", answer: "No weeks were found on this statement." };
    return { intent: "week", answer: `Best week started ${best.week}: money in KES ${formatKes(best.inCents)}.` };
  }

  if (/supplier|restock/.test(text)) {
    const suppliers = txs.filter((tx) => tx.direction === "out" && /supplier|restock|wholesale|stock/i.test(tx.details));
    const biggest = [...suppliers].sort((a, b) => (a.amountCents < b.amountCents ? 1 : -1))[0];
    if (!biggest) return { intent: "supplier", answer: "No supplier payments were labelled on this statement." };
    return {
      intent: "supplier",
      answer: `Biggest supplier payment: ${biggest.details} for KES ${formatKes(biggest.amountCents)} on ${biggest.date}.`,
    };
  }

  if (/income|this month|earn/.test(text)) {
    const month = monthNow(txs);
    const income = incomingCents(txs, month, labels);
    const kind = labels ? "Sales" : "Incoming money";
    return { intent: "income", answer: `${kind} in ${month} is KES ${formatKes(income)}.` };
  }

  return { intent: "unknown", answer: "I can answer spend by category, best week, biggest supplier, income this month, or rent of X." };
}
