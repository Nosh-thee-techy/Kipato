import { Link } from "react-router-dom";

export function HomePage() {
  return (
    <div className="landing">
      <header className="land-nav">
        <Link to="/" className="brand">
          Kipato
        </Link>
        <nav>
          <a href="#how">How it works</a>
          <a href="#people">Who it is for</a>
          <Link className="nav-cta" to="/login">
            Sign in
          </Link>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-copy rise">
          <p className="eyebrow">Kipato · Swahili for income</p>
          <h1>Prove what you earn, without showing everything.</h1>
          <p className="lede">
            A freelancer can show a landlord “I earn at least KES X a month” without handing over an M-Pesa statement.
            The statement stays on the phone. A verifier sees pass or fail, and who signed the data.
          </p>
          <div className="hero-actions">
            <Link className="btn" to="/login">
              Open a demo dashboard
            </Link>
            <a className="btn ghost" href="#how">
              See the flow
            </a>
          </div>
        </div>
        <div className="hero-art float">
          <img src="/art/hero-worker.jpg" alt="A freelancer checking income privately on a phone" />
          <div className="proof-chip">
            <span>Threshold proof</span>
            <strong>Pass · KES 45,000</strong>
            <small>No amounts. No clients. No statement.</small>
          </div>
        </div>
      </section>

      <section className="band" id="how">
        <p className="eyebrow">How it works</p>
        <h2>Three steps. One receipt.</h2>
        <div className="steps">
          <article className="step rise">
            <img src="/art/login.jpg" alt="A phone keeping the statement private" />
            <h3>1. Stay on the device</h3>
            <p>The worker opens the statement on their own phone. The raw file is not uploaded.</p>
          </article>
          <article className="step rise delay-1">
            <img src="/art/hero-worker.jpg" alt="A worker reviewing a private income profile" />
            <h3>2. Prove a threshold</h3>
            <p>A simulated issuer signs monthly totals. The worker proves “at least KES X” without showing the amounts.</p>
          </article>
          <article className="step rise delay-2">
            <img src="/art/verifier.jpg" alt="A property manager reading a pass card" />
            <h3>3. Check on Stellar</h3>
            <p>The verifier, or their agent, checks the proof on chain and keeps the transaction as the receipt.</p>
          </article>
        </div>
      </section>

      <section className="band people" id="people">
        <p className="eyebrow">Who it is for</p>
        <h2>Two sides of the same awkward question.</h2>
        <div className="people-grid">
          <article className="person-card">
            <img src="/art/chebet.jpg" alt="" />
            <div>
              <h3>The worker</h3>
              <p>A freelancer, creative or gig worker in Nairobi who is paid through M-Pesa and needs to be believed.</p>
              <Link to="/login?role=worker">Enter as a worker</Link>
            </div>
          </article>
          <article className="person-card">
            <img src="/art/wanjiku.jpg" alt="" />
            <div>
              <h3>The verifier</h3>
              <p>A landlord, SACCO or lender who wants proof, not a pile of statements.</p>
              <Link to="/login?role=verifier">Enter as a verifier</Link>
            </div>
          </article>
          <article className="person-card">
            <img src="/art/agent.jpg" alt="" />
            <div>
              <h3>The agent</h3>
              <p>The verifier’s helper. It screens several applicants and pays a small fee per check.</p>
              <Link to="/login?role=agent">Enter as the agent</Link>
            </div>
          </article>
        </div>
      </section>

      <section className="band limits">
        <h2>Honest limits in this demo</h2>
        <ul>
          <li>The issuer is simulated. It signs the monthly totals it is given.</li>
          <li>Proving runs on the backend, which sees those totals and never the raw statement.</li>
          <li>This is not a credit score. Testnet only. Smartphone only.</li>
        </ul>
      </section>

      <footer className="land-foot">
        <span>Kipato</span>
        <Link to="/login">Sign in to a demo dashboard</Link>
      </footer>
    </div>
  );
}
