import { useMemo, useState } from "react";
import {
  buildIncomeProfile,
  formatKes,
  lastNMonths,
  parseStatementText,
  type IncomeProfile,
} from "@kipato/core";
import { api, jsonBody } from "../api";

const SAMPLES = [
  { id: "chebet-statement.txt", label: "Chebet · clear pass" },
  { id: "amina-statement.txt", label: "Amina · pass" },
  { id: "brian-statement.txt", label: "Brian · fail" },
];

export function WorkerPage() {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wallet, setWallet] = useState<{ publicKey: string; walletHex: string } | null>(null);
  const [proofJson, setProofJson] = useState("");
  const [threshold, setThreshold] = useState("45000");

  const profile: IncomeProfile | null = useMemo(() => {
    if (!text.trim()) return null;
    return buildIncomeProfile(parseStatementText(text));
  }, [text]);

  async function loadSample(name: string) {
    setError(null);
    const response = await fetch(`/samples/${name}`);
    setText(await response.text());
    setProofJson("");
  }

  async function onFile(file: File) {
    setError(null);
    // Text is read in the browser. The raw statement is not uploaded.
    setText(await file.text());
    setProofJson("");
  }

  async function createWallet() {
    setBusy(true);
    setError(null);
    try {
      const created = await api<{ publicKey: string }>("/v1/wallet", jsonBody({}));
      const raw = await api<{ walletHex: string }>("/v1/wallet-bytes", jsonBody({ publicKey: created.publicKey }));
      setWallet({ publicKey: created.publicKey, walletHex: raw.walletHex });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create a testnet wallet");
    } finally {
      setBusy(false);
    }
  }

  async function prove() {
    if (!profile || !wallet) return;
    setBusy(true);
    setError(null);
    try {
      const months = lastNMonths(profile, 3).map((month) => ({
        month: month.month,
        amountKes: month.incomeKes.toString(),
      }));
      const challenge = await api<{ nonceHex: string; expiry: string }>("/v1/challenge", jsonBody({}));
      const signed = await api("/v1/issue", jsonBody({
        months,
        walletHex: wallet.walletHex,
        nonceHex: challenge.nonceHex,
        expiry: challenge.expiry,
        thresholdKes: threshold,
      }));
      const proved = await api<{ proof: unknown }>("/v1/prove", jsonBody({
        signed,
        walletHex: wallet.walletHex,
        nonceHex: challenge.nonceHex,
        expiry: challenge.expiry,
        thresholdKes: threshold,
      }));
      const packed = JSON.stringify(proved.proof, null, 2);
      setProofJson(packed);
      sessionStorage.setItem("kipato-proof", packed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not make a proof");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <p className="eyebrow">Worker · statement stays on this device</p>
      <h1>See your income, then prove a threshold.</h1>
      <p className="lede">Nothing on this page uploads the statement. Only monthly totals go to the simulated issuer.</p>

      <section className="card">
        <h2>1. Open a statement</h2>
        <div className="row wrap">
          {SAMPLES.map((sample) => (
            <button key={sample.id} type="button" onClick={() => loadSample(sample.id)}>
              {sample.label}
            </button>
          ))}
        </div>
        <label className="file">
          Or choose a text statement
          <input
            type="file"
            accept=".txt,.csv,text/plain"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onFile(file);
            }}
          />
        </label>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Paste statement text here. It is parsed in the browser."
          rows={8}
        />
      </section>

      {profile ? (
        <section className="card">
          <h2>2. Income profile</h2>
          <p>
            Typical month: <strong>KES {formatKes(profile.medianMonthlyKes * 100n)}</strong>. {profile.steadinessNote}
          </p>
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th>Income in</th>
                <th>Payments</th>
              </tr>
            </thead>
            <tbody>
              {profile.months.map((month) => (
                <tr key={month.month}>
                  <td>{month.month}</td>
                  <td>KES {formatKes(month.incomeCents)}</td>
                  <td>{month.inCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {profile.split ? (
            <p className="muted">
              Suggested split from outgoing labels: {profile.split.needs}% needs, {profile.split.wants}% wants,{" "}
              {profile.split.savings}% savings. {profile.split.reason}
            </p>
          ) : null}
          <p className="muted">
            Last 3 months vs KES {threshold}:{" "}
            {lastNMonths(profile, 3).every((month) => month.incomeKes >= BigInt(threshold || "0"))
              ? "clears on this device"
              : "does not clear on this device"}
          </p>
        </section>
      ) : null}

      <section className="card">
        <h2>3. Testnet wallet and proof</h2>
        <button type="button" disabled={busy} onClick={() => void createWallet()}>
          Create a testnet wallet, funded by friendbot
        </button>
        {wallet ? <p>Wallet {wallet.publicKey}</p> : null}
        <label>
          Threshold in whole shillings
          <input value={threshold} onChange={(event) => setThreshold(event.target.value.replace(/[^\d]/g, ""))} />
        </label>
        <button type="button" disabled={busy || !profile || !wallet} onClick={() => void prove()}>
          Ask the SIMULATED issuer to sign, then prove
        </button>
      </section>

      {proofJson ? (
        <section className="card">
          <h2>4. Proof for a verifier</h2>
          <p className="banner">SIMULATED issuer. This proof has no amounts, clients or transactions.</p>
          <textarea readOnly value={proofJson} rows={12} />
        </section>
      ) : null}

      {error ? <p className="error">{error}</p> : null}
    </main>
  );
}
