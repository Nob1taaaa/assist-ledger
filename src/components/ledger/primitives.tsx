import { AUTHORS, type AuthorId, type CiStatus, type ReviewState } from "@/lib/sim/engine";
import { cn } from "@/lib/utils";

export function Sparkline({ data, color = "var(--primary)", className }: { data: number[]; color?: string; className?: string }) {
  if (data.length < 2) return <svg className={className} />;
  const min = Math.min(...data), max = Math.max(...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${28 - ((v - min) / (max - min || 1)) * 24 - 2}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={cn("h-7 w-full", className)}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

export function AuthorTag({ author, full }: { author: AuthorId; full?: boolean }) {
  const a = AUTHORS[author];
  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-border bg-secondary/60 px-1.5 py-0.5 font-mono text-[11px]" style={{ color: a.color }}>
      <span className="size-1.5 rounded-full" style={{ background: a.color }} />
      {full ? a.label : a.short}
    </span>
  );
}

const CI: Record<CiStatus, string> = { passed: "text-success", failed: "text-destructive", running: "text-warning" };
export function CiBadge({ ci }: { ci: CiStatus }) {
  return (
    <span className={cn("inline-flex items-center gap-1 font-mono text-[11px] uppercase", CI[ci])}>
      <span className={cn("size-1.5 rounded-full bg-current", ci === "running" && "animate-pulse")} />
      {ci}
    </span>
  );
}

const RV: Record<ReviewState, string> = { merged: "text-primary", approved: "text-success", changes: "text-warning", pending: "text-muted-foreground" };
export function ReviewBadge({ review }: { review: ReviewState }) {
  return <span className={cn("font-mono text-[11px] uppercase", RV[review])}>{review === "changes" ? "changes req" : review}</span>;
}

export function Panel({ title, meta, children, className }: { title: string; meta?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-lg border border-border bg-card/80 backdrop-blur", className)}>
      <header className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <h2 className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{title}</h2>
        {meta}
      </header>
      {children}
    </section>
  );
}
