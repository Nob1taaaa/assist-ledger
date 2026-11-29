import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Panel } from "@/components/ledger/primitives";
import { useSim } from "@/lib/sim/store";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/developers")({
  head: () => ({
    meta: [
      { title: "Developer Hub — Assist Ledger" },
      { name: "description", content: "Webhook setup, GitHub payload schemas and curl snippets for ingesting PR telemetry." },
      { property: "og:title", content: "Developer Hub — Assist Ledger" },
      { property: "og:description", content: "Connect GitHub webhooks and send AI attribution telemetry to Assist Ledger." },
    ],
  }),
  component: DevHub,
});

function DevHub() {
  const { setDataMode } = useSim();
  const [repository, setRepository] = useState("Nob1taaaa/LocalAIAgentWithRAG-Assistant");
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  async function importRepository(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setImporting(true);
    setImportError(null);
    setImportMessage(null);
    try {
      const { data, error } = await supabase.functions.invoke("import-github-repository", { body: { repository } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      window.localStorage.setItem("assist-ledger.githubRepository", data.repository);
      setRepository(data.repository);
      setDataMode("live");
      setImportMessage(`Imported ${data.pullRequests.length} pull requests from ${data.repository}.`);
    } catch (cause) {
      setImportError(cause instanceof Error ? cause.message : "Repository import failed.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-wider text-primary">Ingestion specs</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Developer Hub</h1>
        <p className="text-sm text-muted-foreground">Connect a repository and use the Live / Demo switch to keep measured data separate from simulation.</p>
      </div>

      <Panel title="Import a real GitHub repository">
        <form onSubmit={(event) => void importRepository(event)} className="flex flex-col gap-3 p-4 sm:flex-row">
          <input aria-label="GitHub repository" required value={repository} onChange={(event) => setRepository(event.target.value)} placeholder="owner/repository" className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 font-mono text-sm" />
          <button disabled={importing || !supabase} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">{importing ? "Importing…" : "Import PRs"}</button>
        </form>
        {importMessage ? <p role="status" className="px-4 pb-4 text-xs text-success">{importMessage} Live mode is now selected.</p> : null}
        {importError ? <p role="alert" className="px-4 pb-4 text-xs text-destructive">{importError}</p> : null}
        <p className="px-4 pb-4 text-xs text-muted-foreground">Private repository access stays on the server. PR study groups are read from explicit `assist-ledger:ai-assisted` or `assist-ledger:human-only` labels.</p>
      </Panel>

      <Panel title="What gets recorded">
        <div className="grid gap-px bg-border sm:grid-cols-2">
          {[
            ["GitHub", "Pull request title, author, dates, state, and line counts are imported through a signed-in Supabase function. Private GitHub credentials stay server-side."],
            ["Cursor", "Project hooks count Cursor Agent and Tab edits, model/session IDs, and edit size. File paths and source text are not sent."],
            ["Local Ollama", "The Python RAG CLI reports model, prompt/completion token counts, and latency. It does not send prompts, answers, or indexed documents."],
            ["GitHub Actions", "CI runs compile Python and build the dashboard. A completed PR workflow can send result and duration to Supabase when the repository secret is configured."],
            ["Study labels", "Use `assist-ledger:ai-assisted` or `assist-ledger:human-only`. Unlabelled PRs are excluded; labels are declarations, not line-level authorship proof."],
            ["Current limitation", "Continue chat token usage is not yet captured. Cursor hook counts are measured edit events, not an AI detector for every line."],
          ].map(([title, description]) => <article key={title} className="bg-card p-4"><h2 className="text-sm font-medium">{title}</h2><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p></article>)}
        </div>
      </Panel>
    </div>
  );
}
