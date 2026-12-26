import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { DEMO_USERS, dashboardPath, portraitFor, writeSession, type Role } from "../auth";

const ROLES: { id: Role; title: string; copy: string }[] = [
  { id: "worker", title: "Worker", copy: "Open a statement, see the profile, make a proof." },
  { id: "verifier", title: "Verifier", copy: "Set a rent rule and check a proof on Stellar." },
  { id: "agent", title: "Agent", copy: "Screen three sample applicants in one run." },
];

function roleFromQuery(value: string | null): Role {
  if (value === "verifier" || value === "agent" || value === "worker") return value;
  return "worker";
}

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const startRole = roleFromQuery(params.get("role"));
  const [role, setRole] = useState<Role>(startRole);
  const users = DEMO_USERS[role];
  const [name, setName] = useState(DEMO_USERS[startRole][0]!.name);

  useEffect(() => {
    // Landing links pass ?role= so the matching dashboard is already selected.
    setRole(startRole);
    setName(DEMO_USERS[startRole][0]!.name);
  }, [startRole]);

  const selected = useMemo(() => users.find((user) => user.name === name) ?? users[0]!, [users, name]);

  function chooseRole(next: Role) {
    setRole(next);
    setName(DEMO_USERS[next][0]!.name);
  }

  function enter() {
    // Demo login only. There is no password and no real account.
    writeSession({ role, name: selected.name, sample: selected.sample });
    navigate(dashboardPath(role));
  }

  return (
    <div className="login">
      <div className="login-art">
        <img src="/art/login.jpg" alt="A phone keeping a statement private" />
        <div className="login-art-copy">
          <p className="eyebrow">Demo login</p>
          <h1>Choose a seat at the table.</h1>
          <p>This sign-in is simulated for the hackathon demo. No password is stored.</p>
        </div>
      </div>
      <div className="login-panel rise">
        <Link to="/" className="brand">
          Kipato
        </Link>
        <div className="login-guide">
          <img src="/art/nia.jpg" alt="" />
          <p>I am Nia. Pick a seat and I will walk you through the dashboard.</p>
        </div>
        <h2>Sign in</h2>
        <p className="muted">Pick a role, then a demo person. Each role opens a different dashboard.</p>
        <div className="role-grid">
          {ROLES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={role === item.id ? "role active" : "role"}
              onClick={() => chooseRole(item.id)}
            >
              <strong>{item.title}</strong>
              <span>{item.copy}</span>
            </button>
          ))}
        </div>
        <p className="muted">Demo user</p>
        <div className="login-people">
          {users.map((user) => (
            <button
              key={user.name}
              type="button"
              className={selected.name === user.name ? "pick-card selected" : "pick-card"}
              onClick={() => setName(user.name)}
            >
              <img src={portraitFor(user.name)} alt="" />
              <strong>{user.name}</strong>
              <span>{user.blurb}</span>
            </button>
          ))}
        </div>
        <button type="button" className="btn" onClick={enter}>
          Enter the {role} dashboard
        </button>
        <p className="muted tiny">SIMULATED login. Testnet only.</p>
      </div>
    </div>
  );
}
