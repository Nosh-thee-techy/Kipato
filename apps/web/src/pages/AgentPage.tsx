import { useState } from "react";
import { buildIncomeProfile, lastNMonths, parseStatementText } from "@kipato/core";
import { api, jsonBody } from "../api";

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
  const [result, setResult] = useState<ScreenResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState("");

  async function run() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setStep("Turning the criteria into a threshold…");
      const thresholdKes = "45000";
      setStep("Building proofs for three sample applicants. Statements stay in this browser.");
      const samples = [
        { name: "Amina Otieno", sample: "amina-statement.txt" },
        { name: "Brian Otieno", sample: "brian-statement.txt" },
        { name: "Chebet Kiptoo", sample: "chebet-statement.txt" },
      ];
      const applicants = [];
      for (const row of samples) {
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
      const screened = await api<ScreenResult>("/v1/agent/screen", jsonBody({ criteria, applicants }));
      setResult(screened);
      setStep("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Agent run failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <p className="eyebrow">Verifier agent · rule-based mode, no AI key required</p>
      <h1>Screen several applicants without reading statements.</h1>
      <p className="lede">
        The agent turns a messy rule into a threshold, asks each applicant for a proof, pays a small fee per check, and
        writes a shortlist. AI never decides trust. The contract does.
      </p>

      <section className="card">
        <label>
          Criteria
          <input value={criteria} onChange={(event) => setCriteria(event.target.value)} />
        </label>
        <button type="button" disabled={busy} onClick={() => void run()}>
          Screen Amina, Brian and Chebet
        </button>
        {step ? <p className="muted">{step}</p> : null}
      </section>

      {result ? (
        <section className="card">
          <h2>Shortlist</h2>
          <p>
            Threshold KES {result.thresholdKes} for {result.nMonths} months. Spent{" "}
            {result.spentCents} USDC cents of a {result.spendCapCents} cent cap. Mode: {result.mode}.
          </p>
          {result.shortlist.map((row) => (
            <article key={row.name} className={`result ${row.pass ? "pass" : "fail"}`}>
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
            </article>
          ))}
        </section>
      ) : null}

      {error ? <p className="error">{error}</p> : null}
    </main>
  );
}
