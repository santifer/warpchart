import { describe, expect, it } from "vitest";
import { nextMilestones } from "@/lib/milestones";
import { milestoneEta } from "@/lib/projections";

// 2026-11-29: career-ops crossed #200 and the panel jumped to TOP 100 / 90 / 80 / 70,
// the nearest one ~1y 2mo away. Above #100 the gates go in quarters of the
// magnitude, so the next ones are reachable in weeks or months, not years.
describe("nextMilestones: quarter steps above #100", () => {
  it.each([
    [199, [175, 150, 125, 100]],
    [201, [200, 175, 150, 125]],
    [409, [400, 375, 350, 325]],
    [120, [100, 90, 80, 70]],
    [101, [100, 90, 80, 70]],
    [99, [90, 80, 70, 60]],
    [12, [10, 9, 8, 7]],
    [1500, [1250, 1000, 975, 950]],
    [4870, [4750, 4500, 4250, 4000]],
    [2, [1]],
    [1, []],
  ])("rank %i -> %j", (rank, want) => {
    expect(nextMilestones(rank, 4)).toEqual(want);
  });

  it("the collector's mirror returns the same gates", async () => {
    const lib = await import("../../collector/lib.mjs");
    for (const r of [2, 12, 99, 101, 120, 199, 201, 409, 1500, 4870, 9999]) {
      expect(lib.nextMilestones(r, 4)).toEqual(nextMilestones(r, 4));
    }
  });
});

// The same screenshot: TOP 70 read "~11mo Oct 16" under TOP 80 at "~4y 6mo".
// TOP 70 had just entered the panel, its drift was still unmeasured (null) and
// the ETA treated that as a threshold that never rises. No drift, no date.
describe("milestoneEta with an unmeasured drift", () => {
  it("gives no ETA instead of assuming the threshold stands still", () => {
    const e = milestoneEta(70, 146338, 85444, 190, null);
    expect(e.etaDays).toBeNull();
    expect(e.gap).toBe(60894);
  });

  it("still dates a gate whose drift is measured", () => {
    const e = milestoneEta(100, 122766, 85444, 190, 102);
    expect(e.etaDays).toBeCloseTo(424.1, 1);
  });

  it("a gate already crossed is 'now' even before its drift is known", () => {
    expect(milestoneEta(200, 85000, 85444, 190, null).etaDays).toBe(0);
  });
});

// The mission log's "entered the worldwide top N" never fired: it read the
// gates from the NEWER snapshot, whose list already starts below the new rank.
// Shape of the real crossing of #200 on 28/29-nov-2026.
describe("detectEvents: a crossed gate is logged", () => {
  it("201 -> 199 logs 'entered the worldwide top 200'", async () => {
    const { detectEvents } = await import("@/lib/events");
    const a = { ts: "2026-11-28T12:53:00Z", stars: 85310, rank: 201, milestones: { "200": 85353, "100": 122700, "90": 129300, "80": 141500 } };
    const b = { ts: "2026-11-28T19:30:00Z", stars: 85380, rank: 199, milestones: { "175": 92100, "150": 99000, "125": 109300, "100": 122760 } };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ev = detectEvents([a, b] as any, [], [], []);
    expect(ev.filter((e) => e.kind === "gate").map((e) => e.text)).toEqual(["entered the worldwide top 200"]);
  });
});
