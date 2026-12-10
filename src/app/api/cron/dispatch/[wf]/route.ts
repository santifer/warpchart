// External clock for the GitHub Actions collector (see src/lib/dispatch.ts).
// Vercel cron → GET /api/cron/dispatch/collect | /api/cron/dispatch/health → workflow_dispatch on
// santifer/warpchart, unless a run of that workflow is recent or pending.
// Needs CRON_SECRET (Vercel sends it as Bearer) and GH_DISPATCH_TOKEN: a
// fine-grained PAT limited to santifer/warpchart with Actions read+write.
import { DISPATCHABLE, dispatchDecision, isDispatchTarget, type RunLite } from "@/lib/dispatch";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const REPO = "santifer/warpchart";
const NO_STORE = { "Cache-Control": "no-store" };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...NO_STORE, "Content-Type": "application/json" },
  });
}

export async function GET(req: Request, ctx: { params: Promise<{ wf: string }> }) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return new Response("cron not configured", { status: 503, headers: NO_STORE });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("forbidden", { status: 403, headers: NO_STORE });
  }
  const { wf } = await ctx.params;
  if (!isDispatchTarget(wf)) return json({ error: "unknown workflow" }, 400);

  const token = process.env.GH_DISPATCH_TOKEN;
  if (!token) return json({ error: "GH_DISPATCH_TOKEN not set" }, 503);

  const file = DISPATCHABLE[wf];
  const gh = (path: string, init?: RequestInit) =>
    fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${file}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
      },
      signal: AbortSignal.timeout(15_000),
    });

  const list = await gh("/runs?per_page=10");
  if (!list.ok) return json({ wf, error: `list runs: HTTP ${list.status}` }, 502);
  const runs = ((await list.json()).workflow_runs ?? []) as RunLite[];

  const decision = dispatchDecision(runs);
  if (!decision.dispatch) return json({ wf, dispatched: false, reason: decision.reason });

  const res = await gh("/dispatches", { method: "POST", body: JSON.stringify({ ref: "main" }) });
  if (res.status !== 204) return json({ wf, error: `dispatch: HTTP ${res.status}` }, 502);
  return json({ wf, dispatched: true, reason: decision.reason });
}
