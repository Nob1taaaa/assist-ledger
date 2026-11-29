import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { isAi, kpis, series, formatTime, type Kpis, type PrEvent } from "@/lib/sim/engine";
import { useSim } from "@/lib/sim/store";
import { AuthorTag, CiBadge, Panel, ReviewBadge, Sparkline } from "@/components/ledger/primitives";
import { PrInspector } from "@/components/ledger/PrInspector";
import { cn } from "@/lib/utils";
import { LiveDashboard } from "@/components/ledger/LiveDashboard";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Telemetry Cockpit — Assist Ledger" },
      { name: "description", content: "Live PR telemetry comparing AI-assisted and human engineering outcomes." },
      { property: "og:title", content: "Telemetry Cockpit — Assist Ledger" },
      { property: "og:description", content: "Live PR telemetry comparing AI-assisted and human engineering outcomes." },
    ],
  }),
  component: Cockpit,
});

type Key = keyof Omit<Kpis, "n">;
const KPIS: { key: Key; label: string; fmt: (v: number) => string; lowerBetter: boolean }[] = [
  { key: "ttm", label: "Time to Merge", fmt: (v) => `${v.toFixed(1)}h`, lowerBetter: true },
  { key: "ciPass", label: "CI Pass Rate", fmt: (v) => `${v.toFixed(1)}%`, lowerBetter: false },
  { key: "leakage", label: "Defect Leakage / Rollbacks", fmt: (v) => `${v.toFixed(1)}%`, lowerBetter: true },
  { key: "cost", label: "Cost per PR", fmt: (v) => `$${v.toFixed(0)}`, lowerBetter: true },
];

function Cockpit() {
  const { filtered, dataMode } = useSim();
  const [selected, setSelected] = useState<PrEvent | null>(null);
  const { ai, human } = useMemo(() => ({ ai: filtered.filter(isAi), human: filtered.filter((e) => !isAi(e)) }), [filtered]);
  const kAi = kpis(ai), kHu = kpis(human);

  if (dataMode === "live") return <LiveDashboard />;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-wider text-primary">The Pulse</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Telemetry Cockpit</h1>
        <p className="text-sm text-muted-foreground">{kAi.n} AI-assisted vs {kHu.n} human PRs in the current window.</p>
      </div>

      <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
        {KPIS.map((k) => {
          const a = kAi[k.key], h = kHu[k.key];
          const delta = h ? ((a - h) / h) * 100 : 0;
          const good = k.lowerBetter ? delta < 0 : delta > 0;
          return (
            <div key={k.key} className="bg-card p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{k.label}</span>
                <span className={cn("font-mono text-[11px] tabular", good ? "text-success" : "text-destructive")}>
                  AI {delta > 0 ? "+" : ""}{delta.toFixed(0)}%
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Metric label="AI" value={k.fmt(a)} color="var(--claude)" data={series(ai, k.key)} />
                <Metric label="Human" value={k.fmt(h)} color="var(--human)" data={series(human, k.key)} />
              </div>
            </div>
          );
        })}
      </div>

      <Panel title="Ingested PR event stream" meta={<span className="font-mono text-[11px] text-muted-foreground">{filtered.length} events · click to inspect</span>}>
        <div className="max-h-[560px] overflow-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="sticky top-0 bg-card font-mono text-[10px] uppercase text-muted-foreground">
              <tr className="border-b border-border text-left">
                {["Time", "PR", "Author", "Lvl", "Δ Lines", "CI", "Review", "TTM", "Cost"].map((h) => <th key={h} className="px-4 py-2 font-normal">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 80).map((e) => (
                <tr key={e.id} onClick={() => setSelected(e)} className="animate-flash cursor-pointer border-b border-border/60 transition-colors hover:bg-accent/50">
                  <td className="px-4 py-2 font-mono text-[11px] text-muted-foreground tabular">{formatTime(e.ts)}</td>
                  <td className="px-4 py-2">
                    <div className="truncate font-medium">{e.title}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">{e.repo}#{e.number}</div>
                  </td>
                  <td className="px-4 py-2"><AuthorTag author={e.author} full /></td>
                  <td className="px-4 py-2 font-mono text-[11px]">L{e.level}</td>
                  <td className="px-4 py-2 font-mono text-[11px] tabular"><span className="text-success">+{e.additions}</span> <span className="text-destructive">−{e.deletions}</span></td>
                  <td className="px-4 py-2"><CiBadge ci={e.ci} /></td>
                  <td className="px-4 py-2"><ReviewBadge review={e.review} /></td>
                  <td className="px-4 py-2 font-mono text-[11px] tabular">{e.timeToMergeH.toFixed(1)}h</td>
                  <td className="px-4 py-2 font-mono text-[11px] tabular">${e.cost.toFixed(0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <PrInspector pr={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function Metric({ label, value, color, data }: { label: string; value: string; color: string; data: number[] }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-muted-foreground"><span className="size-1.5 rounded-full" style={{ background: color }} />{label}</div>
      <div className="font-mono text-lg font-medium tabular">{value}</div>
      <Sparkline data={data} color={color} />
    </div>
  );
}
