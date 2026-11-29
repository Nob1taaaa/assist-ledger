import { useCallback, useEffect, useState } from "react";
import { ExternalLink, GitMerge, RefreshCw } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/lib/supabase";

export interface LivePullRequestRow {
  github_number: number;
  title: string;
  author: string;
  state: "open" | "closed";
  additions: number;
  deletions: number;
  created_at: string;
  merged_at: string | null;
  url: string;
  study_group: "ai-assisted" | "human-only" | null;
}

interface PullRequestDetails {
  number: number;
  title: string;
  body: string | null;
  state: "open" | "closed";
  draft: boolean;
  merged: boolean;
  createdAt: string;
  updatedAt: string;
  mergedAt: string | null;
  mergedBy: string | null;
  mergeCommitSha: string | null;
  additions: number;
  deletions: number;
  changedFiles: number;
  url: string;
  author: string;
  head: { ref: string; sha: string };
  base: { ref: string };
}

interface Commit { sha: string; message: string; author: string; date: string | null; url: string }
interface Review { id: number; state: string; submittedAt: string; reviewer: string; url: string }
interface WorkflowRun {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  created_at: string;
  updated_at: string;
  event: string;
  html_url: string;
  head_sha: string;
}
interface DetailsResponse { pullRequest: PullRequestDetails; commits: Commit[]; reviews: Review[]; workflowRuns: WorkflowRun[]; workflowWarning: string | null; mergeEnabled: boolean; mergeDisabledReason: string | null }

