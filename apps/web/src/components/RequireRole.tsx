import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { dashboardPath, readSession, type Role } from "../auth";

export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const session = readSession();
  // Dashboards stay closed until a demo login chooses a role.
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== role) return <Navigate to={dashboardPath(session.role)} replace />;
  return children;
}
