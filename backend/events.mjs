// /api/_site/events — the site's own measurement sink (owner-accounts.md,
// measurement section). Browser events the kit (lib/shipsite-events.ts) posts
// land here and are written to D1; server-only names are refused with a 400
// and never stored, because a browser can send anything. Free-first launch:
// this is analytics only, never a payment or entitlement path.

// Server-only names only the Worker's own code may write (evs_… ids).
const SERVER_ONLY_EVENTS = new Set([
  "purchase",
  "refund",
  "paid_task",
  "checkout_started",
  "checkout_completed",
]);

const PATH_MAX = 512;
const SID_RE = /^[a-f0-9]{16}$/;

// The kit's sid (owner-accounts.md "session" mode): 16 lowercase hex
// characters from crypto.getRandomValues, never a cookie. Anything else in a
// browser event is refused rather than stored.
function validSid(sid) {
  return typeof sid === "string" && SID_RE.test(sid);
}

function validName(name) {
  return typeof name === "string" && name.length > 0 && name.length <= 64;
}

// props is JSON; cap it so one request cannot fill the row.
function encodeProps(props) {
  if (props === undefined || props === null) return null;
  try {
    const json = JSON.stringify(props);
    return json.length > 4096 ? JSON.stringify({ truncated: true }) : json;
  } catch {
    return null;
  }
}

async function ensureTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS shipsite_events (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      path TEXT,
      props TEXT,
      sid TEXT,
      created_at INTEGER NOT NULL
    )`
  ).run();
}

export async function siteEvents(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (!body || typeof body !== "object") return json({ error: "invalid_input" }, 400);

  const name = body.name;
  const path = typeof body.path === "string" ? body.path.slice(0, PATH_MAX) : null;
  const sid = body.sid;
  const props = body.props;

  if (!validName(name)) return json({ error: "invalid_input" }, 400);
  if (SERVER_ONLY_EVENTS.has(name)) return json({ error: "server_only_event" }, 400);
  if (sid !== undefined && sid !== null && !validSid(sid)) return json({ error: "invalid_sid" }, 400);

  const id = await randomId("ev");
  const propsJson = encodeProps(props);
  if (props !== undefined && props !== null && propsJson === null && typeof props === "object") {
    return json({ error: "invalid_props" }, 400);
  }

  await ensureTable(env);
  await env.DB.prepare(
    "INSERT INTO shipsite_events (id, name, path, props, sid, created_at) VALUES (?,?,?,?,?,?)"
  ).bind(id, name, path, propsJson, sid ?? null, Date.now()).run();

  return json({ ok: true, id });
}

async function randomId(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex}`;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
