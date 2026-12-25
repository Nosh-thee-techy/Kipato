import { parseKesToCents } from "./money.js";

export type TxDirection = "in" | "out";

export type StatementTx = {
  id: string;
  date: string;
  month: string;
  details: string;
  amountCents: bigint;
  direction: TxDirection;
  category: SpendCategory;
};

export type SpendCategory = "needs" | "wants" | "savings" | "income" | "other";

const NEEDS = ["rent", "food", "airtime", "electric", "kplc", "water", "fare", "matatu", "school", "nhif", "sha"];
const WANTS = ["restaurant", "netflix", "clothes", "entertainment", "bundle", "java", "kfc"];
const SAVINGS = ["saving", "mshwari", "lock savings", "sacco"];

export function categoryFor(details: string, direction: TxDirection): SpendCategory {
  if (direction === "in") return "income";
  const text = details.toLowerCase();
  if (NEEDS.some((word) => text.includes(word))) return "needs";
  if (WANTS.some((word) => text.includes(word))) return "wants";
  if (SAVINGS.some((word) => text.includes(word))) return "savings";
  return "other";
}

function columnAmount(text: string, labels: string[]): bigint | undefined {
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = text.match(new RegExp(`${escaped}\\s*:?\\s*([\\d,]+(?:\\.\\d{1,2})?)`, "i"));
    if (!match?.[1]) continue;
    const cents = parseKesToCents(match[1]);
    if (cents !== null) return cents;
  }
  return undefined;
}

function extractDate(line: string): string | null {
  const iso = line.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = line.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
  if (!dmy) return null;
  const day = dmy[1]!.padStart(2, "0");
  const month = dmy[2]!.padStart(2, "0");
  const yearRaw = dmy[3]!;
  const year = yearRaw.length === 2 ? `20${yearRaw}` : yearRaw;
  return `${year}-${month}-${day}`;
}

function isNoise(line: string): boolean {
  return (
    /^Receipt(\s+No)?\b/i.test(line) ||
    /M-PESA STATEMENT/i.test(line) ||
    /^Customer:/i.test(line) ||
    /^Phone:/i.test(line) ||
    /^Period:/i.test(line) ||
    /^Summary\b/i.test(line) ||
    /^Opening\b/i.test(line) ||
    /^Closing\b/i.test(line) ||
    /^Total\b/i.test(line) ||
    /not a real (person|statement)/i.test(line) ||
    /^This is not a real/i.test(line)
  );
}

function looksLikeRowStart(line: string): boolean {
  return /^[A-Z0-9]{6,}\s+(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})\s+\d{1,2}:\d{2}/i.test(line);
}

function mergeLines(lines: string[]): string[] {
  const merged: string[] = [];
  let buffer = "";
  const flush = () => {
    const text = buffer.replace(/\s+/g, " ").trim();
    buffer = "";
    if (text) merged.push(text);
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (isNoise(trimmed)) {
      flush();
      continue;
    }
    if (looksLikeRowStart(trimmed)) {
      flush();
      buffer = trimmed;
    } else if (!buffer) {
      buffer = trimmed;
    } else {
      buffer = `${buffer} ${trimmed}`;
    }
    if (extractDate(buffer) && (columnAmount(buffer, ["Paid in", "Paid In", "Withdrawn"]) !== undefined || /balance/i.test(buffer))) {
      flush();
    }
  }
  flush();
  return merged;
}

function parseRow(line: string, index: number): StatementTx | null {
  if (line.length < 12 || isNoise(line)) return null;
  if (/reversal of transaction/i.test(line)) return null;
  if (/fuliza/i.test(line) && columnAmount(line, ["Paid in", "Paid In"]) === undefined) return null;

  const date = extractDate(line);
  if (!date) return null;

  const paidIn = columnAmount(line, ["Paid in", "Paid In", "Money In", "Money in", "Credit"]);
  const withdrawn = columnAmount(line, ["Withdrawn", "Money Out", "Money out", "Debit"]);

  let amountCents: bigint | undefined;
  let direction: TxDirection | undefined;
  if (paidIn !== undefined && paidIn > 0n) {
    amountCents = paidIn;
    direction = "in";
  } else if (withdrawn !== undefined && withdrawn > 0n) {
    amountCents = withdrawn;
    direction = "out";
  }
  if (amountCents === undefined || direction === undefined) return null;

  const receipt = line.match(/^([A-Z0-9]{6,})\b/i)?.[1] ?? `row-${index}`;
  const details = line
    .replace(/^[A-Z0-9]{6,}\s+/i, "")
    .replace(/\b\d{4}-\d{2}-\d{2}\s+\d{1,2}:\d{2}(?::\d{2})?\b/, "")
    .replace(/\bCompleted\b/i, "")
    .replace(/\b(Paid in|Paid In|Withdrawn|Balance)\s*:?\s*[\d,]+(?:\.\d{1,2})?/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  return {
    id: `${receipt}-${date}-${index}`,
    date,
    month: date.slice(0, 7),
    details: details || (direction === "in" ? "Money in" : "Money out"),
    amountCents,
    direction,
    category: categoryFor(details, direction),
  };
}

/** Parse M-Pesa statement text on the device. The raw text never needs to leave the phone. */
export function parseStatementText(text: string): StatementTx[] {
  const lines = mergeLines(text.replace(/\u00a0/g, " ").split(/\n+/));
  const txs: StatementTx[] = [];
  for (const [index, line] of lines.entries()) {
    const tx = parseRow(line, index);
    if (tx) txs.push(tx);
  }
  return txs.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
