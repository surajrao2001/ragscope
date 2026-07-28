"use client";

import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import { cn } from "@/lib/utils/cn";

const components: Components = {
  h1: ({ children }) => (
    <h1 className="mb-2 mt-3 text-base font-semibold tracking-tight text-text-primary first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-1.5 mt-3 text-sm font-semibold tracking-tight text-text-primary first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-1.5 mt-2.5 text-sm font-medium text-text-primary first:mt-0">{children}</h3>
  ),
  p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-text-primary">{children}</strong>,
  em: ({ children }) => <em className="italic text-text-secondary">{children}</em>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-signal-400 underline decoration-signal-400/40 underline-offset-2 hover:text-signal-300"
    >
      {children}
    </a>
  ),
  code: ({ className, children }) => {
    const isBlock = Boolean(className?.includes("language-"));
    if (isBlock) {
      return <code className={cn("font-mono text-[0.85em]", className)}>{children}</code>;
    }
    return (
      <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[0.85em] text-signal-300">
        {children}
      </code>
    );
  },
  pre: ({ children }) => (
    <pre className="mb-2 overflow-x-auto rounded-md border border-border-subtle bg-bg-inset p-3 font-mono text-[0.85em] leading-relaxed text-text-secondary last:mb-0">
      {children}
    </pre>
  ),
  blockquote: ({ children }) => (
    <blockquote className="mb-2 border-l-2 border-signal-500/40 pl-3 text-text-secondary last:mb-0">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-3 border-border-subtle" />,
};

interface MarkdownContentProps {
  children: string;
  className?: string;
  /** Smaller type for the inspector prompt panel. */
  compact?: boolean;
}

/** Renders model/prompt markdown with workbench-aligned typography. */
export function MarkdownContent({ children, className, compact = false }: MarkdownContentProps) {
  return (
    <div
      className={cn(
        "markdown-body text-text-secondary",
        compact ? "text-xs" : "text-sm",
        className
      )}
    >
      <ReactMarkdown components={components}>{children}</ReactMarkdown>
    </div>
  );
}
