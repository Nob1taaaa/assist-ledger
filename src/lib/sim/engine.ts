// Pure simulation + metrics engine. No React, no I/O — swap the event source for Supabase later.
export type AuthorId = "human" | "copilot" | "claude" | "gpt4o";
export type Level = 1 | 2 | 3 | 4;
export type CiStatus = "passed" | "failed" | "running";
export type ReviewState = "approved" | "changes" | "pending" | "merged";

export interface PrEvent {
  id: string;
  number: number;
  ts: number;
  repo: string;
  title: string;
  branch: string;
  author: AuthorId;
  level: Level;
  additions: number;
  deletions: number;
  ci: CiStatus;
  review: ReviewState;
  timeToMergeH: number;
  reviewTurnaroundH: number;
  defects: number;
  rolledBack: boolean;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  cost: number;
  quality: { correctness: number; readability: number; tests: number; security: number };
  notes: string[];
}

export const AUTHORS: Record<AuthorId, { label: string; short: string; color: string; ai: boolean }> = {
  human: { label: "Human", short: "HUM", color: "var(--human)", ai: false },
  copilot: { label: "Copilot", short: "CPL", color: "var(--copilot)", ai: true },
  claude: { label: "Claude 3.5 Sonnet", short: "CLD", color: "var(--claude)", ai: true },
  gpt4o: { label: "GPT-4o", short: "G4O", color: "var(--gpt)", ai: true },
};
export const AUTHOR_IDS = Object.keys(AUTHORS) as AuthorId[];
export const LEVELS: Record<Level, string> = { 1: "Trivial", 2: "Moderate", 3: "Complex", 4: "Architectural" };

const PROFILE: Record<AuthorId, { ttm: number; ci: number; defect: number; inPer1M: number; outPer1M: number }> = {
  human: { ttm: 1, ci: 0.87, defect: 0.05, inPer1M: 0, outPer1M: 0 },
  copilot: { ttm: 0.72, ci: 0.8, defect: 0.09, inPer1M: 0.5, outPer1M: 2 },
  claude: { ttm: 0.55, ci: 0.9, defect: 0.065, inPer1M: 3, outPer1M: 15 },
  gpt4o: { ttm: 0.6, ci: 0.85, defect: 0.075, inPer1M: 2.5, outPer1M: 10 },
};
const LEVEL_TTM: number[] = [0, 1, 2.2, 5, 11];
const LEVEL_DEFECT: number[] = [0, 0.4, 1, 1.9, 3.2];
const LEVEL_SIZE: [number, number][] = [[0, 0], [4, 40], [40, 220], [150, 620], [420, 1600]];
export const HOURLY_RATE = 95;

const REPOS = ["core/api", "web/dashboard", "infra/terraform", "svc/billing", "svc/auth", "ml/pipeline"];
const VERBS = ["Refactor", "Add", "Fix", "Migrate", "Optimize", "Harden", "Extract", "Instrument"];
const NOUNS = ["rate limiter", "session cache", "invoice webhooks", "OTel tracing", "retry policy", "feature flags", "query planner", "auth middleware", "CSV exporter", "event bus"];

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)] as T;
const between = (r: () => number, a: number, b: number) => a + r() * (b - a);
const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));

export interface GenOpts { author?: AuthorId; level?: Level | undefined; incident?: boolean }

