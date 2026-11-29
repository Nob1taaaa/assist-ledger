import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import { AUTHORS, AUTHOR_IDS, LEVELS, kpis, type Level } from "@/lib/sim/engine";
import { useSim } from "@/lib/sim/store";
import { AuthorTag, Panel } from "@/components/ledger/primitives";
import { LiveStudyComparison } from "@/components/ledger/LiveStudyComparison";

export const Route = createFileRoute("/arena")({
  head: () => ({
    meta: [
      { title: "Benchmark Arena — Assist Ledger" },
      { name: "description", content: "Compare Copilot, Claude 3.5 Sonnet and GPT-4o against a human baseline across complexity levels." },
      { property: "og:title", content: "Benchmark Arena — Assist Ledger" },
      { property: "og:description", content: "Cycle time, defect density and approval turnaround by model and complexity." },
    ],
  }),
  component: Arena,
});

const axis = { stroke: "var(--muted-foreground)", fontSize: 11, fontFamily: "var(--font-mono)" };
const tip = { contentStyle: { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }, cursor: { fill: "var(--accent)", opacity: 0.4 } };

function Arena() {
  const { filtered, levels, dataMode } = useSim();
  const avg = (xs: number[]) => (xs.length ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : 0);

  const cycle = useMemo(() => levels.map((l: Level) => {
    const row: Record<string, number | string> = { level: `L${l} ${LEVELS[l]}` };
    for (const a of AUTHOR_IDS) row[a] = avg(filtered.filter((e) => e.level === l && e.author === a).map((e) => e.timeToMergeH));
    return row;
  }), [filtered, levels]);

  const turnaround = useMemo(() => levels.map((l: Level) => {
    const row: Record<string, number | string> = { level: `L${l}` };
    for (const a of AUTHOR_IDS) row[a] = avg(filtered.filter((e) => e.level === l && e.author === a).map((e) => e.reviewTurnaroundH));
    return row;
  }), [filtered, levels]);

  const scatter = useMemo(() => AUTHOR_IDS.map((a) => ({
    a,
    pts: filtered.filter((e) => e.author === a).map((e) => {
      const loc = e.additions + e.deletions;
      return { size: loc, density: +((e.defects / Math.max(loc, 1)) * 1000).toFixed(2), defects: e.defects };
    }),
  })), [filtered]);

  const board = AUTHOR_IDS.map((a) => ({ a, k: kpis(filtered.filter((e) => e.author === a)) }));

  if (dataMode === "live") return <LiveStudyComparison />;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-wider text-primary">Comparative analytics</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Benchmark Arena</h1>
        <p className="text-sm text-muted-foreground">Models vs. human baseline across {levels.map((l) => `L${l}`).join(", ")}.</p>
      </div>

      <Panel title="Leaderboard">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="font-mono text-[10px] uppercase text-muted-foreground">
              <tr className="border-b border-border text-left">{["Author", "PRs", "Time to merge", "CI pass", "Leakage", "Cost / PR"].map((h) => <th key={h} className="px-4 py-2 font-normal">{h}</th>)}</tr>
            </thead>
            <tbody className="font-mono text-xs tabular">
              {board.map(({ a, k }) => (
                <tr key={a} className="border-b border-border/60">
                  <td className="px-4 py-2.5"><AuthorTag author={a} full /></td>
                  <td className="px-4 py-2.5">{k.n}</td>
                  <td className="px-4 py-2.5">{k.ttm.toFixed(1)}h</td>
                  <td className="px-4 py-2.5">{k.ciPass.toFixed(1)}%</td>
                  <td className="px-4 py-2.5">{k.leakage.toFixed(1)}%</td>
                  <td className="px-4 py-2.5">${k.cost.toFixed(0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Cycle time by complexity (hours)">
        <div className="h-80 p-4">
          <ResponsiveContainer>
            <BarChart data={cycle}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="level" {...axis} tickLine={false} />
              <YAxis {...axis} tickLine={false} axisLine={false} />
              <Tooltip {...tip} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {AUTHOR_IDS.map((a) => <Bar key={a} dataKey={a} name={AUTHORS[a].label} fill={AUTHORS[a].color} radius={[3, 3, 0, 0]} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Defect density vs PR size">
          <div className="h-80 p-4">
            <ResponsiveContainer>
              <ScatterChart>
                <CartesianGrid stroke="var(--border)" />
                <XAxis type="number" dataKey="size" name="Lines changed" {...axis} scale="log" domain={[5, "auto"]} allowDataOverflow />
                <YAxis type="number" dataKey="density" name="Defects / kLOC" {...axis} />
                <ZAxis range={[30, 30]} />
                <Tooltip {...tip} cursor={{ strokeDasharray: "3 3" }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {scatter.map((s) => <Scatter key={s.a} name={AUTHORS[s.a].label} data={s.pts} fill={AUTHORS[s.a].color} fillOpacity={0.7} />)}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Approval turnaround (hours)">
          <div className="h-80 p-4">
            <ResponsiveContainer>
              <BarChart data={turnaround} layout="vertical">
                <CartesianGrid stroke="var(--border)" horizontal={false} />
                <XAxis type="number" {...axis} />
                <YAxis type="category" dataKey="level" {...axis} width={32} />
                <Tooltip {...tip} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {AUTHOR_IDS.map((a) => <Bar key={a} dataKey={a} name={AUTHORS[a].label} fill={AUTHORS[a].color} radius={[0, 3, 3, 0]} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>
    </div>
  );
}
