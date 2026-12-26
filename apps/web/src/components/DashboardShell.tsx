import { useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { clearSession, markTourSeen, portraitFor, readSession, resetTour, tourSeen } from "../auth";
import { Guide } from "./Guide";
import { Onboarding } from "./Onboarding";

export type DashStep = {
  id: string;
  label: string;
  done: boolean;
};

export function DashboardShell({
  title,
  eyebrow,
  guide,
  steps,
  children,
}: {
  title: string;
  eyebrow: string;
  guide: string;
  steps: DashStep[];
  children: ReactNode;
}) {
  const session = readSession();
  const navigate = useNavigate();
  const role = session?.role ?? "worker";
  const [showTour, setShowTour] = useState(() => !tourSeen(role));

  function logout() {
    clearSession();
    navigate("/");
  }

  function finishTour() {
    // Remember the tour for this browser tab so a refresh does not trap the user.
    markTourSeen(role);
    setShowTour(false);
  }

  function replayTour() {
    resetTour(role);
    setShowTour(true);
  }

  return (
    <div className={`dash dash-${role}`}>
      {showTour && session ? <Onboarding role={role} name={session.name} onDone={finishTour} /> : null}
      <aside className="dash-side">
        <NavLink to="/" className="brand">
          Kipato
        </NavLink>
        <div className="who">
          <img src={portraitFor(session?.name ?? "")} alt="" />
          <div>
            <p className="dash-role">{session?.role}</p>
            <strong>{session?.name}</strong>
          </div>
        </div>
        <ol className="dash-steps">
          {steps.map((step, index) => (
            <li key={step.id} className={step.done ? "done" : undefined}>
              <span>{index + 1}</span>
              {step.label}
            </li>
          ))}
        </ol>
        <nav className="dash-nav">
          <NavLink to={session ? `/app/${session.role}` : "/login"}>Dashboard</NavLink>
          <NavLink to="/">Landing</NavLink>
          <button type="button" className="text-btn" onClick={replayTour}>
            Replay Nia’s tour
          </button>
        </nav>
        <Guide message={guide} />
        <button type="button" className="btn ghost" onClick={logout}>
          Sign out
        </button>
      </aside>
      <main className="dash-main rise">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {children}
      </main>
    </div>
  );
}
