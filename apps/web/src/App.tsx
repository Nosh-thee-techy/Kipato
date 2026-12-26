import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { RequireRole } from "./components/RequireRole";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { WorkerPage } from "./pages/WorkerPage";
import { VerifierPage } from "./pages/VerifierPage";
import { AgentPage } from "./pages/AgentPage";
import { PassportPage } from "./pages/PassportPage";

export function App() {
  const location = useLocation();

  useEffect(() => {
    // Each route starts at the top so a long landing page does not hide the next screen.
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="shell" key={location.pathname}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/p/:nonce" element={<PassportPage />} />
        <Route
          path="/app/worker"
          element={
            <RequireRole role="worker">
              <WorkerPage />
            </RequireRole>
          }
        />
        <Route
          path="/app/verifier"
          element={
            <RequireRole role="verifier">
              <VerifierPage />
            </RequireRole>
          }
        />
        <Route
          path="/app/agent"
          element={
            <RequireRole role="agent">
              <AgentPage />
            </RequireRole>
          }
        />
        <Route path="/worker" element={<Navigate to="/login" replace />} />
        <Route path="/verifier" element={<Navigate to="/login" replace />} />
        <Route path="/agent" element={<Navigate to="/login" replace />} />
      </Routes>
    </div>
  );
}
