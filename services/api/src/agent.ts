import { wrapFetchWithPaymentFromConfig, decodePaymentResponseHeader } from "@x402/fetch";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/client";
import { testnetExplorerTxUrl } from "@kipato/core";
import { env } from "./env.js";
import { requireSecret } from "./keys.js";

export type AgentApplicant = {
  name: string;
  proof?: unknown;
  failReason?: string;
};

export type ParsedCriteria = {
  thresholdKes: bigint;
  nMonths: number;
  rentKes: bigint;
  multiple: number;
};

export type AgentScreenResult = {
  criteria: string;
  thresholdKes: string;
  nMonths: number;
  mode: "rule-based" | "llm";
  parsed: { thresholdKes: string; nMonths: number };
  spendCapCents: number;
  spentCents: number;
  shortlist: {
    name: string;
    pass: boolean;
    explanation: string;
    txHash: string | null;
    explorer: string | null;
  }[];
};

const MIN_THRESHOLD = 1n;
const MAX_THRESHOLD = 10_000_000n;
const MIN_MONTHS = 1;
const MAX_MONTHS = 6;

const WORD_COUNTS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
};

function parseKesAmount(raw: string, thousands?: string): bigint {
  const value = BigInt(raw.replace(/,/g, ""));
  return thousands ? value * 1000n : value;
}

function parseCount(text: string, digitPattern: RegExp, wordPattern: RegExp): number | null {
  const digits = text.match(digitPattern);
  if (digits?.[1]) return Number(digits[1]);
  const words = text.match(wordPattern);
  if (words?.[1]) return WORD_COUNTS[words[1].toLowerCase()] ?? null;
  return null;
}

export function parseCriteria(text: string): ParsedCriteria {
  const rent = text.match(/rent[^\d]*(\d[\d,]*)\s*(k)?/i) ?? text.match(/(\d[\d,]*)\s*(k)?\s*(?:kes|ksh)?\s*rent/i);
  const times = parseCount(text, /(\d+)\s*[x×]/i, /\b(one|two|three|four|five|six)\s*times/i)
    ?? parseCount(text, /(\d+)\s*times/i, /\b(one|two|three|four|five|six)\s*[x×]/i)
    ?? 3;
  const months = parseCount(text, /(\d+)\s*months?/i, /\b(one|two|three|four|five|six)\s*months?/i)
    ?? (/\blast quarter\b/i.test(text) ? 3 : null)
    ?? 3;
  const rentKes = rent ? parseKesAmount(rent[1], rent[2]) : 15000n;
  return { thresholdKes: rentKes * BigInt(times), nMonths: months, rentKes, multiple: times };
}

function validParsed(thresholdKes: bigint, nMonths: number): boolean {
  // Reject model output that is not a whole positive threshold inside the circuit's month cap.
  if (thresholdKes < MIN_THRESHOLD || thresholdKes > MAX_THRESHOLD) return false;
  if (!Number.isInteger(nMonths) || nMonths < MIN_MONTHS || nMonths > MAX_MONTHS) return false;
  return true;
}

/** LLM parse is optional. Any failure falls back to the rule-based parser. The spend cap is never taken from the model. */
export async function parseCriteriaLlm(text: string): Promise<ParsedCriteria | null> {
  const key = process.env.ANTHROPIC_API_KEY ?? "";
  if (!key) return null;
  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-3-5-haiku-latest",
        max_tokens: 200,
        messages: [
          {
            role: "user",
            content:
              `Turn this screening rule into JSON only: {"thresholdKes": number, "nMonths": number}. ` +
              `thresholdKes is whole Kenyan shillings per month. nMonths is 1 to 6. Rule: ${text}`,
          },
        ],
      }),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { content?: { text?: string }[] };
    const raw = body.content?.[0]?.text ?? "";
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]) as { thresholdKes?: unknown; nMonths?: unknown };
    const thresholdKes = BigInt(String(parsed.thresholdKes ?? ""));
    const nMonths = Number(parsed.nMonths);
    if (!validParsed(thresholdKes, nMonths)) return null;
    return { thresholdKes, nMonths, rentKes: 0n, multiple: 0 };
  } catch {
    return null;
  }
}

