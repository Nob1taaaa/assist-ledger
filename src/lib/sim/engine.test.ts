import { describe, expect, it } from "vitest";
import { kpis, seedEvents, generateEvent, rng } from "./engine";

describe("simulation engine", () => {
  it("level filter changes computed metrics", () => {
    const ev = seedEvents();
    const l1 = kpis(ev.filter((e) => e.level === 1));
    const l4 = kpis(ev.filter((e) => e.level === 4));
    expect(l4.ttm).toBeGreaterThan(l1.ttm);
  });
  it("manual incident trigger produces a failed, rolled-back PR", () => {
    const e = generateEvent(rng(1), 1, 0, { author: "claude", incident: true });
    expect(e.ci).toBe("failed");
    expect(e.rolledBack).toBe(true);
    expect(e.author).toBe("claude");
  });
  it("human PRs use no tokens", () => {
    const e = generateEvent(rng(3), 1, 0, { author: "human" });
    expect(e.promptTokens + e.completionTokens).toBe(0);
  });
});
