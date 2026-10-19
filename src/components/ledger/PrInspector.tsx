import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AUTHORS, LEVELS, formatTime, type PrEvent } from "@/lib/sim/engine";
import { AuthorTag, CiBadge, ReviewBadge } from "./primitives";

export function PrInspector({ pr, onClose }: { pr: PrEvent | null; onClose: () => void }) {
  return (
    <Sheet open={!!pr} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto border-border bg-popover sm:max-w-lg">
        {pr && (
          <>
            <SheetHeader className="text-left">
              <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
                <span>{pr.repo}#{pr.number}</span><span>·</span><span>{formatTime(pr.ts)} UTC</span>
              </div>
              <SheetTitle className="text-lg">{pr.title}</SheetTitle>
              <SheetDescription className="font-mono text-xs">{pr.branch}</SheetDescription>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <AuthorTag author={pr.author} full />
                <span className="font-mono text-[11px] text-muted-foreground">L{pr.level} {LEVELS[pr.level]}</span>
                <CiBadge ci={pr.ci} /><ReviewBadge review={pr.review} />
              </div>
            </SheetHeader>
            <div className="space-y-5 px-4 pb-6">
              <Section title="Quality scorecard">
                {Object.entries(pr.quality).map(([k, v]) => (
                  <div key={k} className="flex items-center gap-3">
                    <span className="w-24 text-xs capitalize text-muted-foreground">{k}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                      <div className="h-full rounded-full" style={{ width: `${v}%`, background: v >= 80 ? "var(--success)" : v >= 65 ? "var(--warning)" : "var(--destructive)" }} />
                    </div>
                    <span className="w-8 text-right font-mono text-xs tabular">{v}</span>
                  </div>
                ))}
              </Section>
              <Section title="Delivery">
                <Grid items={[
                  ["Lines", <><span className="text-success">+{pr.additions}</span> <span className="text-destructive">−{pr.deletions}</span></>],
                  ["Time to merge", `${pr.timeToMergeH.toFixed(1)}h`],
                  ["Review turnaround", `${pr.reviewTurnaroundH.toFixed(1)}h`],
                  ["Defects", pr.defects + (pr.rolledBack ? " · rolled back" : "")],
                ]} />
              </Section>
              <Section title="Model telemetry">
                {AUTHORS[pr.author].ai ? (
                  <>
                    <Grid items={[
                      ["Token latency", `${(pr.latencyMs / 1000).toFixed(2)}s`],
                      ["Throughput", `${Math.round(pr.completionTokens / (pr.latencyMs / 1000))} tok/s`],
                      ["Prompt", pr.promptTokens.toLocaleString("en-US")],
                      ["Completion", pr.completionTokens.toLocaleString("en-US")],
                    ]} />
                    <div className="mt-3 flex h-2 overflow-hidden rounded-full">
                      <div className="bg-copilot" style={{ flex: pr.promptTokens }} />
                      <div className="bg-claude" style={{ flex: pr.completionTokens }} />
                    </div>
                    <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground"><span>prompt</span><span>completion</span></div>
                  </>
                ) : <p className="text-sm text-muted-foreground">Human-authored — no model tokens consumed.</p>}
              </Section>
              <Section title="Estimated cost">
                <div className="font-mono text-2xl tabular">${pr.cost.toFixed(2)}</div>
                <p className="mt-1 text-xs text-muted-foreground">Tokens + engineer authoring & review time at $95/h.</p>
              </Section>
              <Section title="Review notes">
                <ul className="space-y-2">
                  {pr.notes.map((n) => <li key={n} className="border-l-2 border-border pl-3 text-sm text-muted-foreground">{n}</li>)}
                </ul>
              </Section>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 rounded-lg border border-border bg-card p-3">
      <h3 className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{title}</h3>
      {children}
    </div>
  );
}
function Grid({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-3">
      {items.map(([k, v]) => (
        <div key={k}><dt className="text-[11px] text-muted-foreground">{k}</dt><dd className="font-mono text-sm tabular">{v}</dd></div>
      ))}
    </dl>
  );
}
