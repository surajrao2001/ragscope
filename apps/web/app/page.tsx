import Link from "next/link";
import { Wordmark } from "@/components/brand/Wordmark";
import { Button } from "@/components/ui/Button";
import { ChevronRightIcon } from "@/components/layout/icons";

const stages = [
  { id: "embed", label: "Embed", detail: "text-embedding-3-small" },
  { id: "retrieve", label: "Retrieve", detail: "pgvector · cosine · top-k=5" },
  { id: "assemble_context", label: "Assemble Context", detail: "chunks + citations" },
  { id: "generate", label: "Generate", detail: "gpt-4o-mini · streamed" },
] as const;

export default function LandingPage() {
  return (
    <div className="bg-atmosphere min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6 md:px-10">
        <Wordmark />
        <nav className="flex items-center gap-2">
          <Link href="/documents" className="hidden font-mono text-xs text-text-secondary hover:text-text-primary sm:block">
            Skip to app
          </Link>
          <Link href="/login">
            <Button variant="outline" size="sm">
              Sign in
            </Button>
          </Link>
        </nav>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col px-6 pb-24 pt-12 md:px-10 md:pt-20">
        <section className="flex flex-col items-start">
          <span className="inline-flex items-center gap-2 rounded-full border border-border-default bg-bg-raised/60 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-signal-300">
            <span className="h-1.5 w-1.5 rounded-full bg-signal-400" />
            Pipeline observatory for RAG systems
          </span>

          <h1 className="text-balance mt-6 max-w-3xl text-4xl font-semibold leading-[1.08] tracking-tight text-text-primary md:text-6xl">
            Watch your RAG pipeline think,{" "}
            <span className="text-signal-400">stage by stage.</span>
          </h1>

          <p className="mt-5 max-w-xl text-balance text-base leading-relaxed text-text-secondary md:text-lg">
            RAGScope turns chunking, vector retrieval, context assembly, and generation into a
            live, inspectable canvas — so a query is never just a spinner, it&apos;s a trace you can
            watch and replay.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/login">
              <Button size="lg" trailingIcon={<ChevronRightIcon className="h-4 w-4" />}>
                Enter the workbench
              </Button>
            </Link>
            <Link href="/documents">
              <Button size="lg" variant="secondary">
                Browse documents
              </Button>
            </Link>
          </div>
        </section>

        <section id="stages" className="mt-20 md:mt-28">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-text-muted">
            the pipeline, live
          </p>
          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-border-subtle bg-bg-panel/70 p-4 backdrop-blur md:flex-row md:items-stretch md:gap-0 md:p-2">
            {stages.map((stage, index) => (
              <div key={stage.id} className="flex flex-1 items-stretch">
                <div className="flex flex-1 flex-col justify-center gap-1 rounded-lg px-4 py-4 transition-colors hover:bg-white/[0.03]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-text-muted">0{index + 1}</span>
                    <span className="h-1 w-1 rounded-full bg-signal-500" />
                    <span className="text-sm font-semibold text-text-primary">{stage.label}</span>
                  </div>
                  <span className="font-mono text-xs text-text-secondary">{stage.detail}</span>
                </div>
                {index < stages.length - 1 ? (
                  <div className="hidden w-8 shrink-0 items-center justify-center md:flex">
                    <span className="h-px w-full bg-gradient-to-r from-border-strong to-transparent" />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl items-center justify-between border-t border-border-subtle px-6 py-6 font-mono text-[11px] text-text-muted md:px-10">
        <span>RAG Workbench · modular monolith + FastAPI engine</span>
        <span>apps/web</span>
      </footer>
    </div>
  );
}
