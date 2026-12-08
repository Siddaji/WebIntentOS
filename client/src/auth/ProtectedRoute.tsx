import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";
import type { UserRole } from "../types/auth";

export function ProtectedRoute({
  allowedRoles,
}: {
  allowedRoles?: UserRole[];
}) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="auth-resolving" role="status" aria-live="polite">
        <span className="brand-mark brand-mark--large" aria-hidden="true">
          W
        </span>
        <span>Opening WebIntentOS</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <section className="access-denied content-panel" role="alert">
        <span className="eyebrow">Access restricted</span>
        <h1>This workspace is not available for your role</h1>
        <p>Contact an administrator if you need access.</p>
        <Link className="secondary-button" to="/overview">Return to overview</Link>
      </section>
    );
  }

  return <Outlet />;
}
