import { useEffect, useState } from "react";
import { Panel } from "@/components/ledger/primitives";
import { supabase } from "@/lib/supabase";

type Group = "ai-assisted" | "human-only";
interface PullRequest { github_number: number; study_group: Group | null; created_at: string; merged_at: string | null }
interface CiRun { pull_request_number: number; conclusion: string; completed_at: string }
interface Usage { pull_request_number: number | null; prompt_tokens: number; completion_tokens: number }

export function LiveStudyComparison() {
  const [rows, setRows] = useState<PullRequest[]>([]);
  const [ci, setCi] = useState<CiRun[]>([]);
  const [usage, setUsage] = useState<Usage[]>([]);
  const [loading, setLoading] = useState(true);
  const [repository, setRepository] = useState("");

  useEffect(() => {
    let active = true;
    const repo = window.localStorage.getItem("assist-ledger.githubRepository") ?? "";
    setRepository(repo);
    if (!repo || !supabase) {
      setRows([]); setCi([]); setUsage([]); setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    void Promise.all([
      supabase.from("pull_requests").select("github_number,study_group,created_at,merged_at").eq("repository", repo),
      supabase.from("ci_runs").select("pull_request_number,conclusion,completed_at").eq("repository", repo),
      supabase.from("model_usage").select("pull_request_number,prompt_tokens,completion_tokens").eq("repository", repo),
    ]).then(([prs, ciRuns, tokens]) => {
      if (!active) return;
      setRows((prs.data ?? []) as PullRequest[]);
      setCi((ciRuns.data ?? []) as CiRun[]);
      setUsage((tokens.data ?? []) as Usage[]);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const groups = (["ai-assisted", "human-only"] as Group[]).map((group) => {
    const prs = rows.filter((pr) => pr.study_group === group);
    const merged = prs.filter((pr) => pr.merged_at);
    const cycleTimes = merged.map((pr) => (new Date(pr.merged_at!).getTime() - new Date(pr.created_at).getTime()) / 3_600_000).filter((v) => v >= 0).sort((a, b) => a - b);
    const numbers = new Set(prs.map((pr) => pr.github_number));
    const runGroups = new Map<number, CiRun[]>();
    for (const run of ci.filter((row) => numbers.has(row.pull_request_number))) runGroups.set(run.pull_request_number, [...(runGroups.get(run.pull_request_number) ?? []), run]);
    const firstRuns = [...runGroups.values()].flatMap((runs) => {
      const firstRun = runs.sort((a, b) => a.completed_at.localeCompare(b.completed_at))[0];
      return firstRun ? [firstRun] : [];
    });
    const usageRows = usage.filter((row) => row.pull_request_number !== null && numbers.has(row.pull_request_number));
    const medianHours = cycleTimes.length
      ? cycleTimes[Math.floor((cycleTimes.length - 1) / 2)] ?? null
      : null;
    return {
      group, total: prs.length, merged: merged.length,
      medianHours,
      ciN: firstRuns.length, ciPass: firstRuns.filter((run) => run.conclusion === "success").length,
      tokens: usageRows.reduce((sum, row) => sum + row.prompt_tokens + row.completion_tokens, 0),
    };
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div><p className="font-mono text-[11px] uppercase tracking-wider text-primary">Live study data · {repository || "no repository"}</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">AI-assisted vs human-only</h1><p className="text-sm text-muted-foreground">Only PRs with explicit study labels are included. Live mode never substitutes simulated outcomes.</p></div>
      {loading ? <p className="text-sm text-muted-foreground">Loading measured records…</p> : null}
      <Panel title="Observed comparison" meta={<span className="font-mono text-[11px] text-muted-foreground">Unlabelled PRs excluded</span>}>
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm"><thead className="font-mono text-[10px] uppercase text-muted-foreground"><tr className="border-b border-border text-left">{["Declared group", "PRs", "Merged", "Median merge time", "First CI pass", "PR-linked tokens"].map((title) => <th key={title} className="px-4 py-3 font-normal">{title}</th>)}</tr></thead><tbody className="font-mono text-xs tabular">{groups.map((row) => <tr key={row.group} className="border-b border-border/60"><td className="px-4 py-3 font-sans text-foreground">{row.group}</td><td className="px-4 py-3">{row.total}</td><td className="px-4 py-3">{row.merged}</td><td className="px-4 py-3">{row.medianHours === null ? "—" : `${row.medianHours.toFixed(1)}h`}</td><td className="px-4 py-3">{row.ciN ? `${Math.round(row.ciPass / row.ciN * 100)}% (n=${row.ciN})` : "—"}</td><td className="px-4 py-3">{row.tokens.toLocaleString()}</td></tr>)}</tbody></table></div>
        {!loading && !rows.some((row) => row.study_group) ? <p className="border-t border-border px-4 py-4 text-xs text-muted-foreground">No labelled study PRs yet. Add `assist-ledger:ai-assisted` or `assist-ledger:human-only` to PRs and re-import the repository.</p> : null}
      </Panel>
      <p className="text-xs leading-relaxed text-muted-foreground">This is an observational comparison, not proof that the tool caused an outcome. Cursor hooks report Agent/Tab activity only; human and AI authorship is declared per PR rather than inferred line by line.</p>
    </div>
  );
}
