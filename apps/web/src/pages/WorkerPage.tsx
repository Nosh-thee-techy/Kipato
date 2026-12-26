import { useEffect, useMemo, useState } from "react";
import {
  buildIncomeProfile,
  formatKes,
  lastNMonths,
  parseStatementText,
  type IncomeProfile,
} from "@kipato/core/browser";
import { api, jsonBody } from "../api";
import { portraitFor, readSession } from "../auth";
import { DashboardShell } from "../components/DashboardShell";

const SAMPLES = [
  { id: "chebet-statement.txt", name: "Chebet Kiptoo", work: "Design freelancer · Nairobi" },
  { id: "amina-statement.txt", name: "Amina Otieno", work: "Writer · Nairobi" },
  { id: "brian-statement.txt", name: "Brian Otieno", work: "Gig worker · Nairobi" },
];

function statementPreview(text: string) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const customer = lines.find((line) => line.startsWith("Customer:"))?.replace("Customer:", "").trim() ?? "Your statement";
  const period = lines.find((line) => line.startsWith("Period:"))?.replace("Period:", "").trim() ?? "On this device";
  const rows = lines.filter((line) => /\d{4}-\d{2}-\d{2}/.test(line)).slice(0, 5);
  return { customer, period, rows, count: lines.filter((line) => /\d{4}-\d{2}-\d{2}/.test(line)).length };
}

