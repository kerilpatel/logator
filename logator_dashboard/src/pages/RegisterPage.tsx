import { Activity } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import { useAuth } from "@/auth/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/input";
import { ApiError } from "@/lib/api-client";

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<ApiError>();
  const [generalError, setGeneralError] = useState<string>();
  const [pending, setPending] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(undefined);
    setGeneralError(undefined);
    try {
      await register(
        String(data.get("username")),
        String(data.get("email")),
        String(data.get("password")),
      );
      navigate("/", { replace: true });
    } catch (err) {
      if (err instanceof ApiError) setError(err);
      else setGeneralError("Could not reach the server. Is it running?");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <Activity className="h-8 w-8 text-[var(--accent)]" aria-hidden />
          <h1 className="text-xl font-semibold">Create your account</h1>
        </div>

        <Card>
          <CardBody>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="username">Username</Label>
                <Input id="username" name="username" autoComplete="username" required autoFocus />
                <FieldError>{error?.fieldError("username")}</FieldError>
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" autoComplete="email" required />
                <FieldError>{error?.fieldError("email")}</FieldError>
              </div>
              <div>
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                />
                {/* The server runs Django's validators; surface every message. */}
                {error?.fields.password?.map((message) => (
                  <FieldError key={message}>{message}</FieldError>
                )) ?? null}
              </div>
              <FieldError>{generalError}</FieldError>
              <Button type="submit" className="w-full" disabled={pending}>
                {pending ? "Creating account…" : "Create account"}
              </Button>
            </form>
          </CardBody>
        </Card>

        <p className="mt-4 text-center text-sm text-[var(--ink-muted)]">
          Already registered?{" "}
          <Link to="/login" className="text-[var(--accent)] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
