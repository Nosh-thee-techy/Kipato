import type { StatementTx } from "./parse.js";

export type IncomeLabel = "sale" | "own" | "loan" | "refund" | "other";

export type ClassifyContext = {
  ownNumber?: string;
  verifiedReceipts?: string[];
};

const LOAN_WORDS = ["fuliza", "m-shwari", "mshwari", "m shwari"];
const REFUND_WORDS = ["refund", "reversal", "reversed"];

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

function receiptOf(tx: StatementTx): string {
  return tx.id.split("-")[0]?.toUpperCase() ?? "";
}

/** Label one incoming row. Outgoing rows are not income and return other. */
export function classifyIncome(tx: StatementTx, ctx: ClassifyContext = {}): IncomeLabel {
  if (tx.direction !== "in") return "other";
  const text = tx.details.toLowerCase();

  // A verified order receipt is a sale, even if the SMS text looks ordinary.
  const verified = new Set((ctx.verifiedReceipts ?? []).map((code) => code.toUpperCase()));
  if (verified.has(receiptOf(tx))) return "sale";

  // Fuliza and M-Shwari inflows are credit, not sales.
  if (LOAN_WORDS.some((word) => text.includes(word))) return "loan";

  // Money moved from the seller's own number is not income.
  const own = digits(ctx.ownNumber ?? "");
  if (own.length >= 9 && digits(tx.details).includes(own.slice(-9))) return "own";

  // Refunds and reversals put money back. They are not new sales.
  if (REFUND_WORDS.some((word) => text.includes(word))) return "refund";

  // Remaining incoming customer payments are treated as sales until the seller taps another label.
  return "sale";
}

export function ownNumberFromStatement(text: string): string | undefined {
  return text.match(/^Phone:\s*(\d+)/m)?.[1];
}

export function labelStatement(
  txs: StatementTx[],
  ctx: ClassifyContext = {},
  overrides: Record<string, IncomeLabel> = {},
): Record<string, IncomeLabel> {
  const labels: Record<string, IncomeLabel> = {};
  for (const tx of txs) {
    labels[tx.id] = overrides[tx.id] ?? classifyIncome(tx, ctx);
  }
  return labels;
}