export function LivePullRequestInspector({
  repository,
  pr,
  onClose,
  onMerged,
}: {
  repository: string;
  pr: LivePullRequestRow | null;
  onClose: () => void;
  onMerged: () => void;
}) {
  const [details, setDetails] = useState<DetailsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [merging, setMerging] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [mergeMethod, setMergeMethod] = useState<"squash" | "merge" | "rebase">("squash");
  const [error, setError] = useState<string | null>(null);

  const loadDetails = useCallback(async (isRefresh = false) => {
    if (!supabase || !pr) return;
    setError(null);
    if (isRefresh) setRefreshing(true); else setLoading(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("github-pull-request", {
        body: { action: "details", repository, number: pr.github_number },
      });
      if (invokeError) throw invokeError;
      if (data?.error) throw new Error(String(data.error));
      setDetails(data as DetailsResponse);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load GitHub activity.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pr, repository]);

  useEffect(() => {
    setDetails(null);
    setError(null);
    if (pr) void loadDetails();
  }, [loadDetails, pr]);

  async function mergePullRequest() {
    if (!supabase || !details?.pullRequest) return;
    setMerging(true);
    setError(null);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("github-pull-request", {
        body: {
          action: "merge",
          repository,
          number: details.pullRequest.number,
          expectedHeadSha: details.pullRequest.head.sha,
          mergeMethod,
        },
      });
      if (invokeError) throw invokeError;
      if (data?.error) throw new Error(String(data.error));
      setDetails(data as DetailsResponse);
      onMerged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "GitHub could not merge this pull request.");
    } finally {
      setMerging(false);
    }
  }

  const current = details?.pullRequest;
  const merged = current?.merged ?? Boolean(pr?.merged_at);
  const workflowRuns = details?.workflowRuns ?? [];

  return (
    <>
      <Sheet open={Boolean(pr)} onOpenChange={(open) => !open && onClose()}>
        <SheetContent className="w-full overflow-y-auto border-border bg-popover sm:max-w-2xl">
          {pr ? (
            <>
              <SheetHeader className="text-left pr-8">
                <div className="font-mono text-[11px] text-muted-foreground">{repository}#{pr.github_number}</div>
                <SheetTitle className="text-lg">{current?.title ?? pr.title}</SheetTitle>
                <SheetDescription>
                  {current ? `${current.base.ref} ← ${current.head.ref} · opened by ${current.author}` : `Opened by ${pr.author}`}
                </SheetDescription>
              </SheetHeader>

              <div className="space-y-5 px-4 pb-8">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-md border px-2 py-1 text-xs ${merged ? "border-success/30 bg-success/10 text-success" : current?.state === "closed" ? "border-border text-muted-foreground" : "border-primary/30 bg-primary/10 text-primary"}`}>
                    {merged ? "Merged" : current?.state === "closed" ? "Closed" : current ? "Open" : pr.state}
                  </span>
                  {current?.draft ? <span className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground">Draft</span> : null}
                  {current ? <span className="font-mono text-xs text-muted-foreground">+{current.additions} / -{current.deletions} lines · {current.changedFiles} files</span> : null}
                  <a href={current?.url ?? pr.url} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline">Open on GitHub <ExternalLink className="size-3" /></a>
                </div>

                {error ? <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">{error}</p> : null}
                {loading ? <p className="text-sm text-muted-foreground">Loading pull request details from GitHub…</p> : null}

                {current ? (
                  <>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <Metric label="Created" value={dateTime(current.createdAt)} />
                      <Metric label="Last updated" value={dateTime(current.updatedAt)} />
                      <Metric label="Merge method" value={merged ? "Completed on GitHub" : "Choose on merge"} />
                      <Metric label="Merge actor" value={current.mergedBy ?? (merged ? "Unavailable" : "—")} />
                    </div>

                    {merged ? (
                      <section className="rounded-lg border border-success/30 bg-success/5 p-4">
                        <h3 className="text-sm font-medium text-success">Merge completed on GitHub</h3>
                        <p className="mt-1 text-xs text-muted-foreground">{current.mergedAt ? dateTime(current.mergedAt) : "Merge time unavailable"}{current.mergedBy ? ` by ${current.mergedBy}` : ""}</p>
                        {current.mergeCommitSha ? <a className="mt-2 inline-block font-mono text-xs text-primary hover:underline" href={`https://github.com/${repository}/commit/${current.mergeCommitSha}`} target="_blank" rel="noreferrer">Merge commit {current.mergeCommitSha.slice(0, 12)}</a> : null}
                      </section>
                    ) : current.state === "open" ? (
                      <section className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-border bg-card p-4">
                        <div className="space-y-1">
                          <h3 className="text-sm font-medium">Merge this pull request</h3>
                          <p className="max-w-md text-xs leading-relaxed text-muted-foreground">This changes the repository on GitHub. GitHub will enforce its branch protection and required checks.</p>
                          <label className="block pt-2 text-[11px] text-muted-foreground">Merge method
                            <select value={mergeMethod} onChange={(event) => setMergeMethod(event.target.value as typeof mergeMethod)} className="ml-2 rounded border border-input bg-background px-2 py-1 text-xs text-foreground">
                              <option value="squash">Squash</option><option value="merge">Merge commit</option><option value="rebase">Rebase</option>
                            </select>
                          </label>
                          {!details.mergeEnabled ? <p className="pt-1 text-[11px] text-warning">{details.mergeDisabledReason ?? "In-app merging is not configured."}</p> : null}
                        </div>
                        <button type="button" onClick={() => setConfirmOpen(true)} disabled={merging || current.draft || !details.mergeEnabled} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground disabled:opacity-50">
                          <GitMerge className="size-3.5" /> Merge on GitHub
                        </button>
                      </section>
                    ) : null}

                    <section className="rounded-lg border border-border bg-card p-4">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-medium">GitHub activity</h3>
                        <button type="button" onClick={() => void loadDetails(true)} disabled={refreshing || loading} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50">
                          <RefreshCw className={`size-3 ${refreshing ? "animate-spin" : ""}`} /> Refresh activity
                        </button>
                      </div>
                      {workflowRuns.length ? (
                        <ol className="mt-3 space-y-3 border-l border-border pl-4">
                          {workflowRuns.map((run) => <li key={run.id} className="relative text-xs before:absolute before:-left-[21px] before:top-1 before:size-2 before:rounded-full before:bg-primary">
                            <a href={run.html_url} target="_blank" rel="noreferrer" className="font-medium text-foreground hover:text-primary">{run.name}</a>
                            <span className="ml-2 text-muted-foreground">{run.conclusion ?? run.status}</span>
                            <div className="mt-0.5 text-[11px] text-muted-foreground">{run.event} · {dateTime(run.updated_at)}</div>
                          </li>)}
                        </ol>
                      ) : <p className="mt-3 text-xs text-muted-foreground">No GitHub Actions runs were found for this pull request's head or merge commit yet. Refresh after workflows start.</p>}
                      {details.workflowWarning ? <p className="mt-2 text-xs text-warning">{details.workflowWarning}</p> : null}
                    </section>

                    <section className="rounded-lg border border-border bg-card p-4">
                      <h3 className="text-sm font-medium">Reviews <span className="font-mono text-xs text-muted-foreground">({details.reviews.length})</span></h3>
                      {details.reviews.length ? <ul className="mt-3 space-y-2">{details.reviews.map((review) => <li key={review.id} className="flex items-center justify-between gap-3 text-xs">
                        <span><strong className="font-medium">{review.reviewer}</strong><span className="ml-2 text-muted-foreground">{review.state.toLowerCase()}</span></span>
                        <time className="text-muted-foreground">{dateTime(review.submittedAt)}</time>
                      </li>)}</ul> : <p className="mt-2 text-xs text-muted-foreground">No submitted reviews found.</p>}
                    </section>

                    <section className="rounded-lg border border-border bg-card p-4">
                      <h3 className="text-sm font-medium">Commits <span className="font-mono text-xs text-muted-foreground">({details.commits.length})</span></h3>
                      {details.commits.length ? <ul className="mt-3 divide-y divide-border">{details.commits.map((commit) => <li key={commit.sha} className="py-2 first:pt-0 last:pb-0">
                        <a href={commit.url} target="_blank" rel="noreferrer" className="text-xs font-medium text-foreground hover:text-primary">{commit.message}</a>
                        <div className="mt-1 font-mono text-[10px] text-muted-foreground">{commit.author} · {commit.sha.slice(0, 8)}{commit.date ? ` · ${dateTime(commit.date)}` : ""}</div>
                      </li>)}</ul> : <p className="mt-2 text-xs text-muted-foreground">No commits found.</p>}
                    </section>
                  </>
                ) : null}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Merge PR #{pr?.github_number} on GitHub?</AlertDialogTitle>
            <AlertDialogDescription>This is a real GitHub write action for {repository}#{pr?.github_number}. The selected {mergeMethod} merge will update the repository, and configured GitHub Actions workflows may run afterward. Continue only if this PR and repository are correct.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={merging}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={merging} onClick={(event) => { event.preventDefault(); setConfirmOpen(false); void mergePullRequest(); }}>
              {merging ? "Merging…" : `Confirm ${mergeMethod} merge`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-md border border-border bg-card p-2"><div className="text-[10px] text-muted-foreground">{label}</div><div className="mt-1 truncate text-xs font-medium text-foreground">{value}</div></div>;
}

function dateTime(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
