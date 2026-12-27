import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { testnetExplorerTxUrl } from "@kipato/core/browser";
import { portraitFor } from "../auth";

type ReceiptView = {
  nonceHex: string;
  thresholdKes: string;
  nMonths: number;
  firstMonth: number;
  issuerIdHex: string;
  verifiedAt: string;
  issuerTrusted: boolean;
  simulatedIssuer: boolean;
  issuerLabel: string;
  contractId: string;
  txHash: string | null;
  explorer: string | null;
  learned: string;
  hidden: string;
  holderName: string | null;
};

function cleanHolderName(value: string | null): string | null {
  const name = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!name || name.length > 60) return null;
  if (!/^[\p{L}][\p{L} .'-]*$/u.test(name)) return null;
  return name;
}

type ViewState = "loading" | "verified" | "missing" | "expired" | "error";

function barcodeBars(seed: string): number[] {
  return Array.from(seed.slice(0, 48), (char, index) => {
    const code = char.charCodeAt(0) + index * 7;
    return 1 + (code % 4);
  });
}

export function PassportPage() {
  const { nonce = "" } = useParams();
  const [params] = useSearchParams();
  const tx = params.get("tx");
  const [state, setState] = useState<ViewState>("loading");
  const [receipt, setReceipt] = useState<ReceiptView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showInvoke, setShowInvoke] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setState("loading");
      setError(null);
      try {
        const response = await fetch(`/v1/receipt/${nonce}`);
        if (response.status === 404) {
          if (!cancelled) setState("missing");
          return;
        }
        if (!response.ok) throw new Error("network");
        const body = (await response.json()) as ReceiptView;
        if (cancelled) return;
        setReceipt(body);
        // A removed issuer means the signer is no longer trusted, even if a receipt exists.
        setState(body.issuerTrusted ? "verified" : "expired");
      } catch {
        if (!cancelled) {
          setState("error");
          setError("The network could not read this receipt.");
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  const hash = receipt?.txHash ?? tx;
  const holderName = cleanHolderName(receipt?.holderName ?? null) ?? cleanHolderName(params.get("name"));
  const explorer = hash ? testnetExplorerTxUrl(hash) : null;
  const invoke = receipt
    ? `stellar contract invoke --id ${receipt.contractId} --network testnet -- get_receipt --nonce ${nonce}`
    : "";
  const bars = useMemo(() => barcodeBars(nonce || "kipato"), [nonce]);
  const serial = nonce ? `KP-${nonce.slice(0, 4).toUpperCase()}` : "KP-0000";
  const checked = receipt ? new Date(Number(receipt.verifiedAt) * 1000).toISOString().slice(0, 10) : "";
  const firstMonth = receipt ? String(receipt.firstMonth).replace(/^(\d{4})(\d{2})$/, "$1-$2") : "";
  const claim = receipt
    ? `Earns at least KES ${Number(receipt.thresholdKes).toLocaleString("en-KE")} a month for ${receipt.nMonths} months.`
    : "";

  return (
    <div className="passport-page">
      <header className="land-nav">
        <Link to="/" className="brand">
          Kipato
        </Link>
        <span className="muted">Public passport · no login</span>
      </header>

      <main className="id-stage">
        <article className="id-card rise">
          <div className="id-top">
            <div className="id-brand">
              <span className="id-globe" aria-hidden="true">
                ⊕
              </span>
              <div>
                <p className="id-kicker">Kipato passport</p>
                <p className="id-sub">Real claim. Hidden statement.</p>
              </div>
            </div>
            <p className="id-serial">
              {serial} <span aria-hidden="true">✦</span>
            </p>
          </div>

          {state === "loading" ? <h1 className="id-status-title">Reading the receipt…</h1> : null}
          {state === "missing" ? (
            <>
              <h1 className="id-status-title">Not found</h1>
              <p>No on-chain receipt exists for this nonce.</p>
            </>
          ) : null}
          {state === "error" ? (
            <>
              <h1 className="id-status-title">Network error</h1>
              <p>{error}</p>
            </>
          ) : null}
          {state === "expired" ? (
            <>
              <h1 className="id-status-title">Expired signer</h1>
              <p>A receipt exists, but the issuer is no longer trusted on the contract.</p>
            </>
          ) : null}

          {state === "verified" && receipt ? (
            <>
              <div className="id-main">
                <div className="id-photo-col">
                  <div className="id-photo">
                    {holderName ? (
                      <img src={portraitFor(holderName)} alt="" />
                    ) : (
                      <span className="id-photo-mark">✓</span>
                    )}
                    <span className="id-photo-heart" aria-hidden="true">
                      ♡
                    </span>
                    {holderName ? <span className="id-photo-mark small">✓</span> : null}
                  </div>
                  <div className="id-barcode" aria-hidden="true">
                    {bars.map((width, index) => (
                      <span key={`${nonce}-${index}`} style={{ width: `${width}px` }} />
                    ))}
                  </div>
                </div>

                <div className="id-fields">
                  <p className="id-label">Name</p>
                  <h1>{holderName ?? "Name not attached"}</h1>
                  <p className="id-label">Claim</p>
                  <p className="id-claim">{claim}</p>
                  <p className="id-label">Status</p>
                  <p className="id-chip">{receipt.issuerTrusted ? "Verified" : "Expired"}</p>
                  <div className="id-rule" />
                  <div className="id-rule short" />
                </div>
              </div>

              <section className="id-checks">
                <p className="id-label">What this passport proves</p>
                <ul>
                  <li>threshold met for {receipt.nMonths} months</li>
                  <li>sales income only, not loans or refunds</li>
                  <li>signed by {receipt.issuerLabel}</li>
                  <li>statement, clients and balances stayed hidden</li>
                </ul>
                <p className="id-note">
                  progress
                  <br />
                  looks good
                  <br />
                  on chain ♡
                </p>
              </section>

              <div className="id-split">
                <section>
                  <p className="id-label">Checked</p>
                  <p className="id-strong">{checked}</p>
                  <p className="id-label">First month</p>
                  <p className="id-strong">{firstMonth}</p>
                </section>
                <section>
                  <p className="id-label">Important</p>
                  <p>
                    The verifier learned {receipt.learned}. They did not learn {receipt.hidden}.
                  </p>
                </section>
              </div>

              <section className="id-banner">
                <span aria-hidden="true">✳</span>
                <p>Share this for a landlord, supplier, or anyone who needs the claim without the statement.</p>
                <span aria-hidden="true">♡</span>
              </section>

              {explorer ? (
                <p className="id-tx">
                  Stellar check:{" "}
                  <a href={explorer} target="_blank" rel="noreferrer">
                    {hash}
                  </a>
                </p>
              ) : (
                <p className="muted">The receipt is on chain. The verify transaction hash could not be recovered.</p>
              )}
            </>
          ) : null}

          {receipt ? (
            <section className="id-verify">
              <button type="button" className="text-btn" onClick={() => setShowInvoke((value) => !value)}>
                {showInvoke ? "Hide the free read" : "Verify for yourself"}
              </button>
              {showInvoke ? (
                <>
                  <p className="muted">Contract ID {receipt.contractId}</p>
                  <textarea readOnly value={invoke} rows={3} />
                </>
              ) : null}
            </section>
          ) : null}

          <div className="id-barcode wide" aria-hidden="true">
            {bars.map((width, index) => (
              <span key={`wide-${nonce}-${index}`} style={{ width: `${width}px` }} />
            ))}
          </div>
          <p className="id-foot">Testnet only · Simulated issuer · No login</p>
        </article>
      </main>
    </div>
  );
}
