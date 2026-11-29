import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { generateEvent, rng, seedEvents, type GenOpts, type Level, type PrEvent } from "./engine";

interface SimState {
  dataMode: "demo" | "live";
  events: PrEvent[]; // all ingested events, newest first
  filtered: PrEvent[]; // events matching level filter
  running: boolean;
  speed: number;
  levels: Level[];
  setRunning: (v: boolean) => void;
  setSpeed: (v: number) => void;
  toggleLevel: (l: Level) => void;
  trigger: (opts?: GenOpts) => PrEvent;
  reset: () => void;
  setDataMode: (mode: "demo" | "live") => void;
}

const Ctx = createContext<SimState | null>(null);
const MAX = 400;

export function SimProvider({ children }: { children: ReactNode }) {
  const [events, setEvents] = useState<PrEvent[]>(() => seedEvents());
  const [dataMode, setDataModeState] = useState<"demo" | "live">(() => typeof window === "undefined" ? "demo" : window.localStorage.getItem("assist-ledger.dataMode") === "live" ? "live" : "demo");
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [levels, setLevels] = useState<Level[]>([1, 2, 3, 4]);
  const rand = useRef(rng(7));
  const eventsRef = useRef(events);
  eventsRef.current = events;

  const trigger = useCallback((opts?: GenOpts) => {
    const cur = eventsRef.current;
    const head = cur[0];
    const ev = generateEvent(rand.current, (head?.number ?? 4000) + 1, (head?.ts ?? Date.now()) + 60_000 + Math.floor(rand.current() * 240_000), opts);
    setEvents((prev) => [ev, ...prev].slice(0, MAX));
    return ev;
  }, []);

  useEffect(() => {
    if (!running || dataMode !== "demo") return;
    const id = setInterval(() => trigger(), 2400 / speed);
    return () => clearInterval(id);
  }, [running, speed, trigger, dataMode]);

  const setDataMode = useCallback((mode: "demo" | "live") => {
    setDataModeState(mode);
    window.localStorage.setItem("assist-ledger.dataMode", mode);
    if (mode === "live") setRunning(false);
    else setRunning(true);
  }, []);

  const value = useMemo<SimState>(() => {
    const filtered = events.filter((e) => levels.includes(e.level));
    return {
      dataMode, events, filtered, running, speed, levels, setRunning, setSpeed, trigger, setDataMode,
      toggleLevel: (l) => setLevels((p) => (p.includes(l) ? (p.length > 1 ? p.filter((x) => x !== l) : p) : [...p, l].sort() as Level[])),
      reset: () => { rand.current = rng(7); setEvents(seedEvents()); setLevels([1, 2, 3, 4]); },
    };
  }, [dataMode, events, levels, running, speed, trigger, setDataMode]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSim() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSim must be used inside SimProvider");
  return v;
}