export async function resolveCriteria(
  text: string,
  mode: "rule-based" | "llm" = "rule-based",
): Promise<{ parsed: ParsedCriteria; mode: "rule-based" | "llm" }> {
  if (mode === "llm") {
    const llm = await parseCriteriaLlm(text);
    if (llm) return { parsed: llm, mode: "llm" };
  }
  return { parsed: parseCriteria(text), mode: "rule-based" };
}

export async function screenApplicants(
  criteria: string,
  applicants: AgentApplicant[],
  apiBase = `http://127.0.0.1:${env.apiPort}`,
  mode: "rule-based" | "llm" = "rule-based",
): Promise<AgentScreenResult> {
  const resolved = await resolveCriteria(criteria, mode);
  const parsed = resolved.parsed;
  // Price is a dollar string such as "0.01". Convert to whole USDC cents without floats in the cap check.
  const priceCents = Number(env.priceUsd.split(".")[1]?.padEnd(2, "0").slice(0, 2) ?? "0")
    + Number(env.priceUsd.split(".")[0] ?? "0") * 100;
  let spentCents = 0;
  const health = await fetch(`${apiBase}/health`).then((response) => response.json()) as { payment?: string };
  const paymentLive = health.payment === "live";
  let paidFetch: typeof fetch = fetch;
  if (paymentLive) {
    const secret = requireSecret("AGENT_SECRET", env.agentSecret);
    const network = (env.network.includes(":") ? env.network : "stellar:testnet") as `${string}:${string}`;
    const signer = createEd25519Signer(secret, network);
    paidFetch = wrapFetchWithPaymentFromConfig(fetch, {
      schemes: [{ network, client: new ExactStellarScheme(signer) }],
      spendControls: { maxAmountPerPayment: `$${env.priceUsd}` },
    }) as typeof fetch;
  }

  const shortlist: AgentScreenResult["shortlist"] = [];
  for (const applicant of applicants) {
    // A worker who cannot make a proof is a fail. Do not invent a payment hash.
    if (!applicant.proof) {
      shortlist.push({
        name: applicant.name,
        pass: false,
        explanation: applicant.failReason
          ?? `${applicant.name} could not produce a proof for this threshold.`,
        txHash: null,
        explorer: null,
      });
      continue;
    }
    if (spentCents + priceCents > env.spendCapCents) {
      shortlist.push({
        name: applicant.name,
        pass: false,
        explanation: "Stopped before this check: the spending cap in the agent code would be exceeded.",
        txHash: null,
        explorer: null,
      });
      continue;
    }
    const checkPath = paymentLive ? "/v1/check" : "/v1/verify";
    const response = await paidFetch(`${apiBase}${checkPath}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ proof: applicant.proof }),
    });
    if (paymentLive) spentCents += priceCents;
    const body = (await response.json()) as {
      pass?: boolean;
      txHash?: string;
      explorer?: string;
      error?: string;
      issuerLabel?: string;
    };
    const header = response.headers.get("PAYMENT-RESPONSE") ?? response.headers.get("payment-response");
    const settlement = header ? (decodePaymentResponseHeader(header) as { transaction?: string; txHash?: string }) : null;
    const txHash = body.txHash ?? settlement?.transaction ?? settlement?.txHash ?? null;
    const pass = Boolean(body.pass);
    shortlist.push({
      name: applicant.name,
      pass,
      explanation: pass
        ? `${applicant.name} meets at least KES ${parsed.thresholdKes.toString()} a month for ${parsed.nMonths} months. Signed by ${body.issuerLabel ?? "the issuer"}.`
        : `${applicant.name} does not meet that threshold, or the check failed${body.error ? `: ${body.error}` : "."}`,
      txHash,
      explorer: body.explorer ?? (txHash ? testnetExplorerTxUrl(txHash) : null),
    });
  }

  return {
    criteria,
    thresholdKes: parsed.thresholdKes.toString(),
    nMonths: parsed.nMonths,
    mode: resolved.mode,
    parsed: { thresholdKes: parsed.thresholdKes.toString(), nMonths: parsed.nMonths },
    spendCapCents: env.spendCapCents,
    spentCents,
    shortlist,
  };
}
