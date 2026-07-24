"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Panel } from "@/components/ui/Panel";
import { FormField } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";

export default function LoginPage() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [email, setEmail] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    // Auth is not wired yet (see feature/supabase-auth). This just proves
    // the UI flow end-to-end with a simulated round trip.
    window.setTimeout(() => {
      router.push("/documents");
    }, 600);
  }

  return (
    <Panel className="w-full max-w-sm" bodyClassName="p-6">
      <div className="mb-5">
        <h1 className="text-lg font-semibold text-text-primary">Sign in</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Access your documents and query workbench.
        </p>
      </div>

      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <FormField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="you@example.com"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <FormField
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder="••••••••••"
          required
        />

        <Button type="submit" size="lg" className="mt-1 w-full justify-center" isLoading={isSubmitting}>
          {isSubmitting ? "Signing in" : "Sign in"}
        </Button>
      </form>

      <div className="mt-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-border-subtle" />
        <span className="font-mono text-[10px] uppercase tracking-wide text-text-muted">or</span>
        <span className="h-px flex-1 bg-border-subtle" />
      </div>

      <Button variant="secondary" size="lg" className="mt-5 w-full justify-center" type="button" disabled>
        Continue with GitHub (soon)
      </Button>
    </Panel>
  );
}
