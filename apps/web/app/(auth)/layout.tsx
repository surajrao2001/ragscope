import Link from "next/link";
import { Wordmark } from "@/components/brand/Wordmark";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-atmosphere flex min-h-dvh flex-col items-center justify-center px-6 py-12">
      <Link href="/" className="mb-10">
        <Wordmark size="md" showTagline />
      </Link>
      {children}
      <p className="mt-8 max-w-sm text-center font-mono text-[11px] leading-relaxed text-text-muted">
        Auth is UI-only on this branch — Supabase Auth wiring lands on
        feature/supabase-auth.
      </p>
    </div>
  );
}