export function generateEvent(r: () => number, number: number, ts: number, opts: GenOpts = {}): PrEvent {
  const author = opts.author ?? (pick(r, ["human", "human", "copilot", "claude", "claude", "gpt4o"]) as AuthorId);
  const level = opts.level ?? (pick(r, [1, 1, 2, 2, 2, 3, 3, 4]) as Level);
  const p = PROFILE[author];
  const ai = AUTHORS[author].ai;
  const [lo, hi] = LEVEL_SIZE[level]!;
  const additions = Math.round(between(r, lo, hi) * (ai ? 1.25 : 1));
  const deletions = Math.round(additions * between(r, 0.1, 0.7));
  const lines = additions + deletions;
  // AI advantage erodes on architectural work.
  const ttmMult = ai && level === 4 ? p.ttm * 1.45 : p.ttm;
  const timeToMergeH = +(LEVEL_TTM[level]! * 3 * ttmMult * between(r, 0.6, 1.5)).toFixed(1);
  const reviewTurnaroundH = +(LEVEL_TTM[level]! * (ai ? 1.3 : 1) * between(r, 0.4, 1.4)).toFixed(1);
  const defectChance = p.defect * LEVEL_DEFECT[level]! * (ai && level >= 3 ? 1.3 : 1);
  const defects = opts.incident ? 1 + Math.floor(r() * 3) : r() < defectChance ? 1 + Math.floor(r() * 2) : 0;
  const rolledBack = opts.incident ? true : defects > 0 && r() < 0.35;
  const ciPass = p.ci - (level - 1) * 0.04;
  const ci: CiStatus = opts.incident ? "failed" : r() < 0.06 ? "running" : r() < ciPass ? "passed" : "failed";
  const review: ReviewState =
    ci === "running" ? "pending" : ci === "failed" ? (r() < 0.6 ? "changes" : "pending") : r() < 0.7 ? "merged" : "approved";
  const promptTokens = ai ? Math.round(lines * between(r, 30, 60) + 2400) : 0;
  const completionTokens = ai ? Math.round(lines * between(r, 8, 14)) : 0;
  const latencyMs = ai ? Math.round(completionTokens * between(r, 6, 14) + 350) : 0;
  const tokenCost = (promptTokens * p.inPer1M + completionTokens * p.outPer1M) / 1e6;
  const authorHours = ai ? 0.25 * level : lines / 45 + level;
  const cost = +(tokenCost + (authorHours + reviewTurnaroundH * 0.4) * HOURLY_RATE).toFixed(2);
  const base = ai ? 78 : 82;
  const quality = {
    correctness: Math.round(clamp(base + between(r, -10, 15) - defects * 12)),
    readability: Math.round(clamp((ai ? 84 : 76) + between(r, -10, 12))),
    tests: Math.round(clamp((author === "claude" ? 80 : ai ? 66 : 72) + between(r, -15, 15))),
    security: Math.round(clamp(80 + between(r, -14, 14) - (level === 4 && ai ? 8 : 0))),
  };
  const notes = [
    ci === "failed" ? "CI failing on integration suite — flaky fixture suspected." : "All required checks green.",
    ai ? `Generated in ${Math.ceil(lines / 120)} prompt turn(s); reviewer requested ${Math.floor(r() * 4)} edits.` : "Hand-authored; paired review with codeowner.",
    rolledBack ? "Rolled back within 24h after error-rate alert." : defects ? "Post-merge defect filed, hotfix pending." : "No post-merge incidents.",
  ];
  const noun = pick(r, NOUNS);
  return {
    id: `pr-${number}`,
    number,
    ts,
    repo: pick(r, REPOS),
    title: `${pick(r, VERBS)} ${noun}`,
    branch: `${ai ? author : "dev"}/${noun.replace(/\s+/g, "-")}-${number}`,
    author, level, additions, deletions, ci, review, timeToMergeH, reviewTurnaroundH,
    defects, rolledBack, promptTokens, completionTokens, latencyMs, cost, quality, notes,
  };
}

export const BASE_TS = Date.UTC(2026, 9, 19, 0, 0, 0);
export function seedEvents(count = 140, seed = 42): PrEvent[] {
  const r = rng(seed);
  return Array.from({ length: count }, (_, i) => generateEvent(r, 4000 + i, BASE_TS + i * 7 * 60_000)).reverse();
}

export interface Kpis { n: number; ttm: number; ciPass: number; leakage: number; cost: number }
export function kpis(events: PrEvent[]): Kpis {
  const n = events.length;
  if (!n) return { n, ttm: 0, ciPass: 0, leakage: 0, cost: 0 };
  const done = events.filter((e) => e.ci !== "running");
  const avg = (f: (e: PrEvent) => number) => events.reduce((s, e) => s + f(e), 0) / n;
  return {
    n,
    ttm: avg((e) => e.timeToMergeH),
    ciPass: done.length ? (done.filter((e) => e.ci === "passed").length / done.length) * 100 : 0,
    leakage: (events.filter((e) => e.defects > 0 || e.rolledBack).length / n) * 100,
    cost: avg((e) => e.cost),
  };
}

export const isAi = (e: PrEvent) => AUTHORS[e.author].ai;

/** Rolling series for sparklines: oldest -> newest, `buckets` points. */
export function series(events: PrEvent[], key: keyof Omit<Kpis, "n">, buckets = 12): number[] {
  const chron = [...events].sort((a, b) => a.ts - b.ts);
  const size = Math.max(1, Math.ceil(chron.length / buckets));
  const out: number[] = [];
  for (let i = 0; i < chron.length; i += size) out.push(kpis(chron.slice(i, i + size))[key]);
  return out;
}

export const formatTime = (ts: number) => new Date(ts).toISOString().slice(11, 19);
