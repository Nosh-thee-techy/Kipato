import { useState } from "react";
import { buildIncomeProfile, lastNMonths, parseStatementText } from "@kipato/core/browser";
import { api, jsonBody } from "../api";
import { portraitFor } from "../auth";
import { DashboardShell } from "../components/DashboardShell";

type ScreenResult = {
  criteria: string;
  thresholdKes: string;
  nMonths: number;
  mode: string;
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

const APPLICANTS = [
  { name: "Amina Otieno", sample: "amina-statement.txt", note: "Writer · sample stays in this browser" },
  { name: "Brian Otieno", sample: "brian-statement.txt", note: "Gig worker · one quieter month" },
  { name: "Chebet Kiptoo", sample: "chebet-statement.txt", note: "Designer · steady sample income" },
];

async function proofFor(sample: string, thresholdKes: string) {
  // Parse the sample in this browser. The raw statement is not uploaded.
  const text = await fetch(`/samples/${sample}`).then((response) => response.text());
  const profile = buildIncomeProfile(parseStatementText(text));
  const months = lastNMonths(profile, 3).map((month) => ({
    month: month.month,
    amountKes: month.incomeKes.toString(),
  }));
  const wallet = await api<{ publicKey: string }>("/v1/wallet", jsonBody({}));
  const raw = await api<{ walletHex: string }>("/v1/wallet-bytes", jsonBody({ publicKey: wallet.publicKey }));
  const challenge = await api<{ nonceHex: string; expiry: string }>("/v1/challenge", jsonBody({}));
  const signed = await api("/v1/issue", jsonBody({
    months,
    walletHex: raw.walletHex,
    nonceHex: challenge.nonceHex,
    expiry: challenge.expiry,
    thresholdKes,
  }));
  const proved = await api<{ proof: unknown }>("/v1/prove", jsonBody({
    signed,
    walletHex: raw.walletHex,
    nonceHex: challenge.nonceHex,
    expiry: challenge.expiry,
    thresholdKes,
  }));
  return proved.proof;
}

export function AgentPage() {
  const [criteria, setCriteria] = useState("3x rent of 15000 for 3 months, no gaps");
  const [mode, setMode] = useState<"rule-based" | "llm">("rule-based");
  const [parsed, setParsed] = useState<{ thresholdKes: string; nMonths: number; mode: string } | null>(null);
  const [result, setResult] = useState<ScreenResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState("");

  async function parseRule() {
    setError(null);
    try {
      const body = await api<{ parsed: { thresholdKes: string; nMonths: number }; mode: string }>(
        "/v1/agent/criteria",
        jsonBody({ criteria, mode }),
      );
      setParsed({ ...body.parsed, mode: body.mode });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not parse the criteria");
    }
  }

  async function run() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setStep("Turning the criteria into a threshold…");
      const ready = parsed ?? (await api<{ parsed: { thresholdKes: string; nMonths: number }; mode: string }>(
        "/v1/agent/criteria",
        jsonBody({ criteria, mode }),
      ).then((body) => {
        const next = { ...body.parsed, mode: body.mode };
        setParsed(next);
        return next;
      }));
      if (!ready) throw new Error("Parse the criteria before screening.");
      const thresholdKes = ready.thresholdKes;
      setStep("Building proofs for three sample applicants. Statements stay in this browser.");
      const applicants = [];
      for (const row of APPLICANTS) {
        try {
          applicants.push({ name: row.name, proof: await proofFor(row.sample, thresholdKes) });
        } catch (err) {
          applicants.push({
            name: row.name,
            failReason: err instanceof Error ? err.message : "Could not make a proof",
          });
        }
      }
      setStep("Paying for each check and verifying on Stellar…");
      const screened = await api<ScreenResult>("/v1/agent/screen", jsonBody({ criteria, applicants, mode }));
      setResult(screened);
      setStep("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Agent run failed");
    } finally {
      setBusy(false);
    }
  }

  const guide = result
    ? "The shortlist is ready. Pass or fail comes from the contract, not from me."
    : busy
      ? step || "Working through the applicants now."
      : "Write the rule, then let me screen Amina, Brian and Chebet. I never open their statements for the verifier.";

  return (
    <DashboardShell
      eyebrow="Agent · rule-based mode, no AI key required"
      title="Screen several applicants without reading statements."
      guide={guide}
      steps={[
        { id: "rule", label: "Write the rule", done: Boolean(criteria.trim()) },
        { id: "screen", label: "Screen applicants", done: Boolean(result) || busy },
        { id: "list", label: "Read the shortlist", done: Boolean(result) },
      ]}
    >
      <p className="lede">
        The agent turns a messy rule into a threshold, asks each applicant for a proof, pays a small fee per check, and
        writes a shortlist. AI never decides trust. The contract does.
      </p>

      <section className="panel">
        <label>
          Criteria
          <input value={criteria} onChange={(event) => setCriteria(event.target.value)} />
        </label>
        <div className="row wrap">
          <button type="button" className={mode === "rule-based" ? "btn" : "btn ghost"} onClick={() => setMode("rule-based")}>
            Rule-based
          </button>
          <button type="button" className={mode === "llm" ? "btn" : "btn ghost"} onClick={() => setMode("llm")}>
            LLM parse
          </button>
          <button type="button" className="btn ghost" onClick={() => void parseRule()}>
            Parse criteria
          </button>
        </div>
        {parsed ? (
          <p className="threshold-banner">
            Parsed as KES {parsed.thresholdKes} for {parsed.nMonths} months. Mode used: {parsed.mode}. Confirm before screening.
          </p>
        ) : (
          <p className="muted">Rule-based parse is the default. LLM mode falls back to rules if no API key is set.</p>
        )}
        <div className="pick-grid">
          {APPLICANTS.map((row) => (
            <article key={row.name} className="pick-card static">
              <img src={portraitFor(row.name)} alt="" />
              <strong>{row.name}</strong>
              <span>{row.note}</span>
            </article>
          ))}
        </div>
        <button type="button" className="btn" disabled={busy} onClick={() => void run()}>
          {busy ? "Screening…" : "Screen Amina, Brian and Chebet"}
        </button>
        {step ? <p className="muted">{step}</p> : null}
      </section>

      {result ? (
        <section className="panel">
          <h2>Shortlist</h2>
          <p>
            Threshold KES {result.thresholdKes} for {result.nMonths} months. Spent {result.spentCents} USDC cents of a{" "}
            {result.spendCapCents} cent cap. Mode: {result.mode}.
          </p>
          {result.shortlist.map((row) => (
            <article key={row.name} className={`result-card ${row.pass ? "pass" : "fail"}`}>
              <img src={portraitFor(row.name)} alt="" />
              <div>
                <h3>
                  {row.name}: {row.pass ? "Pass" : "Fail"}
                </h3>
                <p>{row.explanation}</p>
                {row.txHash ? (
                  <p>
                    Receipt:{" "}
                    <a href={row.explorer ?? "#"} target="_blank" rel="noreferrer">
                      {row.txHash}
                    </a>
                  </p>
                ) : null}
              </div>
            </article>
          ))}
        </section>
      ) : null}

      {error ? <p className="error">{error}</p> : null}
    </DashboardShell>
  );
}
