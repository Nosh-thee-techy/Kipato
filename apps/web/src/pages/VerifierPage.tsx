import { useState } from "react";
import { api, jsonBody } from "../api";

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

  return (
    <main className="page">
      <p className="eyebrow">Verifier</p>
      <h1>Ask for a threshold, not a statement.</h1>
      <p className="lede">
        This page verifies the proof on Stellar and keeps the transaction hash as the receipt. The agent page is the
        one that pays a small USDC fee per check over x402.
      </p>

      <section className="card">
        <h2>What you need</h2>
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
        <p>
          Threshold: <strong>KES {threshold}</strong> a month for {months} months.
        </p>
        <label>
          Applicant wallet
          <input value={wallet} onChange={(event) => setWallet(event.target.value.trim())} placeholder="G..." />
        </label>
      </section>

      <section className="card">
        <h2>Proof from the applicant</h2>
        <textarea value={proof} onChange={(event) => setProof(event.target.value)} rows={12} placeholder="Paste the proof JSON" />
        <button type="button" disabled={busy || !proof.trim()} onClick={() => void check()}>
          Verify on Stellar
        </button>
      </section>

      {result ? (
        <section className={`card result ${result.pass ? "pass" : "fail"}`}>
          <h2>{result.pass ? "Pass" : "Fail"}</h2>
          <p>
            {result.pass
              ? `This claim meets at least KES ${result.thresholdKes} a month for ${result.nMonths} months.`
              : `This claim does not meet KES ${result.thresholdKes} a month for ${result.nMonths} months.`}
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
    </main>
  );
}
