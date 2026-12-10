// External clock for the collector. GitHub throttles cron on public repos
// (Dec 2026: 1-2 scheduled collect runs a day instead of 12), so a Vercel cron
// calls /api/cron/dispatch, which fires workflow_dispatch when the workflow has
// not run recently. GitHub's own cron stays as a backup; this decides whether
// a dispatch would only duplicate a run that already happened or is pending.

export const DISPATCHABLE = {
  collect: "collect.yml",
  health: "health.yml",
} as const;
export type DispatchTarget = keyof typeof DISPATCHABLE;

export function isDispatchTarget(x: string | null | undefined): x is DispatchTarget {
  return typeof x === "string" && Object.hasOwn(DISPATCHABLE, x);
}

export type RunLite = { status: string; created_at: string };

// A run counts as "recent" if it started less than `minGapMin` ago. A run
// still queued or in progress also blocks (the workflows use a concurrency
// group without cancel-in-progress, so a dispatch would only pile up behind
// it), unless it is older than `stuckMin`: during a runner outage GitHub can
// leave a run queued for up to 24 h, and that must not silence the clock.
export function dispatchDecision(
  runs: RunLite[],
  now = Date.now(),
  minGapMin = 90,
  stuckMin = 180,
): { dispatch: boolean; reason: string } {
  const pending = runs.find(
    (r) => r.status !== "completed" && (now - Date.parse(r.created_at)) / 60_000 < stuckMin,
  );
  if (pending) return { dispatch: false, reason: `a run is already ${pending.status}` };
  const newest = runs
    .map((r) => Date.parse(r.created_at))
    .filter(Number.isFinite)
    .sort((a, b) => b - a)[0];
  if (newest !== undefined) {
    const ageMin = (now - newest) / 60_000;
    if (ageMin < minGapMin) {
      return { dispatch: false, reason: `last run started ${Math.round(ageMin)} min ago` };
    }
  }
  return { dispatch: true, reason: newest === undefined ? "no runs found" : "last run is old enough" };
}
