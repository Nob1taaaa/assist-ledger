# Assist Ledger

Assist Ledger compares **recorded AI-assisted** and **declared human-only** software work. It combines GitHub pull requests, Cursor Agent/Tab edit events, local Ollama usage metadata, and GitHub Actions outcomes. It does not guess who wrote each line.

## Run locally

Requirements: Node.js 22+ and npm.

```sh
cp .env.example .env.local
npm install
npm run dev
```

Create the initial user in the Supabase Dashboard under **Authentication → Users**, then sign in to the app. The browser uses a publishable key; service-role credentials stay in Edge Function secrets. Never commit `.env.local`.

The top bar has two source modes:

- **Demo** shows generated sample events for exploring the interface.
- **Live** shows only records stored in Supabase. Import a repository from **Developer Hub** to load pull requests.

## Data sources

- **GitHub PRs:** the authenticated `import-github-repository` Edge Function imports repository metadata. Configure `GITHUB_TOKEN` as a Supabase Function secret for private repositories.
- **PR review and merge:** select a live PR in the cockpit to load commits, submitted reviews, and GitHub Actions runs. The confirmed **Merge on GitHub** action performs a real merge through the `github-pull-request` Edge Function, refreshes the ledger row, and loads post-merge activity. Activity refresh is on demand; it is not a webhook or real-time subscription.
- **Study group:** add exactly one PR label, `assist-ledger:ai-assisted` or `assist-ledger:human-only`. Unlabelled PRs are excluded from the live comparison. These are declared groups, not forensic authorship labels.
- **Cursor edits:** the RAG repository's project hooks record Agent and Tab edit counts and model/session IDs. They do not send file paths, prompts, diffs, or source text.
- **Ollama usage:** the Python RAG CLI sends model, prompt/completion token counts, and latency to Supabase. It does not send prompt text, answers, or indexed content. Continue chat token usage is not yet collected.
- **CI:** GitHub Actions checks the application and can report completed PR workflow outcomes and durations to Supabase.

## GitHub Actions secrets

In each repository that should report workflow results, add:

- Actions secret `ASSIST_LEDGER_INGEST_KEY`: the dedicated local ingestion key from the RAG project's ignored `.env`.
- Actions variable `SUPABASE_PUBLISHABLE_KEY`: the Supabase publishable key from `.env.local`.

The workflow skips telemetry reporting when the ingestion secret is absent. CI itself still runs. Never place a Supabase service-role key in GitHub Actions.

## Enable in-app GitHub merging

Merging is disabled until the server-side allowlist and token are configured. This is intentionally separate from the read token used by repository import.

1. Create a GitHub fine-grained personal access token limited to the single repository you want to demonstrate. Grant **Contents: Read and write**, **Pull requests: Read and write**, and **Actions: Read** for that repository. GitHub branch protection and required checks still apply.
2. Store the token as a Supabase Edge Function secret; never add it to `.env.local` or frontend variables:

   ```sh
   npx supabase secrets set GITHUB_MERGE_TOKEN=YOUR_REPOSITORY_SCOPED_TOKEN
   npx supabase secrets set GITHUB_MERGE_REPOSITORIES=Nob1taaaa/assist-ledger
   npx supabase functions deploy github-pull-request
   ```

3. Sign in, import the allowlisted repository, open an individual PR from **Live** mode, inspect its activity, select a merge method, and confirm the merge. The app checks the PR head SHA again before requesting the merge, so stale details must be refreshed first.
4. After merge, use **Refresh activity** to load Actions runs for the PR head and merge commit. GitHub workflows must be configured in the target repository for any post-merge checks or deployments to appear.

The server also checks that the signed-in user imported the PR and that its repository is in `GITHUB_MERGE_REPOSITORIES`. Keep the token scoped to the same single repository. A merge changes the remote GitHub repository; the confirmation dialog summarizes the selected repository, pull request, and merge method before proceeding.

## Study method

Use comparable maintenance tasks with the same CI and review process. Record sample counts and missing data; do not infer causation from a small observational sample. See [`docs/study-protocol.md`](docs/study-protocol.md) for the current protocol.

## Checks

```sh
npm test
npm run lint
npm run build
```
