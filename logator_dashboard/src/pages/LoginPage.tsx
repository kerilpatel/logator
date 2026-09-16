import { Activity, Info } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "@/auth/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/input";
import { ApiError } from "@/lib/api-client";
import { DEMO_MODE, DEMO_PASSWORD, DEMO_USERNAME } from "@/lib/demo";

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const from = (location.state as { from?: Location } | null)?.from?.pathname ?? "/";

  async function signIn(username: string, password: string) {
    setPending(true);
    setError(undefined);
    try {
      await login(username, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not reach the server. Is it running?",
      );
    } finally {
      setPending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void signIn(String(data.get("username")), String(data.get("password")));
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <Activity className="h-8 w-8 text-[var(--accent)]" aria-hidden />
          <h1 className="text-xl font-semibold">Sign in to Logator</h1>
          <p className="text-sm text-[var(--ink-muted)]">
            Aggregate and search logs from your services.
          </p>
        </div>

        <Card>
          <CardBody>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="username">Username</Label>
                <Input id="username" name="username" autoComplete="username" required autoFocus />
              </div>
              <div>
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </div>
              <FieldError>{error}</FieldError>
              <Button type="submit" className="w-full" disabled={pending}>
                {pending ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          </CardBody>
        </Card>

        {DEMO_MODE && (
          <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--level-info-bg)] p-4">
            <p className="flex items-start gap-2 text-sm text-[var(--ink)]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--level-info)]" aria-hidden />
              <span>
                This is the public demo — sign in with the shared account below.
              </span>
            </p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-[var(--ink-muted)]">Username</dt>
              <dd className="font-mono text-[var(--ink)]">{DEMO_USERNAME}</dd>
              <dt className="text-[var(--ink-muted)]">Password</dt>
              <dd className="font-mono text-[var(--ink)]">{DEMO_PASSWORD}</dd>
            </dl>
            <Button
              variant="secondary"
              className="mt-3 w-full"
              disabled={pending}
              onClick={() => void signIn(DEMO_USERNAME, DEMO_PASSWORD)}
            >
              Sign in as demo
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
