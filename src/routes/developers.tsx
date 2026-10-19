import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/ledger/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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

const ENDPOINT = "https://ledger.example.com/api/public/ingest/github";

const PAYLOAD = `{
  "action": "closed",
  "number": 4211,
  "pull_request": {
    "id": 1938472011,
    "title": "Refactor rate limiter",
    "merged": true,
    "created_at": "2026-10-19T04:12:09Z",
    "merged_at": "2026-10-19T06:03:41Z",
    "additions": 312,
    "deletions": 88,
    "head": { "ref": "claude/rate-limiter-4211" },
    "user": { "login": "octo-dev" },
    "labels": [{ "name": "complexity:L3" }]
  },
  "repository": { "full_name": "acme/core-api" },
  "sender": { "login": "octo-dev" }
}`;

const ATTRIBUTION = `{
  "pr": "acme/core-api#4211",
  "assistant": "claude-3-5-sonnet",   // human | copilot | claude-3-5-sonnet | gpt-4o
  "usage": {
    "prompt_tokens": 18240,
    "completion_tokens": 3920,
    "latency_ms": 41200
  },
  "complexity": "L3",
  "review_notes": ["Reviewer requested 2 edits"]
}`;

const CURL_GH = `curl -X POST ${ENDPOINT} \\
  -H "Content-Type: application/json" \\
  -H "X-GitHub-Event: pull_request" \\
  -H "X-Hub-Signature-256: sha256=$(echo -n "$BODY" | openssl dgst -sha256 -hmac "$LEDGER_SECRET" | cut -d' ' -f2)" \\
  -d "$BODY"`;

const CURL_ATTR = `curl -X POST https://ledger.example.com/api/public/ingest/attribution \\
  -H "Authorization: Bearer $LEDGER_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d @attribution.json`;

const STEPS = [
  ["Create a webhook", "In GitHub → Settings → Webhooks, add the ingest endpoint with content type application/json."],
  ["Set a secret", "Generate a random secret; Ledger verifies every delivery with HMAC SHA-256 (X-Hub-Signature-256)."],
  ["Select events", "Enable pull_request, pull_request_review, check_suite and deployment_status."],
  ["Send attribution", "From your AI tooling or CI, POST token usage per PR to the attribution endpoint."],
];

function DevHub() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-wider text-primary">Ingestion specs</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Developer Hub</h1>
        <p className="text-sm text-muted-foreground">Stream real PR outcomes into Ledger. This preview runs on the demo simulator until a source is connected.</p>
      </div>

      <Panel title="Webhook setup">
        <ol className="grid gap-px bg-border sm:grid-cols-2">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="bg-card p-4">
              <div className="font-mono text-[11px] text-primary">0{i + 1}</div>
              <div className="mt-1 text-sm font-medium">{t}</div>
              <p className="mt-1 text-sm text-muted-foreground">{d}</p>
            </li>
          ))}
        </ol>
        <div className="border-t border-border p-4">
          <div className="mb-1 font-mono text-[10px] uppercase text-muted-foreground">Payload URL</div>
          <Code code={ENDPOINT} />
        </div>
      </Panel>

      <Panel title="Payload schemas">
        <Tabs defaultValue="gh" className="p-4">
          <TabsList>
            <TabsTrigger value="gh">pull_request</TabsTrigger>
            <TabsTrigger value="attr">attribution</TabsTrigger>
          </TabsList>
          <TabsContent value="gh"><Code code={PAYLOAD} /></TabsContent>
          <TabsContent value="attr"><Code code={ATTRIBUTION} /></TabsContent>
        </Tabs>
      </Panel>

      <Panel title="curl snippets">
        <div className="space-y-4 p-4">
          <div><div className="mb-1 text-sm">Replay a GitHub delivery</div><Code code={CURL_GH} /></div>
          <div><div className="mb-1 text-sm">Post AI attribution</div><Code code={CURL_ATTR} /></div>
        </div>
      </Panel>

      <Panel title="Field mapping">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <tbody className="font-mono text-xs">
              {[
                ["merged_at − created_at", "time_to_merge_h"],
                ["check_suite.conclusion", "ci_status"],
                ["deployment_status = failure / revert PR", "rolled_back"],
                ["labels[complexity:*]", "level (L1–L4)"],
                ["head.ref prefix / attribution.assistant", "author"],
              ].map(([s, t]) => (
                <tr key={t} className="border-b border-border/60"><td className="px-4 py-2 text-muted-foreground">{s}</td><td className="px-4 py-2 text-primary">→ {t}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function Code({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="group relative">
      <pre className="overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-[12px] leading-relaxed text-foreground/90">{code}</pre>
      <button
        aria-label="Copy"
        onClick={() => { navigator.clipboard?.writeText(code); setDone(true); toast("Copied to clipboard"); setTimeout(() => setDone(false), 1500); }}
        className="absolute right-2 top-2 rounded border border-border bg-card p-1.5 text-muted-foreground opacity-70 hover:text-foreground group-hover:opacity-100"
      >
        {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      </button>
    </div>
  );
}
