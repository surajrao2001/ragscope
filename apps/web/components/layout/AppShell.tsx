"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils/cn";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

function useBreadcrumb() {
  const pathname = usePathname();
  const segments = (pathname ?? "").split("/").filter(Boolean);
  const label = segments[0]
    ? segments[0].charAt(0).toUpperCase() + segments[0].slice(1)
    : "Dashboard";

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 truncate font-mono text-xs text-text-muted">
      <span>ragscope</span>
      <span aria-hidden>/</span>
      <span className="truncate text-text-secondary">{label}</span>
      {segments[1] ? (
        <>
          <span aria-hidden>/</span>
          <span className="truncate text-text-primary">{segments[1]}</span>
        </>
      ) : null}
    </nav>
  );
}

export function AppShell({
  children,
  userEmail = null,
}: {
  children: ReactNode;
  userEmail?: string | null;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const breadcrumb = useBreadcrumb();

  return (
    <div className="flex h-dvh overflow-hidden bg-bg-base">
      <aside className="hidden w-64 shrink-0 border-r border-border-subtle md:block">
        <Sidebar />
      </aside>

      {mobileNavOpen ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            aria-hidden
            className="absolute inset-0 bg-bg-inset/70 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 h-full w-72 max-w-[80vw] border-r border-border-subtle shadow-2xl animate-fade-up">
            <Sidebar onNavigate={() => setMobileNavOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className={cn("flex min-w-0 flex-1 flex-col")}>
        <Topbar
          breadcrumb={breadcrumb}
          mobileNavOpen={mobileNavOpen}
          onToggleMobileNav={() => setMobileNavOpen((open) => !open)}
          userEmail={userEmail}
        />
        <main className="min-h-0 flex-1 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
