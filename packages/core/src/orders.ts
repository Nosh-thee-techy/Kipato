import type { StatementTx } from "./parse.js";

export type OrderVerdict = "RELEASE" | "REVIEW" | "HOLD";

export type OrderCheck = {
  verdict: OrderVerdict;
  reasons: string[];
  confirmedOnStatement: boolean;
  receipt: string | null;
  amountKes: bigint | null;
  payer: string | null;
};

export type OrderInput = {
  chat: string;
  sms: string;
  statementTxs?: StatementTx[];
  seenReceipts?: string[];
};

const CODE = /\b([A-Z0-9]{10})\b/;

function wholeKes(raw: string | undefined): bigint | null {
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, "");
  const match = cleaned.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  // Compare whole shillings. Cents on a confirmation must be zero or the amount looks edited.
  if (match[2] && match[2] !== "00" && match[2] !== "0") return null;
  return BigInt(match[1] ?? "0");
}

function extractAmount(text: string): { raw: string | null; kes: bigint | null } {
  const match = text.match(/(?:ksh|kes|total|amount)[^\d]{0,8}([\d,]+(?:\.\d{1,2})?)/i)
    ?? text.match(/\b([\d,]+\.\d{2})\b/);
  if (!match?.[1]) return { raw: null, kes: null };
  return { raw: match[1], kes: wholeKes(match[1]) };
}

function extractDate(text: string): string | null {
  const iso = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) return iso[1]!;
  const dmy = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (!dmy) return null;
  const year = dmy[3]!.length === 2 ? `20${dmy[3]}` : dmy[3]!;
  return `${year}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}`;
}

const GENERIC_NAME_WORDS = new Set(["buyer", "customer", "client", "from", "name", "the", "and"]);

function namesClose(a: string, b: string): boolean {
  const tokens = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z ]/g, " ")
      .split(/\s+/)
      .filter((part) => part.length > 2 && !GENERIC_NAME_WORDS.has(part));
  const left = tokens(a);
  const right = tokens(b);
  if (left.length === 0 || right.length === 0) return false;
  return left.some((part) => right.includes(part));
}

function receiptOnStatement(code: string, txs: StatementTx[]): StatementTx | undefined {
  return txs.find((tx) => tx.id.toUpperCase().startsWith(`${code}-`) || tx.details.toUpperCase().includes(code));
}

/** Deterministic order check. No LLM. A text-only match is never marked confirmed. */
export function checkOrder(input: OrderInput): OrderCheck {
  const reasons: string[] = [];
  const sms = input.sms.trim();
  const chat = input.chat.trim();
  const codeMatch = sms.match(CODE) ?? chat.match(CODE);
  const receipt = codeMatch?.[1] ?? null;
  const smsAmount = extractAmount(sms);
  const chatAmount = extractAmount(chat);
  const amountKes = smsAmount.kes ?? chatAmount.kes;
  const payer = sms.match(/from\s+([A-Z][A-Z .]{2,40}?)(?:\s+254|\s+on\b|$)/i)?.[1]?.trim() ?? null;
  const chatName = chat.match(/(?:i am|name[:\s]+)\s+([A-Za-z][A-Za-z .]{2,40})/i)?.[1]?.trim() ?? null;
  const smsDate = extractDate(sms);
  const chatDate = extractDate(chat);

  if (!receipt) {
    reasons.push("No M-Pesa receipt code was found.");
  } else if (!/^[A-Z0-9]{10}$/.test(receipt)) {
    reasons.push("The receipt code is not 10 letters or digits.");
  }

  if (smsAmount.raw && smsAmount.kes === null) {
    reasons.push("The SMS amount looks edited.");
  }
  if (chatAmount.raw && chatAmount.kes === null) {
    reasons.push("The order amount looks edited.");
  }
  if (smsAmount.kes !== null && chatAmount.kes !== null && smsAmount.kes !== chatAmount.kes) {
    reasons.push("The SMS amount does not match the order total.");
  }

  if (receipt && (input.seenReceipts ?? []).map((code) => code.toUpperCase()).includes(receipt)) {
    reasons.push("This receipt code was already used on another order.");
  }

  if (payer && chatName && !namesClose(payer, chatName)) {
    reasons.push("The payer name on the SMS does not match the buyer chat.");
  }

  if (smsDate && chatDate && smsDate !== chatDate) {
    reasons.push("The SMS date does not match the order date.");
  }

  let confirmedOnStatement = false;
  if (receipt && input.statementTxs) {
    const row = receiptOnStatement(receipt, input.statementTxs);
    if (!row) {
      reasons.push("The receipt code is not on the loaded statement.");
    } else {
      const statementKes = row.amountCents / 100n;
      if (amountKes !== null && statementKes !== amountKes) {
        reasons.push("The statement amount does not match the order total.");
      } else {
        // Only a statement row can upgrade a match to confirmed.
        confirmedOnStatement = true;
      }
    }
  }

  const hold = reasons.some((reason) =>
    /no M-Pesa receipt|not 10|looks edited|does not match the order total|already used|statement amount/i.test(reason),
  );
  const review = reasons.length > 0;
  const verdict: OrderVerdict = hold ? "HOLD" : review ? "REVIEW" : "RELEASE";

  if (verdict === "RELEASE" && !confirmedOnStatement) {
    reasons.push("Text match only. This is not confirmed on a statement.");
  }
  if (confirmedOnStatement) {
    reasons.push("Confirmed on your statement.");
  }

  return { verdict, reasons, confirmedOnStatement, receipt, amountKes, payer };
}
