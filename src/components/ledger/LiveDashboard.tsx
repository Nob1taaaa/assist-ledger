import { useCallback, useEffect, useState } from "react";
import { Panel } from "@/components/ledger/primitives";
import { supabase } from "@/lib/supabase";
import { LivePullRequestInspector, type LivePullRequestRow } from "@/components/ledger/LivePullRequestInspector";

const DEFAULT_REPOSITORY = "Nob1taaaa/LocalAIAgentWithRAG-Assistant";

interface Summary {
  prs: LivePullRequestRow[];
  modelCalls: number;
  continueCalls: number;
  tokens: number;
  cursorAgentEdits: number;
  cursorTabEdits: number;
  ciRuns: number;
  ciPassed: number;
}

const emptySummary: Summary = { prs: [], modelCalls: 0, continueCalls: 0, tokens: 0, cursorAgentEdits: 0, cursorTabEdits: 0, ciRuns: 0, ciPassed: 0 };

export function LiveDashboard() {
  const [repository, setRepository] = useState(() => typeof window === "undefined" ? DEFAULT_REPOSITORY : window.localStorage.getItem("assist-ledger.githubRepository") ?? DEFAULT_REPOSITORY);
  const [activeRepository, setActiveRepository] = useState(() => typeof window === "undefined" ? DEFAULT_REPOSITORY : window.localStorage.getItem("assist-ledger.githubRepository") ?? DEFAULT_REPOSITORY);
  const [summary, setSummary] = useState(emptySummary);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPr, setSelectedPr] = useState<LivePullRequestRow | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [prs, usage, cursor, ci] = await Promise.all([
        supabase.from("pull_requests").select("github_number,title,author,state,additions,deletions,created_at,merged_at,url,study_group").eq("repository", activeRepository).order("updated_at", { ascending: false }).limit(100),
        supabase.from("model_usage").select("client,prompt_tokens,completion_tokens").eq("repository", activeRepository),
        supabase.from("cursor_activity").select("source,edits_count").eq("repository", activeRepository),
        supabase.from("ci_runs").select("conclusion").eq("repository", activeRepository),
      ]);
      const failed = [prs.error, usage.error, cursor.error, ci.error].find(Boolean);
      if (failed) throw failed;
      setSummary({
        prs: (prs.data ?? []) as LivePullRequestRow[],
        modelCalls: usage.data?.length ?? 0,
        continueCalls: (usage.data ?? []).filter((row) => row.client === "continue").length,
        tokens: (usage.data ?? []).reduce((sum, row) => sum + row.prompt_tokens + row.completion_tokens, 0),
        cursorAgentEdits: (cursor.data ?? []).filter((row) => row.source === "cursor_agent").reduce((sum, row) => sum + row.edits_count, 0),
        cursorTabEdits: (cursor.data ?? []).filter((row) => row.source === "cursor_tab").reduce((sum, row) => sum + row.edits_count, 0),
        ciRuns: ci.data?.length ?? 0,
        ciPassed: (ci.data ?? []).filter((row) => row.conclusion === "success").length,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load live Supabase data.");
    } finally {
      setLoading(false);
    }
  }, [activeRepository]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setSelectedPr(null); }, [activeRepository]);

  const cards = [
    ["GitHub pull requests", summary.prs.length.toLocaleString()],
    ["Model calls · RAG / Continue", `${(summary.modelCalls - summary.continueCalls).toLocaleString()} / ${summary.continueCalls.toLocaleString()}`],
    ["Recorded tokens", summary.tokens.toLocaleString()],
    ["Cursor Agent / Tab edits", `${summary.cursorAgentEdits} / ${summary.cursorTabEdits}`],
    ["GitHub Actions runs", summary.ciRuns.toLocaleString()],
    ["CI pass rate", summary.ciRuns ? `${Math.round(summary.ciPassed / summary.ciRuns * 100)}%` : "—"],
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="font-mono text-[11px] uppercase tracking-wider text-primary">Live source · Supabase</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">Telemetry Cockpit</h1><p className="text-sm text-muted-foreground">Real GitHub PRs, local model metadata, Cursor edit events, and CI outcomes. Missing data stays empty.</p></div>
        <button onClick={() => { window.localStorage.setItem("assist-ledger.githubRepository", repository); setActiveRepository(repository); }} disabled={loading} className="rounded-md border border-border px-3 py-2 text-xs text-foreground disabled:opacity-50">{loading ? "Loading…" : "Load repository"}</button>
      </div>
      <label className="block max-w-lg text-xs text-muted-foreground">Repository
        <input value={repository} onChange={(event) => setRepository(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); window.localStorage.setItem("assist-ledger.githubRepository", repository); setActiveRepository(repository); } }} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm text-foreground" />
      </label>
      {error ? <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">{error}</p> : null}
      <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(([label, value]) => <div key={label} className="bg-card p-4"><div className="text-xs text-muted-foreground">{label}</div><div className="mt-2 font-mono text-xl tabular">{value}</div></div>)}
      </div>
      <Panel title="Imported pull requests" meta={<span className="font-mono text-[11px] text-muted-foreground">{summary.prs.length} records · {activeRepository}</span>}>
        {summary.prs.length ? <div className="max-h-[560px] overflow-auto"><table className="w-full min-w-[820px] text-sm"><thead className="sticky top-0 bg-card font-mono text-[10px] uppercase text-muted-foreground"><tr className="border-b border-border text-left">{["PR", "Author", "Study group", "Changed lines", "State", "Created", "Activity"].map((title) => <th key={title} className="px-4 py-2 font-normal">{title}</th>)}</tr></thead><tbody>{summary.prs.map((pr) => <tr key={pr.github_number} className="border-b border-border/60"><td className="max-w-[280px] truncate px-4 py-2"><button type="button" onClick={() => setSelectedPr(pr)} className="text-left text-foreground hover:text-primary">#{pr.github_number} · {pr.title}</button></td><td className="px-4 py-2 text-muted-foreground">{pr.author}</td><td className="px-4 py-2 font-mono text-xs">{pr.study_group ?? "unlabelled"}</td><td className="px-4 py-2 font-mono text-xs">+{pr.additions} / −{pr.deletions}</td><td className="px-4 py-2 text-xs">{pr.merged_at ? "merged" : pr.state}</td><td className="px-4 py-2 font-mono text-xs text-muted-foreground">{new Date(pr.created_at).toLocaleDateString()}</td><td className="px-4 py-2"><button type="button" onClick={() => setSelectedPr(pr)} className="text-xs text-primary hover:underline">View</button></td></tr>)}</tbody></table></div> : <p className="p-6 text-sm text-muted-foreground">{loading ? "Loading repository data…" : "No pull requests imported for this repository. Use Developer Hub → Import GitHub repository."}</p>}
      </Panel>
      <p className="text-xs leading-relaxed text-muted-foreground">Cursor edit counts identify Agent and Tab events, not authorship of individual lines. The study group comes from explicit PR labels; GitHub commit authorship is not used as an AI detector.</p>
      <LivePullRequestInspector repository={activeRepository} pr={selectedPr} onClose={() => setSelectedPr(null)} onMerged={() => { void load(); }} />
    </div>
  );
}
