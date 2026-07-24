"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wordmark } from "@/components/brand/Wordmark";
import { cn } from "@/lib/utils/cn";
import { DocumentsIcon, WorkbenchIcon } from "./icons";

const navItems = [
  { href: "/documents", label: "Documents", icon: DocumentsIcon },
  { href: "/workbench/demo-query", label: "Workbench", icon: WorkbenchIcon },
] as const;

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col bg-bg-raised">
      <div className="flex h-16 items-center border-b border-border-subtle px-5">
        <Link href="/documents" className="focus-visible:outline-none">
          <Wordmark size="sm" />
        </Link>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary">
        {navItems.map((item) => {
          const isActive = pathname?.startsWith(item.href.split("/").slice(0, 2).join("/"));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-signal-500/10 text-signal-300 shadow-[inset_0_0_0_1px_rgba(23,201,186,0.3)]"
                  : "text-text-secondary hover:bg-white/[0.04] hover:text-text-primary"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-border-subtle px-5 py-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">
          rag-engine
        </p>
        <div className="mt-1.5 flex items-center gap-2">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-status-success opacity-70" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-status-success" />
          </span>
          <span className="font-mono text-xs text-text-secondary">mock mode</span>
        </div>
      </div>
    </div>
  );
}