export function WorkerPage() {
  const session = readSession();
  const [text, setText] = useState("");
  const [sampleId, setSampleId] = useState(session?.sample ?? "");
  const [showRaw, setShowRaw] = useState(false);
  const [showProof, setShowProof] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [wallet, setWallet] = useState<{ publicKey: string; walletHex: string } | null>(null);
  const [proofJson, setProofJson] = useState("");
  const [threshold, setThreshold] = useState("45000");

  const profile: IncomeProfile | null = useMemo(() => {
    if (!text.trim()) return null;
    return buildIncomeProfile(parseStatementText(text));
  }, [text]);

  const preview = text.trim() ? statementPreview(text) : null;
  const lastThree = profile ? lastNMonths(profile, 3) : [];
  const clears = lastThree.length > 0 && lastThree.every((month) => month.incomeKes >= BigInt(threshold || "0"));
  const maxKes = profile?.months.reduce((max, month) => (month.incomeKes > max ? month.incomeKes : max), 1n) ?? 1n;

  async function loadSample(name: string) {
    setError(null);
    setSampleId(name);
    const response = await fetch(`/samples/${name}`);
    setText(await response.text());
    setProofJson("");
    setCopied(false);
  }

  useEffect(() => {
    if (session?.sample) void loadSample(session.sample);
  }, [session?.sample]);

  async function onFile(file: File) {
    setError(null);
    setSampleId("");
    // Text is read in the browser. The raw statement is not uploaded.
    setText(await file.text());
    setProofJson("");
    setCopied(false);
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

  async function copyProof() {
    await navigator.clipboard.writeText(proofJson);
    setCopied(true);
  }

  const guide = !text
    ? "Pick a person, or drop a statement. I will keep the file on this device."
    : !profile
      ? "I could not read monthly income from that text yet. Check the statement format."
      : !wallet
        ? "This profile is private. Next, create a testnet wallet so the proof can be bound to you."
        : !proofJson
          ? "Ask the simulated issuer to sign the monthly totals, then make the threshold proof."
          : "Copy this proof to the verifier. It has no amounts, clients or transactions.";

  return (
    <DashboardShell
      eyebrow="Worker · statement stays on this device"
      title="See your income, then prove a threshold."
      guide={guide}
      steps={[
        { id: "statement", label: "Open a statement", done: Boolean(text) },
        { id: "profile", label: "Read your profile", done: Boolean(profile) },
        { id: "wallet", label: "Create a wallet", done: Boolean(wallet) },
        { id: "proof", label: "Make a proof", done: Boolean(proofJson) },
      ]}
    >
      <p className="lede">Nothing on this page uploads the statement. Only monthly totals go to the simulated issuer.</p>

      <section className="panel">
        <div className="panel-head">
          <h2>Whose statement are you opening?</h2>
          <p className="muted">These three people are invented for the demo.</p>
        </div>
        <div className="pick-grid">
          {SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className={sampleId === sample.id ? "pick-card selected" : "pick-card"}
              onClick={() => void loadSample(sample.id)}
            >
              <img src={portraitFor(sample.name)} alt="" />
              <strong>{sample.name}</strong>
              <span>{sample.work}</span>
            </button>
          ))}
        </div>
        <label
          className={dragOver ? "dropzone over" : "dropzone"}
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragOver(false);
            const file = event.dataTransfer.files[0];
            if (file) void onFile(file);
          }}
        >
          <strong>Drop a text statement here</strong>
          <span>or choose a file from this phone. It is parsed in the browser.</span>
          <input
            type="file"
            accept=".txt,.csv,text/plain"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onFile(file);
            }}
          />
        </label>
      </section>

      {preview ? (
        <section className="panel statement-sheet">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Private preview</p>
              <h2>{preview.customer}</h2>
              <p className="muted">
                {preview.period} · {preview.count} movements · SYNTHETIC sample
              </p>
            </div>
            <button type="button" className="text-btn" onClick={() => setShowRaw((value) => !value)}>
              {showRaw ? "Hide raw text" : "Paste or edit text"}
            </button>
          </div>
          <ul className="tx-list">
            {preview.rows.map((row) => (
              <li key={row}>{row}</li>
            ))}
          </ul>
          {showRaw ? (
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={8}
            />
          ) : null}
        </section>
      ) : null}

      {profile ? (
        <section className="panel">
          <div className="panel-head">
            <h2>Your income profile</h2>
            <span className={`chip ${profile.steadiness}`}>{profile.steadiness}</span>
          </div>
          <div className="stat-row">
            <article>
              <span>Typical month</span>
              <strong>KES {formatKes(profile.medianMonthlyKes * 100n)}</strong>
            </article>
            <article>
              <span>Lowest month</span>
              <strong>KES {formatKes(profile.minMonthlyKes * 100n)}</strong>
            </article>
            <article>
              <span>Highest month</span>
              <strong>KES {formatKes(profile.maxMonthlyKes * 100n)}</strong>
            </article>
          </div>
          <p className="muted">{profile.steadinessNote}</p>
          <div className="bars">
            {profile.months.map((month) => (
              <div key={month.month} className="bar-row">
                <span>{month.month}</span>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${Number((month.incomeKes * 100n) / maxKes)}%` }} />
                </div>
                <strong>KES {formatKes(month.incomeCents)}</strong>
              </div>
            ))}
          </div>
          {profile.split ? (
            <p className="muted">
              Suggested split: {profile.split.needs}% needs, {profile.split.wants}% wants, {profile.split.savings}% savings.
            </p>
          ) : null}
          <p className={clears ? "status ok" : "status no"}>
            Last 3 months vs KES {threshold}: {clears ? "clears on this device" : "does not clear on this device"}
          </p>
        </section>
      ) : null}

      <section className="panel">
        <h2>Make a proof a landlord can check</h2>
        <div className="prove-grid">
          <article>
            <span>1</span>
            <h3>Testnet wallet</h3>
            <p className="muted">Friendbot funds this demo wallet. It is not a real M-Pesa account.</p>
            <button type="button" className="btn" disabled={busy} onClick={() => void createWallet()}>
              {wallet ? "Wallet ready" : "Create wallet"}
            </button>
            {wallet ? <p className="wallet-id">{wallet.publicKey}</p> : null}
          </article>
          <article>
            <span>2</span>
            <h3>Threshold</h3>
            <label>
              Whole shillings
              <input value={threshold} onChange={(event) => setThreshold(event.target.value.replace(/[^\d]/g, ""))} />
            </label>
            <button type="button" className="btn" disabled={busy || !profile || !wallet} onClick={() => void prove()}>
              {busy ? "Working…" : "Sign totals and prove"}
            </button>
          </article>
        </div>
      </section>

      {proofJson ? (
        <section className="panel proof-ready">
          <p className="eyebrow">Ready for a verifier</p>
          <h2>This proof hides the statement</h2>
          <p className="banner">SIMULATED issuer. No amounts, clients or transactions are in the proof.</p>
          <div className="row wrap">
            <button type="button" className="btn" onClick={() => void copyProof()}>
              {copied ? "Copied" : "Copy proof"}
            </button>
            <button type="button" className="btn ghost" onClick={() => setShowProof((value) => !value)}>
              {showProof ? "Hide proof JSON" : "Show proof JSON"}
            </button>
          </div>
          {showProof ? <textarea readOnly value={proofJson} rows={8} /> : null}
        </section>
      ) : null}

      {error ? <p className="error">{error}</p> : null}
    </DashboardShell>
  );
}
