// Next round-number rank milestones below the current rank.
// rank 199 -> [175, 150, 125, 100]; rank 409 -> [400, 375, 350, 325]; rank 101 -> [100, 90, 80, 70].
// Mirror of the same helper in collector/lib.mjs.
export function nextMilestones(rank: number, count = 4): number[] {
  if (!Number.isFinite(rank) || rank <= 1) return [];
  const out: number[] = [];
  // above #100 a whole magnitude is a year or more of climbing, so the gates
  // go in quarters of it (199 -> 175, 150, 125, 100); from #100 down, round tens
  const stepOf = (u: number) => (u >= 100 ? u / 4 : u);
  let unit = Math.pow(10, Math.floor(Math.log10(rank - 1)));
  let step = stepOf(unit);
  let m = Math.floor((rank - 1) / step) * step;
  while (out.length < count && m >= 1) {
    out.push(m);
    if (m - step < unit && unit > 1) {
      unit = unit / 10;
      step = stepOf(unit);
    }
    m -= step;
  }
  return out;
}
