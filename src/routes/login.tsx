import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/useAuth";
import { getSignupStatus } from "@/lib/signup-status.functions";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordRecovery } from "@/components/password-recovery";

type LoginSearch = { redirect?: string; recovery?: string };

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Sign in — Founder OS" }] }),
  validateSearch: (search): LoginSearch => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
    recovery: search.recovery === 1 || search.recovery === "1" ? "1" : undefined,
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { redirect, recovery } = Route.useSearch();
  const fromRecoveryLink = recovery === "1";
  const { signInWithEmail, session, isLoading, isRecovering, finishRecovery } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup" | "recover">("signin");
  const [signupAllowed, setSignupAllowed] = useState(false);
  const checkSignup = useServerFn(getSignupStatus);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    checkSignup()
      .then((status) => {
        if (active) setSignupAllowed(status.allowed === true);
      })
      .catch(() => {
        if (active) setSignupAllowed(false);
      });
    return () => {
      active = false;
    };
  }, [checkSignup]);

  if (mode === "recover" || fromRecoveryLink || isRecovering) {
    return (
      <PasswordRecovery
        key={isRecovering ? "set-password" : "request-link"}
        email={email}
        canSetPassword={isRecovering}
        loading={isLoading}
        fromRecoveryLink={fromRecoveryLink}
        onReturn={() => {
          finishRecovery();
          setMode("signin");
          setError(null);
          navigate({ to: "/login", search: { redirect }, replace: true });
        }}
      />
    );
  }

  // Continue to the requested page after normal sign-in.
  if (session) {
    navigate({ to: redirect ?? "/command-center" });
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === "signup" && password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "signup") {
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (signUpError) throw signUpError;
        // Auto-confirm is on for the bootstrap account — sign straight in.
        await signInWithEmail(email, password);
      } else {
        await signInWithEmail(email, password);
      }
      navigate({ to: redirect ?? "/command-center" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Founder Revenue OS
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "signup" ? "Create the owner account" : "Sign in to your workspace"}
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-border bg-card p-6"
        >
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          {mode === "signup" && (
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm password</Label>
              <Input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
          )}

          {error && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting
              ? mode === "signup"
                ? "Creating account…"
                : "Signing in…"
              : mode === "signup"
                ? "Create account"
                : "Sign in"}
          </Button>

          {mode === "signin" && (
            <Button
              type="button"
              variant="link"
              className="w-full"
              onClick={() => {
                setPassword("");
                setError(null);
                setMode("recover");
              }}
            >
              Forgot your password?
            </Button>
          )}

          {signupAllowed && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setConfirmPassword("");
                setMode(mode === "signup" ? "signin" : "signup");
              }}
              className="w-full text-center text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {mode === "signup"
                ? "Already have an account? Sign in"
                : "First time here? Create the owner account"}
            </button>
          )}
        </form>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          {signupAllowed
            ? "One-time setup: the first account created becomes the workspace owner. After that, access is invite-only."
            : "Access is invite-only. Ask your workspace owner to create your account."}
        </p>
      </div>
    </div>
  );
}
