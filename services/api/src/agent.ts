import { wrapFetchWithPaymentFromConfig, decodePaymentResponseHeader } from "@x402/fetch";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/client";
import { env } from "./env.js";
import { requireSecret } from "./keys.js";

export type AgentApplicant = {
  name: string;
  proof?: unknown;
  failReason?: string;
};

export type AgentScreenResult = {
  criteria: string;
  thresholdKes: string;
  nMonths: number;
  mode: "rule-based";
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

export function parseCriteria(text: string): { thresholdKes: bigint; nMonths: number; rentKes: bigint; multiple: number } {
  const rent = text.match(/rent[^\d]*(\d[\d,]*)/i) ?? text.match(/(\d[\d,]*)\s*(?:kes|ksh)?\s*rent/i);
  const multiple = text.match(/(\d+)\s*[x×]/i) ?? text.match(/(\d+)\s*times/i);
  const months = text.match(/(\d+)\s*months?/i);
  const rentKes = BigInt((rent?.[1] ?? "15000").replace(/,/g, ""));
  const times = Number(multiple?.[1] ?? "3");
  const nMonths = Number(months?.[1] ?? "3");
  return { thresholdKes: rentKes * BigInt(times), nMonths, rentKes, multiple: times };
}

export async function screenApplicants(
  criteria: string,
  applicants: AgentApplicant[],
  apiBase = `http://127.0.0.1:${env.apiPort}`,
): Promise<AgentScreenResult> {
  const parsed = parseCriteria(criteria);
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
      explorer: body.explorer ?? (txHash ? `https://stellar.expert/explorer/testnet/tx/${txHash}` : null),
    });
  }

  return {
    criteria,
    thresholdKes: parsed.thresholdKes.toString(),
    nMonths: parsed.nMonths,
    mode: "rule-based",
    spendCapCents: env.spendCapCents,
    spentCents,
    shortlist,
  };
}
