import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { testnetExplorerTxUrl } from "@kipato/core/browser";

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
};

type ViewState = "loading" | "verified" | "missing" | "expired" | "error";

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
  const explorer = hash ? testnetExplorerTxUrl(hash) : null;
  const invoke = receipt
    ? `stellar contract invoke --id ${receipt.contractId} --network testnet -- get_receipt --nonce ${nonce}`
    : "";

  return (
    <div className="passport-page">
      <header className="land-nav">
        <Link to="/" className="brand">
          Kipato
        </Link>
        <span className="muted">Public passport · no login</span>
      </header>
      <main className="passport-card rise">
        <p className="eyebrow">Landlord view</p>
        {state === "loading" ? <h1>Reading the receipt…</h1> : null}
        {state === "missing" ? (
          <>
            <h1>Not found</h1>
            <p>No on-chain receipt exists for this nonce.</p>
          </>
        ) : null}
        {state === "error" ? (
          <>
            <h1>Network error</h1>
            <p>{error}</p>
          </>
        ) : null}
        {state === "expired" ? (
          <>
            <h1>Expired signer</h1>
            <p>A receipt exists, but the issuer is no longer trusted on the contract.</p>
          </>
        ) : null}
        {state === "verified" && receipt ? (
          <>
            <div className="tick">✓</div>
            <h1>Verified</h1>
            <p className="claim">
              Earns at least KES {Number(receipt.thresholdKes).toLocaleString("en-KE")} a month for {receipt.nMonths}{" "}
              months.
            </p>
            <p>
              Signer: {receipt.issuerLabel} <span className="chip">Simulated issuer</span>
            </p>
            <p className="muted">
              Checked {new Date(Number(receipt.verifiedAt) * 1000).toISOString().slice(0, 10)}. First month{" "}
              {String(receipt.firstMonth).replace(/^(\d{4})(\d{2})$/, "$1-$2")}.
            </p>
            {explorer ? (
              <p>
                Stellar check:{" "}
                <a href={explorer} target="_blank" rel="noreferrer">
                  {hash}
                </a>
              </p>
            ) : (
              <p className="muted">The receipt is on chain. This link did not include a transaction hash.</p>
            )}
            <p>
              The verifier learned {receipt.learned}. They did not learn {receipt.hidden}.
            </p>
          </>
        ) : null}

        {receipt ? (
          <section className="panel">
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
        <p className="muted tiny">Testnet only. The issuer in this demo is simulated.</p>
      </main>
    </div>
  );
}
