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
            Wanjiru sells shoes on TikTok and Instagram and is paid by M-Pesa. She can show a landlord “I earn at least
            KES X a month” without handing over the statement. The statement stays on the phone.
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
        <h2>Four steps. One passport.</h2>
        <div className="steps four">
          <article className="step rise">
            <img src="/art/login.jpg" alt="A phone keeping the statement private" />
            <h3>1. Verify orders</h3>
            <p>Wanjiru pastes the buyer chat and the M-Pesa SMS. A text-only match is never shown as confirmed.</p>
          </article>
          <article className="step rise delay-1">
            <img src="/art/hero-worker.jpg" alt="A worker reviewing a private income profile" />
            <h3>2. Understand money</h3>
            <p>Loans, own transfers and refunds stay out of provable income. The statement never leaves the device.</p>
          </article>
          <article className="step rise delay-2">
            <img src="/art/verifier.jpg" alt="A property manager reading a pass card" />
            <h3>3. Prove</h3>
            <p>A simulated issuer signs monthly sales totals. The worker proves “at least KES X” without showing amounts.</p>
          </article>
          <article className="step rise">
            <img src="/art/wanjiku.jpg" alt="A landlord opening a public passport link" />
            <h3>4. Share</h3>
            <p>The landlord opens a link, sees a tick, and needs no wallet and no payment.</p>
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
