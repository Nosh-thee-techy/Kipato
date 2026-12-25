import { Link } from "react-router-dom";

export function HomePage() {
  return (
    <main className="page">
      <p className="eyebrow">Working name · Swahili for income</p>
      <h1>Prove what you earn, without showing everything.</h1>
      <p className="lede">
        A freelancer can show a landlord “I earn at least KES X a month” without handing over an M-Pesa statement.
        The statement stays on the phone. A verifier sees pass or fail, and who signed the data.
      </p>
      <div className="grid two">
        <Link className="card link" to="/worker">
          <h2>I need to be believed</h2>
          <p>Open a sample statement on this device, see the income profile, and make a threshold proof.</p>
        </Link>
        <Link className="card link" to="/verifier">
          <h2>I need to check a claim</h2>
          <p>Set a rent rule, verify a proof on Stellar, and keep the transaction as the receipt.</p>
        </Link>
      </div>
      <section className="card">
        <h2>Honest limits in this demo</h2>
        <ul>
          <li>The issuer is simulated. It signs the monthly totals it is given.</li>
          <li>Proving runs on the backend, which sees those totals and never the raw statement.</li>
          <li>This is not a credit score. Testnet only. Smartphone only.</li>
        </ul>
      </section>
    </main>
  );
}
