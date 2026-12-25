import { NavLink, Route, Routes } from "react-router-dom";
import { HomePage } from "./pages/HomePage";
import { WorkerPage } from "./pages/WorkerPage";
import { VerifierPage } from "./pages/VerifierPage";
import { AgentPage } from "./pages/AgentPage";

export function App() {
  return (
    <div className="shell">
      <header className="top">
        <NavLink to="/" className="brand">
          Kipato
        </NavLink>
        <nav>
          <NavLink to="/worker">Worker</NavLink>
          <NavLink to="/verifier">Verifier</NavLink>
          <NavLink to="/agent">Agent</NavLink>
        </nav>
      </header>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/worker" element={<WorkerPage />} />
        <Route path="/verifier" element={<VerifierPage />} />
        <Route path="/agent" element={<AgentPage />} />
      </Routes>
    </div>
  );
}
