"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Panel } from "@/components/ui/Panel";
import { FormField } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/client";
import type { ApiError } from "@ragscope/shared-types";

type AuthMode = "sign-in" | "sign-up";

const CALLBACK_ERROR_MESSAGES: Record<string, string> = {
  missing_code: "That link is missing its confirmation code. Request a new one and try again.",
  auth_not_configured: "Supabase auth is not configured on this server yet.",
  unexpected_error: "Something went wrong completing sign-in. Please try again.",
};

function sanitizeNext(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/documents";
  }
  return next;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = sanitizeNext(searchParams.get("next"));
  const callbackError = searchParams.get("error");

  const supabaseConfigured = isSupabaseConfigured();

  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOAuthLoading, setIsOAuthLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    callbackError ? CALLBACK_ERROR_MESSAGES[callbackError] ?? decodeURIComponent(callbackError) : null
  );
  const [confirmationSent, setConfirmationSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setConfirmationSent(false);
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const body = await response.json();

      if (!response.ok) {
        const apiError = body as ApiError;
        setError(apiError.error?.message ?? "Something went wrong. Please try again.");
        return;
      }

      if (mode === "sign-up" && body.requiresEmailConfirmation) {
        setConfirmationSent(true);
        return;
      }

      router.push(next);
      router.refresh();
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGitHubSignIn() {
    setError(null);
    setIsOAuthLoading(true);
    try {
      const supabase = createClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "github",
        options: {
          redirectTo: `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(next)}`,
        },
      });
      if (oauthError) {
        setError(oauthError.message);
        setIsOAuthLoading(false);
      }
      // On success the browser is redirected to GitHub, so no further
      // local state update is needed (or reachable) here.
    } catch {
      setError("Couldn't start GitHub sign-in. Please try again.");
      setIsOAuthLoading(false);
    }
  }

  return (
    <Panel className="w-full max-w-sm" bodyClassName="p-6">
      <div className="mb-5">
        <h1 className="text-lg font-semibold text-text-primary">
          {mode === "sign-in" ? "Sign in" : "Create account"}
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Access your documents and query workbench.
        </p>
      </div>

      <Tabs
        value={mode}
        onValueChange={(value) => {
          setMode(value as AuthMode);
          setError(null);
          setConfirmationSent(false);
        }}
        defaultValue="sign-in"
        className="mb-5"
      >
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="sign-in">Sign in</TabsTrigger>
          <TabsTrigger value="sign-up">Create account</TabsTrigger>
        </TabsList>
      </Tabs>

      {!supabaseConfigured ? (
        <p
          role="status"
          className="mb-4 rounded-md border border-border-default bg-bg-inset px-3 py-2.5 text-xs text-text-secondary"
        >
          Supabase isn&apos;t configured yet. Set{" "}
          <code className="font-mono text-text-primary">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code className="font-mono text-text-primary">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{" "}
          <code className="font-mono text-text-primary">apps/web/.env.local</code> to enable sign-in.
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="mb-4 rounded-md border border-danger-500/40 bg-danger-500/10 px-3 py-2.5 text-xs text-status-error">
          {error}
        </p>
      ) : null}

      {confirmationSent ? (
        <p role="status" className="mb-4 rounded-md border border-signal-500/40 bg-signal-500/10 px-3 py-2.5 text-xs text-signal-300">
          Check your email to confirm your account before signing in.
        </p>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <FormField
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            disabled={!supabaseConfigured}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <FormField
            label="Password"
            type="password"
            name="password"
            autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
            placeholder="••••••••••"
            required
            minLength={mode === "sign-up" ? 8 : undefined}
            disabled={!supabaseConfigured}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />

          <Button
            type="submit"
            size="lg"
            className="mt-1 w-full justify-center"
            isLoading={isSubmitting}
            disabled={!supabaseConfigured}
          >
            {mode === "sign-in"
              ? isSubmitting
                ? "Signing in"
                : "Sign in"
              : isSubmitting
                ? "Creating account"
                : "Create account"}
          </Button>
        </form>
      )}

      <div className="mt-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-border-subtle" />
        <span className="font-mono text-[10px] uppercase tracking-wide text-text-muted">or</span>
        <span className="h-px flex-1 bg-border-subtle" />
      </div>

      <Button
        variant="secondary"
        size="lg"
        className="mt-5 w-full justify-center"
        type="button"
        isLoading={isOAuthLoading}
        disabled={!supabaseConfigured}
        onClick={handleGitHubSignIn}
      >
        Continue with GitHub
      </Button>
    </Panel>
  );
}
