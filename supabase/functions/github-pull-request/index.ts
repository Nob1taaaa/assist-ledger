import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type MergeMethod = "merge" | "squash" | "rebase";
type GitHubPr = {
  number: number;
  title: string;
  body: string | null;
  state: "open" | "closed";
  draft: boolean;
  created_at: string;
  updated_at: string;
  merged_at: string | null;
  merged: boolean;
  merged_by: { login: string } | null;
  merge_commit_sha: string | null;
  additions: number;
  deletions: number;
  changed_files: number;
  html_url: string;
  head: { ref: string; sha: string };
  base: { ref: string; sha: string };
  user: { login: string } | null;
};

type WorkflowRun = {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  created_at: string;
  updated_at: string;
  event: string;
  html_url: string;
  head_sha: string;
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function githubHeaders(token?: string): HeadersInit {
  return {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function readJson<T>(response: Response): Promise<T | null> {
  try { return await response.json() as T; } catch { return null; }
}

function splitRepository(repository: string): [string, string] | null {
  const match = /^([\w.-]+)\/([\w.-]+)$/.exec(repository);
  return match ? [match[1]!, match[2]!] : null;
}

function githubError(status: number, message?: string) {
  if (status === 401) return "GitHub rejected the configured token. Check that the token is valid.";
  if (status === 403 || status === 429) return "GitHub denied the request or its rate limit was reached. Check token access and try again later.";
  if (status === 404) return "The repository or pull request was not found, or the token cannot access it.";
  if (status === 409 || status === 422) return message || "GitHub cannot merge this pull request yet. Check required reviews, checks, and branch protection.";
  return message || `GitHub returned HTTP ${status}.`;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "POST required" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const authorization = request.headers.get("Authorization");
    if (!supabaseUrl || !anonKey || !serviceKey || !authorization) {
      return json({ error: "Sign in before viewing or merging a pull request." }, 401);
    }

    const caller = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });
    const { data: authData, error: authError } = await caller.auth.getUser();
    if (authError || !authData.user) return json({ error: "Your session is invalid. Sign in again." }, 401);

    const body = await request.json();
    const action = body.action;
    const repository = typeof body.repository === "string" ? body.repository.trim() : "";
    const number = body.number;
    const repoParts = splitRepository(repository);
    if (!repoParts || !Number.isInteger(number) || number < 1) {
      return json({ error: "Repository must be owner/name and number must be a positive integer." }, 400);
    }
    if (action !== "details" && action !== "merge") return json({ error: "Unknown pull request action." }, 400);

    // A user may act only on a repository/PR already imported into their own ledger.
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    const { data: imported, error: lookupError } = await admin
      .from("pull_requests")
      .select("github_number")
      .eq("user_id", authData.user.id)
      .eq("repository", repository)
      .eq("github_number", number)
      .maybeSingle();
    if (lookupError) return json({ error: "Could not verify that this pull request belongs to your imported repository." }, 500);
    if (!imported) return json({ error: "Import this repository into your account before viewing or merging its pull requests." }, 403);

    const mergeToken = Deno.env.get("GITHUB_MERGE_TOKEN");
    if (action === "merge" && !mergeToken) {
      return json({ error: "Merging is disabled. Configure GITHUB_MERGE_TOKEN in Supabase with access limited to this repository." }, 503);
    }
    const mergeRepositories = (Deno.env.get("GITHUB_MERGE_REPOSITORIES") ?? "")
      .split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
    const mergeAllowed = Boolean(mergeToken) && mergeRepositories.includes(repository.toLowerCase());
    if (action === "merge" && !mergeRepositories.includes(repository.toLowerCase())) {
      return json({ error: "This repository is not enabled for in-app merges. Add its exact owner/name to GITHUB_MERGE_REPOSITORIES." }, 403);
    }
    const readToken = Deno.env.get("GITHUB_TOKEN") ?? mergeToken ?? undefined;
    const headers = githubHeaders(action === "merge" ? mergeToken : readToken);
    const apiRoot = `https://api.github.com/repos/${repoParts[0]}/${repoParts[1]}`;

    if (action === "merge") {
      const expectedHeadSha = typeof body.expectedHeadSha === "string" ? body.expectedHeadSha : "";
      const mergeMethod = body.mergeMethod as MergeMethod;
      if (!expectedHeadSha || expectedHeadSha.length > 64 || !["merge", "squash", "rebase"].includes(mergeMethod)) {
        return json({ error: "A current head SHA and valid merge method are required." }, 400);
      }

      const currentResponse = await fetch(`${apiRoot}/pulls/${number}`, { headers });
      const current = await readJson<GitHubPr & { message?: string }>(currentResponse);
      if (!currentResponse.ok || !current) return json({ error: githubError(currentResponse.status, current?.message) }, currentResponse.status);
      if (current.merged || current.state !== "open") return json({ error: "This pull request is already closed or merged. Refresh its activity instead." }, 409);
      if (current.head.sha !== expectedHeadSha) return json({ error: "The pull request changed since it was opened here. Refresh the details and review the latest changes." }, 409);

      const mergeResponse = await fetch(`${apiRoot}/pulls/${number}/merge`, {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ sha: expectedHeadSha, merge_method: mergeMethod }),
      });
      const mergeResult = await readJson<{ merged?: boolean; message?: string; sha?: string }>(mergeResponse);
      if (!mergeResponse.ok || !mergeResult?.merged) {
        return json({ error: githubError(mergeResponse.status, mergeResult?.message) }, mergeResponse.status || 502);
      }
    }

    const prResponse = await fetch(`${apiRoot}/pulls/${number}`, { headers });
    const pullRequest = await readJson<GitHubPr & { message?: string }>(prResponse);
    if (!prResponse.ok || !pullRequest) return json({ error: githubError(prResponse.status, pullRequest?.message) }, prResponse.status);

    const [commitsResponse, reviewsResponse] = await Promise.all([
      fetch(`${apiRoot}/pulls/${number}/commits?per_page=100`, { headers }),
      fetch(`${apiRoot}/pulls/${number}/reviews?per_page=100`, { headers }),
    ]);
    const [commitsRaw, reviewsRaw] = await Promise.all([
      readJson<Array<{ sha: string; html_url: string; commit: { message: string; author: { name: string; date: string } | null } }>>(commitsResponse),
      readJson<Array<{ id: number; state: string; submitted_at: string | null; html_url: string; user: { login: string } | null }>>(reviewsResponse),
    ]);
    if (!commitsResponse.ok) return json({ error: githubError(commitsResponse.status) }, commitsResponse.status);
    if (!reviewsResponse.ok) return json({ error: githubError(reviewsResponse.status) }, reviewsResponse.status);

    const shas = [...new Set([pullRequest.head.sha, pullRequest.merge_commit_sha].filter((sha): sha is string => Boolean(sha)))];
    const runResponses = await Promise.all(shas.map((sha) =>
      fetch(`${apiRoot}/actions/runs?head_sha=${encodeURIComponent(sha)}&per_page=50`, { headers }),
    ));
    const runPayloads = await Promise.all(runResponses.map((response) => readJson<{ workflow_runs?: WorkflowRun[]; message?: string }>(response)));
    const failedRuns = runResponses.find((response) => !response.ok);
    const workflowRuns = [...new Map(runPayloads.flatMap((payload) => payload?.workflow_runs ?? []).map((run) => [run.id, run])).values()]
      .sort((a, b) => a.created_at.localeCompare(b.created_at));

    if (action === "merge") {
      const { error: updateError } = await admin
        .from("pull_requests")
        .update({ state: pullRequest.state, merged_at: pullRequest.merged_at, updated_at: pullRequest.updated_at, imported_at: new Date().toISOString() })
        .eq("user_id", authData.user.id)
        .eq("repository", repository)
        .eq("github_number", number);
      if (updateError) return json({ error: "GitHub merged the pull request, but its ledger row could not be refreshed. Use Refresh activity to retry." }, 500);
    }

    return json({
      pullRequest: {
        number: pullRequest.number,
        title: pullRequest.title,
        body: pullRequest.body,
        state: pullRequest.state,
        draft: pullRequest.draft,
        merged: pullRequest.merged,
        createdAt: pullRequest.created_at,
        updatedAt: pullRequest.updated_at,
        mergedAt: pullRequest.merged_at,
        mergedBy: pullRequest.merged_by?.login ?? null,
        mergeCommitSha: pullRequest.merge_commit_sha,
        additions: pullRequest.additions,
        deletions: pullRequest.deletions,
        changedFiles: pullRequest.changed_files,
        url: pullRequest.html_url,
        author: pullRequest.user?.login ?? "unknown",
        head: { ref: pullRequest.head.ref, sha: pullRequest.head.sha },
        base: { ref: pullRequest.base.ref },
      },
      commits: (commitsRaw ?? []).map((commit) => ({
        sha: commit.sha,
        message: commit.commit.message.split("\n")[0],
        author: commit.commit.author?.name ?? "Unknown",
        date: commit.commit.author?.date ?? null,
        url: commit.html_url,
      })),
      reviews: (reviewsRaw ?? []).filter((review) => review.submitted_at).map((review) => ({
        id: review.id,
        state: review.state,
        submittedAt: review.submitted_at,
        reviewer: review.user?.login ?? "Unknown",
        url: review.html_url,
      })),
      workflowRuns,
      workflowWarning: failedRuns
        ? "Workflow runs could not be read. Grant Actions: read to the GitHub token to show them here."
        : null,
      mergeEnabled: mergeAllowed,
      mergeDisabledReason: !mergeToken
        ? "Configure GITHUB_MERGE_TOKEN in Supabase to enable actual GitHub merges."
        : !mergeAllowed
        ? "This repository is not in the GITHUB_MERGE_REPOSITORIES allowlist."
        : null,
    });
  } catch {
    return json({ error: "Request failed. Check the repository, GitHub token permissions, and Supabase function logs." }, 500);
  }
});
