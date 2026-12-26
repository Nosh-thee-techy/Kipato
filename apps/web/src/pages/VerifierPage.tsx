import { useState } from "react";
import { api, jsonBody } from "../api";
import { DashboardShell } from "../components/DashboardShell";

type CheckResult = {
  pass: boolean;
  thresholdKes: string;
  nMonths: number;
  issuerLabel: string;
  txHash: string;
  explorer: string;
  contractId: string;
  learned: string;
};

export function VerifierPage() {
  const [rent, setRent] = useState("15000");
  const [multiple, setMultiple] = useState("3");
  const [months, setMonths] = useState("3");
  const [wallet, setWallet] = useState("");
  const [proof, setProof] = useState(() => sessionStorage.getItem("kipato-proof") ?? "");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const threshold = String(BigInt(rent || "0") * BigInt(multiple || "0"));

  async function check() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const parsed = JSON.parse(proof);
      if (String(parsed.thresholdKes) !== threshold || Number(parsed.nMonths) !== Number(months)) {
        throw new Error("This proof was made for a different threshold or month count.");
      }
      if (Number(parsed.expiry) * 1000 < Date.now()) {
        throw new Error("expired");
      }
      let expectedWalletHex = parsed.walletHex as string;
      if (wallet.trim()) {
        const raw = await api<{ walletHex: string }>("/v1/wallet-bytes", jsonBody({ publicKey: wallet.trim() }));
        expectedWalletHex = raw.walletHex;
      }
      const checked = await api<CheckResult>("/v1/verify", jsonBody({ proof: parsed, expectedWalletHex }));
      setResult(checked);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Check failed";
      setError(message === "expired" ? "Expired" : message);
    } finally {
      setBusy(false);
    }
  }

  const guide = result
    ? result.pass
      ? "The contract accepted this claim. Keep the transaction hash for the file."
      : "The claim did not meet the rule. You still do not see the statement."
    : proof
      ? "A proof is ready. Check that the rent rule matches, then verify on Stellar."
      : "Set the rent rule first. Then paste the applicant’s proof. You will not see their statement.";

  return (
    <DashboardShell
      eyebrow="Verifier · proof, not paperwork"
      title="Ask for a threshold, not a statement."
      guide={guide}
      steps={[
        { id: "rule", label: "Set the rent rule", done: Boolean(rent && multiple && months) },
        { id: "proof", label: "Receive a proof", done: Boolean(proof.trim()) },
        { id: "check", label: "Verify on Stellar", done: Boolean(result) },
      ]}
    >
      <p className="lede">
        This dashboard verifies the proof on Stellar and keeps the transaction hash as the receipt. The agent dashboard
        pays a small USDC fee per check over x402.
      </p>

      <section className="panel">
        <h2>What does the applicant need to earn?</h2>
        <div className="grid three">
          <label>
            Rent (KES)
            <input value={rent} onChange={(event) => setRent(event.target.value.replace(/[^\d]/g, ""))} />
          </label>
          <label>
            Times rent
            <input value={multiple} onChange={(event) => setMultiple(event.target.value.replace(/[^\d]/g, ""))} />
          </label>
          <label>
            Months
            <input value={months} onChange={(event) => setMonths(event.target.value.replace(/[^\d]/g, ""))} />
          </label>
        </div>
        <p className="threshold-banner">
          Threshold: <strong>KES {threshold}</strong> a month for {months} months.
        </p>
        <label>
          Applicant wallet
          <input value={wallet} onChange={(event) => setWallet(event.target.value.trim())} placeholder="G..." />
        </label>
      </section>

      <section className="panel">
        <h2>Proof from the applicant</h2>
        <p className="muted">Paste the proof JSON. If a worker made one in this browser, it is already here.</p>
        <textarea value={proof} onChange={(event) => setProof(event.target.value)} rows={10} placeholder="Paste the proof JSON" />
        <button type="button" className="btn" disabled={busy || !proof.trim()} onClick={() => void check()}>
          {busy ? "Checking on Stellar…" : "Verify on Stellar"}
        </button>
      </section>

      {result ? (
        <section className={`panel result ${result.pass ? "pass" : "fail"}`}>
          <p className="eyebrow">{result.pass ? "Pass" : "Fail"}</p>
          <h2>{result.pass ? "This claim meets the rule." : "This claim does not meet the rule."}</h2>
          <p>
            {result.pass
              ? `At least KES ${result.thresholdKes} a month for ${result.nMonths} months.`
              : `Not enough for KES ${result.thresholdKes} a month for ${result.nMonths} months.`}
          </p>
          <p>Signer: {result.issuerLabel}</p>
          <p>
            Receipt:{" "}
            <a href={result.explorer} target="_blank" rel="noreferrer">
              {result.txHash}
            </a>
          </p>
          <p className="muted">You learned: {result.learned}. Nothing else.</p>
        </section>
      ) : null}

      {error ? <p className="error">{error}</p> : null}
    </DashboardShell>
  );
}
