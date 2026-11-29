import { Link } from "@tanstack/react-router";
import { Activity, Swords, Webhook, Pause, Play, Plus, RotateCcw, Siren } from "lucide-react";
import { toast } from "sonner";
import { useSim } from "@/lib/sim/store";
import { AUTHORS, AUTHOR_IDS, type Level } from "@/lib/sim/engine";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Telemetry Cockpit", icon: Activity },
  { to: "/arena", label: "Benchmark Arena", icon: Swords },
  { to: "/developers", label: "Developer Hub", icon: Webhook },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const { dataMode } = useSim();
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="flex items-center gap-2 px-4 py-4">
          <div className="grid size-6 place-items-center rounded bg-primary font-mono text-[11px] font-bold text-primary-foreground">AL</div>
          <span className="text-sm font-semibold tracking-tight">Assist Ledger</span>
        </div>
        <nav className="flex flex-col gap-0.5 px-2">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} activeOptions={{ exact: true }}
              className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
              activeProps={{ className: "bg-sidebar-accent text-foreground" }}>
              <n.icon className="size-4" /> {n.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto border-t border-sidebar-border p-4 font-mono text-[10px] leading-relaxed text-muted-foreground">
          SOURCE: {dataMode === "live" ? "Supabase + GitHub" : "demo simulator"}<br />ORG: private Supabase workspace
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <nav className="flex gap-1 overflow-x-auto border-b border-border px-3 py-2 md:hidden">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} activeOptions={{ exact: true }} className="whitespace-nowrap rounded px-2 py-1 text-xs text-muted-foreground" activeProps={{ className: "bg-secondary text-foreground" }}>{n.label}</Link>
          ))}
        </nav>
        <ControlBar />
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}

function ControlBar() {
  const { dataMode, setDataMode, running, setRunning, speed, setSpeed, levels, toggleLevel, trigger, reset, events } = useSim();
  const fire = (opts: Parameters<typeof trigger>[0], label: string) => {
    const e = trigger(opts);
    toast(`#${e.number} ingested`, { description: `${label} · ${e.title} · L${e.level}` });
  };
  return (
    <div className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-border bg-background/85 px-4 py-2 backdrop-blur md:px-6">
      <div className="flex items-center gap-2">
        <span className={cn("size-2 rounded-full", dataMode === "live" ? "bg-success" : running ? "animate-pulse bg-warning" : "bg-muted-foreground")} />
        <span className="font-mono text-[11px] uppercase text-muted-foreground">{dataMode === "live" ? "Live Supabase data" : `${running ? "Demo replay" : "Demo paused"} · ${events.length} evts`}</span>
      </div>
      <Group label="Mode">
        <Seg active={dataMode === "live"} onClick={() => setDataMode("live")}>Live</Seg>
        <Seg active={dataMode === "demo"} onClick={() => setDataMode("demo")}>Demo</Seg>
      </Group>
      {dataMode === "demo" ? <>
      <Button size="sm" variant="secondary" className="h-7" onClick={() => setRunning(!running)} aria-label={running ? "Pause" : "Play"}>
        {running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
      </Button>
      <Group label="Speed">
        {[0.5, 1, 2, 4].map((s) => (
          <Seg key={s} active={speed === s} onClick={() => setSpeed(s)}>{s}×</Seg>
        ))}
      </Group>
      <Group label="Difficulty">
        {([1, 2, 3, 4] as Level[]).map((l) => (
          <Seg key={l} active={levels.includes(l)} onClick={() => toggleLevel(l)}>L{l}</Seg>
        ))}
      </Group>
      <div className="ml-auto flex items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="h-7 gap-1"><Plus className="size-3.5" /> Trigger event</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel className="font-mono text-[10px] uppercase text-muted-foreground">Emit PR from</DropdownMenuLabel>
            {AUTHOR_IDS.map((a) => (
              <DropdownMenuItem key={a} onClick={() => fire({ author: a, level: levels[Math.floor(Math.random() * levels.length)] }, AUTHORS[a].label)}>
                <span className="size-2 rounded-full" style={{ background: AUTHORS[a].color }} /> {AUTHORS[a].label}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive" onClick={() => fire({ incident: true, level: levels[levels.length - 1] }, "Incident")}>
              <Siren className="size-4" /> Inject rollback incident
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="sm" variant="ghost" className="h-7" onClick={reset} aria-label="Reset simulation"><RotateCcw className="size-3.5" /></Button>
      </div>
      </> : <div className="ml-auto font-mono text-[10px] text-muted-foreground">Live mode never uses generated sample metrics.</div>}
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="font-mono text-[10px] uppercase text-muted-foreground">{label}</span>
      <div className="flex rounded-md border border-border bg-secondary/50 p-0.5">{children}</div>
    </div>
  );
}
function Seg({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={active}
      className={cn("rounded px-2 py-0.5 font-mono text-[11px] transition-colors", active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
      {children}
    </button>
  );
}
