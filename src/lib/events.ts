// Mission log: notable events auto-detected from the hourly history and the
// star timestamps. Pure functions, run at build time.
import type { Snapshot, MissionEvent, DayPoint, Spike, Surge } from "./types";
import { fmt, shortName } from "./format";

// Hourly surges, attributed to the traffic source that drove them, rendered as
// spike-kind log entries: "+67 stars in one hour · Twitter (t.co)".
export function surgeEvents(surges: Surge[]): MissionEvent[] {
  return surges.map((s) => {
    const c = s.cause;
    const src = c ? `${c.confidence === "likely" ? "likely " : ""}${c.label}` : "source unconfirmed";
    return { ts: s.hourStart, kind: "spike" as const, text: `+${fmt(s.stars)} stars in one hour · ${src}` };
  });
}

export function detectEvents(
  history: Snapshot[],
  dailyAll: DayPoint[],
  spikes: Spike[] = [],
  extra: MissionEvent[] = [],
  // 20 for feeds and the alerts cron (unchanged); the dashboard bundle asks
  // for more so the Command Deck's full-width log can show them
  limit = 20,
): MissionEvent[] {
  const events: MissionEvent[] = [...extra];
  if (history.length) {
    events.push({ ts: history[0].ts, kind: "online", text: "telemetry online" });
  }

  // spike forensics: spikes with an identified cause
  for (const s of spikes) {
    const cause = s.causes[0];
    if (!cause) continue;
    events.push({
      ts: s.date + "T12:00:00Z",
      kind: "spike",
      text: `spike of ${fmt(s.stars)} stars · ${cause.title}${cause.points ? ` (${fmt(cause.points)} pts)` : ""}`,
      url: cause.url,
    });
  }

  for (let i = 1; i < history.length; i++) {
    const a = history[i - 1];
    const b = history[i];

    // milestone gate crossings
    // the gate just crossed lives in a's list: b's starts BELOW the new rank,
    // so reading b first never fired a single crossing (0 in history to 3-nov)
    const gates = new Set([...Object.keys(a.milestones ?? {}), ...Object.keys(b.milestones ?? {})].map(Number));
    for (const mRank of gates) {
      if (a.rank > mRank && b.rank <= mRank) {
        events.push({ ts: b.ts, kind: "gate", text: `entered the worldwide top ${mRank}` });
      }
    }

    // neighbor overtakes: ahead of us in a, behind us in b
    if (a.neighbors?.length && b.neighbors?.length) {
      const prev = new Map(a.neighbors.map((n) => [n.r, n.s]));
      for (const n of b.neighbors) {
        const pS = prev.get(n.r);
        if (pS !== undefined && pS > a.stars && n.s <= b.stars) {
          events.push({
            ts: b.ts,
            kind: "overtake",
            text: `passed ${shortName(n.r)} (${fmt(n.s)} stars)`,
          });
        }
      }
    }
  }

  // daily records over completed days (skip the very first day: everything
  // is a record on day one)
  let best = 0;
  for (let i = 0; i < dailyAll.length - 1; i++) {
    const d = dailyAll[i];
    if (d.c > best) {
      if (best > 0 && i > 0) {
        events.push({
          ts: d.d + "T23:59:59Z",
          kind: "record",
          text: `new daily record: ${fmt(d.c)} stars in one day`,
        });
      }
      best = d.c;
    }
  }

  events.sort((x, y) => (x.ts < y.ts ? -1 : 1));
  return events.slice(-limit);
}

// One sober, data-driven line about the latest completed day.
// The summary reports the last CLOSED UTC day and says which one: it sat
// under a live KPI strip (TODAY, RANK) and read as a contradiction when it
// gave yesterday's count and a cached rank undated (deck review, 3-nov).
// No rank: the live strip and the hero already show the current one.
export function captainsLog(dailyAll: DayPoint[]): string | null {
  if (dailyAll.length < 3) return null;
  const yesterday = dailyAll[dailyAll.length - 2];
  const before = dailyAll[dailyAll.length - 3];
  const dayN = dailyAll.length - 1;
  let trend = "";
  if (before.c > 0) {
    const pct = Math.round(((yesterday.c - before.c) / before.c) * 100);
    trend = `, ${pct >= 0 ? "+" : ""}${pct}% vs the day before`;
  }
  const label = new Date(`${yesterday.d}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return `${label} close · day ${dayN}: +${fmt(yesterday.c)} stars${trend}.`;
}
