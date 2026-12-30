import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  askMoney,
  buildIncomeProfile,
  checkOrder,
  formatKes,
  labelStatement,
  lastNMonths,
  ownNumberFromStatement,
  parseStatementText,
  restockCycleDays,
  weeklyInOut,
  type IncomeLabel,
  type IncomeProfile,
  type OrderCheck,
  type StatementTx,
} from "@kipato/core/browser";
import { api, jsonBody } from "../api";
import { readSession } from "../auth";
import { DashboardShell } from "../components/DashboardShell";

type Tab = "orders" | "money" | "prove" | "passport";
type ClaimKind = "rent" | "supplier" | "custom";
type StoredOrder = OrderCheck & { chat: string; sms: string };
type PassportRecord = {
  name: string;
  claim: string;
  nonceHex: string;
  txHash: string;
  link: string;
  thresholdKes: string;
  nMonths: number;
  createdAt: string;
};

const LABELS: IncomeLabel[] = ["sale", "own", "loan", "refund", "other"];
const LABEL_COPY: Record<IncomeLabel, string> = {
  sale: "Sale",
  own: "Own transfer",
  loan: "Loan",
  refund: "Refund",
  other: "Other",
};

function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode can block storage. The current session still works.
  }
}

export function WorkerPage() {
  const session = readSession();
  const [tab, setTab] = useState<Tab>("orders");
  const [chat, setChat] = useState("");
  const [sms, setSms] = useState("");
  const [orderResult, setOrderResult] = useState<OrderCheck | null>(null);
  const [orders, setOrders] = useState<StoredOrder[]>(() => readStore("kipato-orders", []));
  const [text, setText] = useState("");
  const [overrides, setOverrides] = useState<Record<string, IncomeLabel>>(() => readStore("kipato-labels", {}));
  const [ask, setAsk] = useState("");
  const [askAnswer, setAskAnswer] = useState("");
  const [claimKind, setClaimKind] = useState<ClaimKind>("rent");
  const [rent, setRent] = useState("15000");
  const [multiple, setMultiple] = useState("3");
  const [monthsN, setMonthsN] = useState("3");
  const [customThreshold, setCustomThreshold] = useState("30000");
  const [wallet, setWallet] = useState<{ publicKey: string; walletHex: string } | null>(null);
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passport, setPassport] = useState<PassportRecord | null>(() => readStore("kipato-passport", null));
  const [standing, setStanding] = useState<PassportRecord[]>(() => readStore("kipato-standing", []));
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);

  const txs: StatementTx[] = useMemo(() => (text.trim() ? parseStatementText(text) : []), [text]);
  const ownNumber = ownNumberFromStatement(text);
  const verifiedReceipts = orders.filter((order) => order.confirmedOnStatement && order.receipt).map((order) => order.receipt!);
  const labels = useMemo(
    () => labelStatement(txs, { ownNumber, verifiedReceipts }, overrides),
    [txs, ownNumber, verifiedReceipts, overrides],
  );
  const profile: IncomeProfile | null = useMemo(
    () => (txs.length ? buildIncomeProfile(txs, { labels }) : null),
    [txs, labels],
  );

  const thresholdKes = claimKind === "rent"
    ? String(BigInt(rent || "0") * BigInt(multiple || "0"))
    : claimKind === "supplier"
      ? customThreshold
      : customThreshold;
  const nMonths = Number(monthsN || "3");
  const claimMonths = profile ? lastNMonths({ ...profile, months: profile.provableMonths }, nMonths) : [];
  const gaps = claimMonths
    .filter((month) => month.incomeKes < BigInt(thresholdKes || "0"))
    .map((month) => ({ month: month.month, gap: BigInt(thresholdKes || "0") - month.incomeKes }));
  const rawTotal = profile?.months.reduce((sum, month) => sum + month.incomeKes, 0n) ?? 0n;
  const salesTotal = profile?.provableMonths.reduce((sum, month) => sum + month.incomeKes, 0n) ?? 0n;
  const weeks = weeklyInOut(txs);
  const restock = restockCycleDays(txs);

  useEffect(() => {
    if (session?.sample) {
      void fetch(`/samples/${session.sample}`).then((response) => response.text()).then(setText);
    }
  }, [session?.sample]);

  useEffect(() => {
    if (!passport?.link) {
      setQr("");
      return;
    }
    void QRCode.toDataURL(passport.link, { margin: 1, width: 180 }).then(setQr).catch(() => setQr(""));
  }, [passport?.link]);

  async function loadSample(name: string) {
    setError(null);
    setText(await fetch(`/samples/${name}`).then((response) => response.text()));
  }

  function verifyOrder() {
    const seen = orders.map((order) => order.receipt).filter((code): code is string => Boolean(code));
    const result = checkOrder({
      chat,
      sms,
      statementTxs: txs.length ? txs : undefined,
      seenReceipts: seen,
    });
    setOrderResult(result);
    if (result.verdict === "RELEASE") {
      const next = [...orders, { ...result, chat, sms }];
      setOrders(next);
      writeStore("kipato-orders", next);
    }
  }

  function cycleLabel(id: string) {
    const current = labels[id] ?? "other";
    const nextLabel = LABELS[(LABELS.indexOf(current) + 1) % LABELS.length]!;
    const next = { ...overrides, [id]: nextLabel };
    setOverrides(next);
    writeStore("kipato-labels", next);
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

  async function proveAndPublish() {
    if (!profile || !wallet) return;
    setBusy(true);
    setError(null);
    try {
      setProgress("Asking for a challenge…");
      const months = claimMonths.map((month) => ({
        month: month.month,
        amountKes: month.incomeKes.toString(),
      }));
      const challenge = await api<{ nonceHex: string; expiry: string }>("/v1/challenge", jsonBody({}));
      setProgress("Simulated issuer is signing monthly sales totals…");
      const signed = await api("/v1/issue", jsonBody({
        months,
        walletHex: wallet.walletHex,
        nonceHex: challenge.nonceHex,
        expiry: challenge.expiry,
        thresholdKes,
      }));
      setProgress("Building the proof. This takes about 18 seconds…");
      const proved = await api<{ proof: { nonceHex: string } }>("/v1/prove", jsonBody({
        signed,
        walletHex: wallet.walletHex,
        nonceHex: challenge.nonceHex,
        expiry: challenge.expiry,
        thresholdKes,
      }));
      setProgress("Publishing the pass on Stellar…");
      const published = await api<{ nonceHex: string; txHash: string; link: string }>("/v1/publish", jsonBody({
        proof: proved.proof,
        expectedWalletHex: wallet.walletHex,
        holderName: session?.name ?? "Worker",
      }));
      const record: PassportRecord = {
        name: session?.name ?? "Worker",
        claim: `Earns at least KES ${thresholdKes} a month for ${nMonths} months`,
        nonceHex: published.nonceHex,
        txHash: published.txHash,
        link: published.link,
        thresholdKes,
        nMonths,
        createdAt: new Date().toISOString(),
      };
      setPassport(record);
      writeStore("kipato-passport", record);
      const nextStanding = [record, ...standing.filter((row) => row.nonceHex !== record.nonceHex)];
      setStanding(nextStanding);
      writeStore("kipato-standing", nextStanding);
      setTab("passport");
      setProgress("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish this claim");
      setProgress("");
    } finally {
      setBusy(false);
    }
  }

  const guide = tab === "orders"
    ? "Paste the buyer chat and the M-Pesa SMS. A text-only match is never shown as confirmed."
    : tab === "money"
      ? "Loans, own transfers and refunds stay out of provable income. Tap a label to change it."
      : tab === "prove"
        ? "The claim uses sales only. A fresh wallet per claim keeps receipts harder to link."
        : "Share the passport link. The landlord needs no wallet and no payment.";

  return (
    <DashboardShell
      eyebrow="Worker · statement stays on this device"
      title="Verify orders, understand money, then share a passport."
      guide={guide}
      steps={[
        { id: "orders", label: "Verify orders", done: orders.length > 0 },
        { id: "money", label: "Understand money", done: Boolean(profile) },
        { id: "prove", label: "Prove a claim", done: Boolean(passport) },
        { id: "share", label: "Share the passport", done: Boolean(passport) },
      ]}
    >
      <div className="tabs">
        {(["orders", "money", "prove", "passport"] as Tab[]).map((id) => (
          <button key={id} type="button" className={tab === id ? "tab on" : "tab"} onClick={() => setTab(id)}>
            {id === "orders" ? "Orders" : id === "money" ? "Money" : id === "prove" ? "Prove" : "Passport"}
          </button>
        ))}
      </div>

      {tab === "orders" ? (
        <section className="panel">
          <h2>Check a buyer payment</h2>
          <p className="muted">Rules only. No model reads this chat.</p>
          <div className="grid two">
            <label>
              Buyer chat
              <textarea value={chat} onChange={(event) => setChat(event.target.value)} rows={6} placeholder="Hi I am Achieng Buyer. Total KES 18000.00. Date 2026-09-04" />
            </label>
            <label>
              M-Pesa confirmation SMS
              <textarea value={sms} onChange={(event) => setSms(event.target.value)} rows={6} placeholder="WAN09SL001 Confirmed. You have received Ksh18000.00 from ACHIENG BUYER …" />
            </label>
          </div>
          <div className="row wrap">
            <button type="button" className="btn" onClick={verifyOrder}>
              Check order
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                void fetch("/samples/wanjiru-orders.txt").then((response) => response.text()).then((sample) => {
                  const first = sample.split("ORDER 2")[0] ?? "";
                  setChat(first.match(/CHAT:\s*(.*)/)?.[1] ?? "");
                  setSms(first.match(/SMS:\s*(.*)/)?.[1] ?? "");
                });
              }}
            >
              Load Wanjiru sample order
            </button>
          </div>
          {orderResult ? (
            <article className={`result ${orderResult.verdict === "RELEASE" ? "pass" : "fail"}`}>
              <p className="eyebrow">{orderResult.verdict}</p>
              <ul>
                {orderResult.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
              <p className="muted">
                {orderResult.confirmedOnStatement
                  ? "Confirmed on your statement."
                  : "A text-only match is never shown as confirmed."}
              </p>
            </article>
          ) : null}
        </section>
      ) : null}

      {tab === "money" ? (
        <>
          <section className="panel">
            <h2>Open the statement on this device</h2>
            <div className="row wrap">
              <button type="button" className="btn ghost" onClick={() => void loadSample("wanjiru-statement.txt")}>
                Load Wanjiru sample
              </button>
              <button type="button" className="btn ghost" onClick={() => void loadSample("chebet-statement.txt")}>
                Load Chebet sample
              </button>
            </div>
            <label className="dropzone">
              <strong>Drop a text statement here</strong>
              <span>Parsed in the browser. The raw file is not uploaded.</span>
              <input
                type="file"
                accept=".txt,.csv,text/plain"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void file.text().then(setText);
                }}
              />
            </label>
          </section>

          {profile ? (
            <section className="panel">
              <div className="panel-head">
                <h2>Provable income is sales only</h2>
                <span className={`chip ${profile.steadiness}`}>{profile.steadiness}</span>
              </div>
              <div className="stat-row">
                <article>
                  <span>Raw incoming</span>
                  <strong>KES {formatKes(rawTotal * 100n)}</strong>
                </article>
                <article>
                  <span>Provable sales</span>
                  <strong>KES {formatKes(salesTotal * 100n)}</strong>
                </article>
                <article>
                  <span>Left out</span>
                  <strong>KES {formatKes((rawTotal - salesTotal) * 100n)}</strong>
                </article>
              </div>
              <p className={salesTotal < rawTotal ? "status ok" : "muted"}>
                {salesTotal < rawTotal
                  ? "Provable income is lower than raw income because loans, own transfers and refunds are left out."
                  : "Every incoming row is currently labelled as a sale."}
              </p>
              <p className="muted">{profile.steadinessNote}</p>
              <h3>Incoming rows</h3>
              <ul className="label-list">
                {txs.filter((tx) => tx.direction === "in").map((tx) => (
                  <li key={tx.id}>
                    <div>
                      <strong>{tx.date}</strong> · KES {formatKes(tx.amountCents)}
                      <p className="muted">{tx.details}</p>
                    </div>
                    <button type="button" className="chip" onClick={() => cycleLabel(tx.id)}>
                      {LABEL_COPY[labels[tx.id] ?? "other"]}
                    </button>
                  </li>
                ))}
              </ul>
              <h3>Weekly money in vs out</h3>
              <div className="bars">
                {weeks.map((week) => (
                  <div key={week.week} className="bar-row">
                    <span>{week.week}</span>
                    <div>
                      <div className="bar-track"><div className="bar-fill" style={{ width: `${Number((week.inCents * 100n) / (week.inCents + week.outCents || 1n))}%` }} /></div>
                      <small>In KES {formatKes(week.inCents)} · Out KES {formatKes(week.outCents)}</small>
                    </div>
                  </div>
                ))}
              </div>
              <p>Restock cycle: {restock.length ? `${restock.join(" days, ")} days between supplier payments` : "Need two supplier payments to measure a cycle."}</p>
              {profile.split ? (
                <p className="muted">
                  Suggested split: {profile.split.needs}% restock, {profile.split.wants}% personal, {profile.split.savings}% savings.
                </p>
              ) : null}
              <article className="savings-card">
                <h3>Savings picture</h3>
                <p>
                  Moving the savings share into USDC on Stellar would be a separate transfer. This card does not send money.
                  Testnet only. No live exchange rate is claimed.
                </p>
                <p>
                  Savings share of outgoing labels: {profile.split?.savings ?? 0}%.
                </p>
              </article>
              <label>
                Ask your money
                <input value={ask} onChange={(event) => setAsk(event.target.value)} placeholder="Can I afford rent of 15000?" />
              </label>
              <button
                type="button"
                className="btn ghost"
                onClick={() => setAskAnswer(askMoney(ask, txs, labels).answer)}
              >
                Ask on this device
              </button>
              {askAnswer ? <p>{askAnswer}</p> : null}
            </section>
          ) : null}
        </>
      ) : null}

      {tab === "prove" ? (
        <section className="panel">
          <h2>Choose a claim</h2>
          <div className="row wrap">
            <button type="button" className={claimKind === "rent" ? "btn" : "btn ghost"} onClick={() => setClaimKind("rent")}>Rent</button>
            <button type="button" className={claimKind === "supplier" ? "btn" : "btn ghost"} onClick={() => setClaimKind("supplier")}>Supplier credit</button>
            <button type="button" className={claimKind === "custom" ? "btn" : "btn ghost"} onClick={() => setClaimKind("custom")}>Custom</button>
          </div>
          {claimKind === "rent" ? (
            <div className="grid three">
              <label>Rent (KES)<input value={rent} onChange={(event) => setRent(event.target.value.replace(/[^\d]/g, ""))} /></label>
              <label>Times rent<input value={multiple} onChange={(event) => setMultiple(event.target.value.replace(/[^\d]/g, ""))} /></label>
              <label>Months<input value={monthsN} onChange={(event) => setMonthsN(event.target.value.replace(/[^\d]/g, ""))} /></label>
            </div>
          ) : (
            <div className="grid two">
              <label>Threshold (KES)<input value={customThreshold} onChange={(event) => setCustomThreshold(event.target.value.replace(/[^\d]/g, ""))} /></label>
              <label>Months<input value={monthsN} onChange={(event) => setMonthsN(event.target.value.replace(/[^\d]/g, ""))} /></label>
            </div>
          )}
          <p className="threshold-banner">This claim will reveal: at least KES {thresholdKes} a month for {nMonths} months, the wallet, and the simulated signer.</p>
          <p className="muted">It hides the statement, clients, loans, refunds and exact monthly sales.</p>
          {gaps.length ? (
            <p className="status no">
              {gaps.map((gap) => `${gap.month} is short by KES ${gap.gap.toString()}`).join(". ")}.
            </p>
          ) : (
            <p className="status ok">Every selected sales month meets this claim on this device.</p>
          )}
          <p className="banner">Use a fresh wallet per claim. The on-chain receipt is public and pseudonymous.</p>
          <div className="row wrap">
            <button type="button" className="btn" disabled={busy} onClick={() => void createWallet()}>
              {wallet ? "New wallet for this claim" : "Create wallet"}
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy || !wallet || !profile || gaps.length > 0 || claimMonths.length < nMonths}
              onClick={() => void proveAndPublish()}
            >
              {busy ? "Working…" : "Prove and publish"}
            </button>
          </div>
          {wallet ? <p className="wallet-id">{wallet.publicKey}</p> : null}
          {progress ? <p className="muted">{progress}</p> : null}
        </section>
      ) : null}

      {tab === "passport" ? (
        <section className="panel">
          <h2>Passport</h2>
          {passport ? (
            <article className="passport-share">
              <p className="eyebrow">{passport.name}</p>
              <h3>{passport.claim}</h3>
              <p>
                Signer: SIMULATED issuer <span className="chip">Simulated issuer</span>
              </p>
              <p className="muted">{passport.createdAt.slice(0, 10)}</p>
              <p>
                <a href={passport.link}>{passport.link}</a>
              </p>
              {qr ? <img src={qr} alt="QR code for the passport link" /> : null}
              <div className="row wrap">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    void navigator.clipboard.writeText(passport.link);
                    setCopied(true);
                  }}
                >
                  {copied ? "Copied" : "Copy link"}
                </button>
                <a className="btn ghost" href={`https://wa.me/?text=${encodeURIComponent(passport.link)}`} target="_blank" rel="noreferrer">
                  WhatsApp share
                </a>
              </div>
              <p className="muted">The proof expires. The on-chain receipt stays. There is no revoke button that erases a public receipt.</p>
            </article>
          ) : (
            <p>Publish a claim first. The landlord link will appear here.</p>
          )}
          <h3>Standing</h3>
          <p className="muted">Active claims only. This is not a credit score, and no number is invented.</p>
          <ul>
            {standing.map((row) => (
              <li key={row.nonceHex}>
                {row.claim} · <a href={row.link}>open</a>
              </li>
            ))}
          </ul>
          <p className="muted">Roadmap, not built: creator campaign credential, mortgage-grade claim.</p>
        </section>
      ) : null}

      {error ? <p className="error">{error}</p> : null}
    </DashboardShell>
  );
}
