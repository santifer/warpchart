import { describe, expect, it } from "vitest";
import { dispatchDecision, isDispatchTarget } from "./dispatch";

const NOW = Date.parse("2026-12-10T16:00:00Z");
const at = (minAgo: number) => new Date(NOW - minAgo * 60_000).toISOString();

describe("dispatchDecision", () => {
  it("dispatches when the last run is older than the gap (the throttled-cron case)", () => {
    // real shape of 10-dic: last scheduled collect 5.7 h earlier
    const d = dispatchDecision([{ status: "completed", created_at: at(340) }], NOW);
    expect(d.dispatch).toBe(true);
  });

  it("skips when a run started recently (GitHub cron did fire this time)", () => {
    expect(dispatchDecision([{ status: "completed", created_at: at(30) }], NOW).dispatch).toBe(false);
  });

  it("skips while a run is queued or in progress", () => {
    expect(dispatchDecision([{ status: "in_progress", created_at: at(100) }], NOW).dispatch).toBe(false);
    expect(dispatchDecision([{ status: "queued", created_at: at(100) }], NOW).dispatch).toBe(false);
  });

  // Review catch: a runner outage can leave a run queued for up to 24 h.
  it("does not let a run stuck in the queue for hours silence the clock", () => {
    const runs = [
      { status: "queued", created_at: at(300) },
      { status: "completed", created_at: at(400) },
    ];
    expect(dispatchDecision(runs, NOW).dispatch).toBe(true);
  });

  it("uses the newest run regardless of order", () => {
    const runs = [
      { status: "completed", created_at: at(600) },
      { status: "completed", created_at: at(20) },
    ];
    expect(dispatchDecision(runs, NOW).dispatch).toBe(false);
  });

  it("dispatches when there is no run at all", () => {
    expect(dispatchDecision([], NOW).dispatch).toBe(true);
  });
});

describe("isDispatchTarget", () => {
  it("only accepts the whitelisted workflows", () => {
    expect(isDispatchTarget("collect")).toBe(true);
    expect(isDispatchTarget("health")).toBe(true);
    expect(isDispatchTarget("toString")).toBe(false);
    expect(isDispatchTarget("deploy")).toBe(false);
    expect(isDispatchTarget(null)).toBe(false);
  });
});
