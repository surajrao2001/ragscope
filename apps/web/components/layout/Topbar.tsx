"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { useTheme } from "@/components/ui/ThemeProvider";
import { CloseIcon, MenuIcon, MoonIcon, SunIcon } from "./icons";

export function Topbar({
  breadcrumb,
  mobileNavOpen,
  onToggleMobileNav,
}: {
  breadcrumb: ReactNode;
  mobileNavOpen: boolean;
  onToggleMobileNav: () => void;
}) {
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-border-subtle bg-bg-base/80 px-4 backdrop-blur md:px-6">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label={mobileNavOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={mobileNavOpen}
          onClick={onToggleMobileNav}
        >
          {mobileNavOpen ? <CloseIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
        </Button>
        <div className="min-w-0">{breadcrumb}</div>
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Toggle color theme"
          onClick={toggleTheme}
          title={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`}
        >
          {resolvedTheme === "dark" ? <SunIcon className="h-4 w-4" /> : <MoonIcon className="h-4 w-4" />}
        </Button>
        <div className="ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-bg-raised font-mono text-xs text-text-secondary ring-1 ring-border-default">
          DV
        </div>
      </div>
    </header>
  );
}
