import { Navigate, Outlet, useLocation } from "react-router-dom";

import { Spinner } from "@/components/ui/spinner";

import { useAuth } from "./useAuth";

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner label="Loading session" />
      </div>
    );
  }

  // `state` lets the login page send the user back where they were headed.
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;

  return <Outlet />;
}
