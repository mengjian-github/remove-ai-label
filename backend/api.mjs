// Remove AI Label — the site's own Worker API (backend contract:
// .shipsite/plan/backend-contract.md). Google sign-in sessions, Stripe
// orders/plans and the contact form live in D1 (binding DB). No image ever
// reaches this Worker: the tool runs entirely in the visitor's browser.

export const TIERS = {
  "pro-monthly": { tier: "pro", period: "monthly", amount: 10 },
  "pro-yearly": { tier: "pro", period: "yearly", amount: 100 },
  "studio-monthly": { tier: "studio", period: "monthly", amount: 20 },
  "studio-yearly": { tier: "studio", period: "yearly", amount: 200 },
};

// Entitlements the pricing contract states (prd.md pricing contract).
export const LIMITS = {
  free: { batch_images_max: 30, max_file_mb: 20, saved_presets: 0, batch_report: false, zip_batches: false },
  pro: { batch_images_max: 200, max_file_mb: 50, saved_presets: 50, batch_report: false, zip_batches: true },
  studio: { batch_images_max: null, max_file_mb: 50, saved_presets: null, batch_report: true, zip_batches: true },
};

const STRIPE_PRICE_VAR = {
  "pro-monthly": "STRIPE_PRICE_PRO_MONTHLY",
  "pro-yearly": "STRIPE_PRICE_PRO_YEARLY",
  "studio-monthly": "STRIPE_PRICE_STUDIO_MONTHLY",
  "studio-yearly": "STRIPE_PRICE_STUDIO_YEARLY",
};

const SESSION_COOKIE = "shipsite_session";
const HINT_COOKIE = "shipsite_session_hint";
const SESSION_DAYS = 30;
const SIGN_IN_HOSTS = ["https://accounts.google.com", "https://oauth2.googleapis.com"];

// SHA-256 hex of the shipsite_session cookie token (shipsite_sessions.token_hash).
async function sha256Hex(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookie(request, name) {
  const header = request.headers.get("Cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

// Session cookie + hint (same value, so the hint can only ever echo a token
// the browser already holds).
function sessionCookieHeaders(request, token, maxAgeSec) {
  const url = new URL(request.url);
  const secure = url.protocol === "https:" ? "; Secure" : "";
  const attrs = `; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=${maxAgeSec}`;
  return [`shipsite_session=${encodeURIComponent(token)}${attrs}`, `${HINT_COOKIE}=${encodeURIComponent(token)}; Path=/; SameSite=Lax${secure}; Max-Age=${maxAgeSec}`];
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra } });
}

function html(body, status = 200) {
  return new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

function wantsHtml(request) {
  const accept = request.headers.get("Accept") ?? "";
  return accept.includes("text/html");
}

function originOf(request) {
  const url = new URL(request.url);
  const configured = url.searchParams.get("origin");
  return `${url.protocol}//${url.host}`;
}

async function readBody(request) {
  try {
    const ct = request.headers.get("Content-Type") ?? "";
    if (ct.includes("application/json")) return await request.json();
    const form = await request.formData();
    return Object.fromEntries(form);
  } catch {
    return {};
  }
}

async function randomId(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex}`;
}

// --- D1 helpers -----------------------------------------------------------

// Same schema lib/shipsite-auth.mjs ensures, so the site's own handlers work
// whether the platform broker is bound or not (either side may create the
// tables first; both use IF NOT EXISTS).
export async function ensureAuthSchema(env) {
  if (!env.DB) return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shipsite_sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL,
    user_sub TEXT NOT NULL,
    user_email TEXT,
    expires_at TEXT NOT NULL
  )`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shipsite_auth_identities (
    sub TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    user_sub TEXT NOT NULL,
    name TEXT,
    picture TEXT,
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL
  )`).run();
}

// The session row is found by the SHA-256 hex of the shipsite_session cookie
// token, not by the raw token; expires_at is an ISO time.
async function shipsiteSession(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token || !env.DB) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    "SELECT id AS sid, token_hash, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?"
  ).bind(tokenHash).first();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await env.DB.prepare("DELETE FROM shipsite_sessions WHERE id = ?").bind(row.sid).run();
    return null;
  }
  return row;
}

// Site handlers that only need the buyer identity (checkout, plan, portal).
async function currentUser(request, env) {
  const session = await shipsiteSession(request, env);
  if (!session) return null;
  return { user_id: session.user_sub, email: session.user_email };
}

async function grantPlan(env, userId, tierId, source, orderId) {
  const def = TIERS[tierId];
  if (!def) return;
  const days = def.period === "yearly" ? 365 : 31;
  const expires = Date.now() + days * 86400000;
  await env.DB.prepare(
    "INSERT INTO plans (user_id, tier_id, tier, batch_images_max, expires_at, source, order_id, created_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET tier_id=excluded.tier_id, tier=excluded.tier, batch_images_max=excluded.batch_images_max, expires_at=excluded.expires_at, source=excluded.source, order_id=excluded.order_id"
  ).bind(userId, tierId, def.tier, LIMITS[def.tier].batch_images_max, expires, source, orderId, Date.now()).run();
}

// --- Stripe ---------------------------------------------------------------

function stripeKey(env) {
  if (env.SHIPSITE_ENVIRONMENT === "production") return env.PAYMENT_SECRET_KEY ?? null;
  return env.PAYMENT_TEST_SECRET_KEY ?? env.PAYMENT_SECRET_KEY ?? null;
}

async function stripeApi(env, path, params) {
  const key = stripeKey(env);
  if (!key) return null;
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v === undefined || v === null) continue;
    body.append(k, String(v));
  }
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: params ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: params ? body.toString() : undefined,
  });
  const data = await res.json();
  return { ok: res.ok, status: res.status, data };
}

async function verifyStripeSignature(request, env, payload) {
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return false;
  const header = request.headers.get("Stripe-Signature") ?? "";
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2)));
  const timestamp = parts.t;
  const given = parts.v1;
  if (!timestamp || !given) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 600) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${payload}`));
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return expected === given;
}

// --- Route handlers -------------------------------------------------------

function authConfig(env) {
  return { sign_in_ready: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), auth_methods: ["google"] };
}

async function googleStart(request, env) {
  const ready = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  if (!ready) {
    if (wantsHtml(request)) return Response.redirect(`${originOf(request)}/?sign_in=google_auth_not_configured`, 302);
    return json({ error: "google_auth_not_configured" }, 409);
  }
  const state = await randomId("st");
  const redirectUri = `${originOf(request)}/api/auth/google/callback`;
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  if (env.DB) await env.DB.prepare("INSERT INTO auth_states (id, created_at) VALUES (?,?)").bind(state, Date.now()).run();
  const headers = { Location: url.toString(), "Cache-Control": "no-store" };
  return new Response(null, { status: 302, headers });
}

async function googleCallback(request, env) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const home = `${originOf(request)}/`;
  if (!code || !state) return Response.redirect(`${home}?sign_in=google_sign_in_failed`, 302);
  const stored = env.DB ? await env.DB.prepare("SELECT id FROM auth_states WHERE id = ?").bind(state).first() : null;
  if (!stored) return Response.redirect(`${home}?sign_in=google_sign_in_failed`, 302);
  if (env.DB) await env.DB.prepare("DELETE FROM auth_states WHERE id = ?").bind(state).run();
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${originOf(request)}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }).toString(),
  });
  const tokens = await tokenRes.json();
  if (!tokens.access_token) return Response.redirect(`${home}?sign_in=google_sign_in_failed`, 302);
  const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  const info = await infoRes.json();
  if (!info.sub) return Response.redirect(`${home}?sign_in=google_sign_in_failed`, 302);
  const userId = `usr_${info.sub}`;
  await env.DB.prepare("INSERT INTO auth_users (id, email, created_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email").bind(userId, info.email ?? null, Date.now()).run();
  await ensureAuthSchema(env);
  await env.DB.prepare(
    "INSERT INTO shipsite_auth_identities (sub, email, user_sub, name, picture, created_at_ms, updated_at_ms) VALUES (?,?,?,?,?,?,?) ON CONFLICT(sub) DO UPDATE SET email=excluded.email, user_sub=excluded.user_sub, name=excluded.name, picture=excluded.picture, updated_at_ms=excluded.updated_at_ms"
  ).bind(info.sub, info.email ?? "", info.sub, info.name ?? null, info.picture ?? null, Date.now(), Date.now()).run();
  const token = await randomId("ses");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await env.DB.prepare("INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at) VALUES (?,?,?,?,?)")
    .bind(token, await sha256Hex(token), info.sub, info.email ?? null, expiresAt).run();
  const headers = new Headers({ Location: `${home}?signed_in=1`, "Cache-Control": "no-store" });
  for (const cookie of sessionCookieHeaders(request, token, SESSION_DAYS * 86400)) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 302, headers });
}

async function payCheckout(request, env) {
  const user = await currentUser(request, env);
  if (!user) return json({ error: "not_signed_in" }, 401);
  const key = stripeKey(env);
  if (!key) return json({ error: "stripe_not_connected" }, 503);
  const tierId = new URL(request.url).searchParams.get("plan") ?? "pro-monthly";
  const def = TIERS[tierId];
  if (!def) return json({ error: "unknown_plan" }, 400);
  const priceVar = STRIPE_PRICE_VAR[tierId];
  const priceId = env[priceVar];
  if (!priceId) return json({ error: "stripe_not_connected" }, 503);
  const origin = originOf(request);
  const orderId = await randomId("ord");
  const session = await stripeApi(env, "checkout/sessions", {
    mode: "subscription",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": 1,
    client_reference_id: user.user_id,
    success_url: `${origin}/api/pay/return?order=${orderId}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/pricing/?checkout=cancelled`,
    "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID ?? "",
    "metadata[shipsite_tier_id]": tierId,
    "metadata[order_id]": orderId,
    // The same three tags travel on the subscription and the payment intent,
    // so every fulfillment path can bind back to this project and order.
    "subscription_data[metadata][shipsite_project_id]": env.SHIPSITE_PROJECT_ID ?? "",
    "subscription_data[metadata][shipsite_tier_id]": tierId,
    "subscription_data[metadata][order_id]": orderId,
    "payment_intent_data[metadata][shipsite_project_id]": env.SHIPSITE_PROJECT_ID ?? "",
    "payment_intent_data[metadata][shipsite_tier_id]": tierId,
    "payment_intent_data[metadata][order_id]": orderId,
  });
  if (!session?.ok) return json({ error: "stripe_checkout_failed", detail: session?.data?.error?.message ?? "unknown" }, 502);
  await env.DB.prepare("INSERT INTO orders (id, user_id, tier_id, tier, status, stripe_session_id, amount_usd, currency, created_at) VALUES (?,?,?,?,?,?,?,?,?)")
    .bind(orderId, user.user_id, tierId, def.tier, "pending", session.data.id, def.amount, "usd", Date.now()).run();
  return json({ location: session.data.url });
}

async function payReturn(request, env) {
  const url = new URL(request.url);
  const orderId = url.searchParams.get("order");
  const sessionId = url.searchParams.get("session_id");
  const key = stripeKey(env);
  if (!orderId || !sessionId || !key) {
    if (wantsHtml(request)) return Response.redirect(`${originOf(request)}/pricing/?checkout=incomplete`, 302);
    return json({ error: "checkout_session_missing" }, 409);
  }
  const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first();
  if (!order || order.stripe_session_id !== sessionId) {
    if (wantsHtml(request)) return Response.redirect(`${originOf(request)}/pricing/?checkout=incomplete`, 302);
    return json({ error: "checkout_session_missing" }, 409);
  }
  const session = await stripeApi(env, `checkout/sessions/${sessionId}`);
  if (!session?.ok) {
    if (wantsHtml(request)) return Response.redirect(`${originOf(request)}/pricing/?checkout=incomplete`, 302);
    return json({ error: "checkout_session_missing" }, 409);
  }
  const data = session.data;
  const paid = data.payment_status === "paid" || data.status === "complete";
  const project = data.metadata?.shipsite_project_id;
  const tierId = data.metadata?.shipsite_tier_id;
  if (paid && project === (env.SHIPSITE_PROJECT_ID ?? "") && TIERS[tierId] && order.status !== "paid") {
    await env.DB.prepare("UPDATE orders SET status = 'paid', stripe_customer_id = ?, amount_paid_usd = ? WHERE id = ?")
      .bind(data.customer ?? null, (data.amount_total ?? 0) / 100, orderId).run();
    await grantPlan(env, order.user_id, tierId, "stripe_return", orderId);
  }
  const status = paid ? "paid" : order.status === "paid" ? "paid" : "pending";
  if (wantsHtml(request)) {
    return Response.redirect(`${originOf(request)}${status === "paid" ? "/?payment=success" : "/pricing/?checkout=processing"}`, 302);
  }
  return json({ status });
}

// Fulfillment shared by /api/pay/webhook (signature verified there) and
// /api/pay/relay (verified by the platform relay). `event` is an ALREADY
// VERIFIED Stripe event: no signature or relay-secret check happens here.
// Dedupe is keyed by Stripe event id and by the order's business effect, so
// the same payment delivered on both paths (or retried) grants once.
let dedupeTableReady = false;
async function ensureDedupeTable(env) {
  if (dedupeTableReady || !env.DB) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS shipsite_fulfilled_events (id TEXT PRIMARY KEY, created_at INTEGER)").run();
  dedupeTableReady = true;
}

export async function fulfillStripeEvent(event, env) {
  if (!env.DB || !event?.type || !event?.id) return false;
  const type = event.type;
  const data = event.data?.object ?? {};
  const project = env.SHIPSITE_PROJECT_ID ?? "";
  try {
    // Cross-path event-id dedupe: whichever path sees the event first wins.
    await ensureDedupeTable(env);
    const seen = await env.DB.prepare("INSERT INTO shipsite_fulfilled_events (id, created_at) VALUES (?,?) ON CONFLICT(id) DO NOTHING RETURNING id")
      .bind(event.id, Date.now()).first();
    if (!seen) return { received: true };
    if (type === "checkout.session.completed") {
      const orderId = data.metadata?.order_id;
      const tierId = data.metadata?.shipsite_tier_id;
      if (data.metadata?.shipsite_project_id !== project) return { received: true };
      if (!orderId || !TIERS[tierId]) return { received: true };
      const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first();
      if (!order || order.status === "paid") return { received: true };
      // Business-effect dedupe: mark paid only when the row is still pending.
      const updated = await env.DB.prepare("UPDATE orders SET status = 'paid', stripe_customer_id = ?, amount_paid_usd = ? WHERE id = ? AND status != 'paid'")
        .bind(data.customer ?? null, (data.amount_total ?? 0) / 100, orderId).run();
      if (updated?.meta?.changes) await grantPlan(env, order.user_id, tierId, "stripe_webhook", orderId);
    } else if (type === "charge.refunded" || type.startsWith("customer.subscription.")) {
      const meta = data.metadata ?? data.subscription_details?.metadata ?? {};
      const orderId = meta.order_id ?? null;
      if (meta.shipsite_project_id && meta.shipsite_project_id !== project) return { received: true };
      let order = orderId ? await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first() : null;
      if (!order && data.customer) {
        order = await env.DB.prepare("SELECT * FROM orders WHERE stripe_customer_id = ? ORDER BY created_at DESC LIMIT 1").bind(data.customer).first();
      }
      if (!order) return { received: true };
      if (type === "charge.refunded") {
        await env.DB.prepare("UPDATE orders SET status = 'refunded' WHERE id = ? AND status = 'paid'").bind(order.id).run();
        await env.DB.prepare("DELETE FROM plans WHERE user_id = ? AND order_id = ?").bind(order.user_id, order.id).run();
      } else if (type === "customer.subscription.deleted") {
        await env.DB.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'paid'").bind(order.id).run();
        await env.DB.prepare("DELETE FROM plans WHERE user_id = ? AND order_id = ?").bind(order.user_id, order.id).run();
      }
    }
    // Unrelated event types are acknowledged without side effects.
    return { received: true };
  } catch (error) {
    console.error("fulfillStripeEvent_failed:" + event.id);
    throw error;
  }
}

async function payWebhook(request, env) {
  const payload = await request.text();
  const ok = await verifyStripeSignature(request, env, payload);
  if (!ok) return json({ error: "invalid_signature" }, 400);
  let event;
  try {
    event = JSON.parse(payload);
  } catch {
    return json({ error: "invalid_signature" }, 400);
  }
  const result = await fulfillStripeEvent(event, env);
  if (!result) return json({ error: "fulfillment_failed" }, 500);
  return json({ received: true });
}

async function payPlan(request, env) {
  const user = await currentUser(request, env);
  let tier = "free";
  if (user && env.DB) {
    const row = await env.DB.prepare("SELECT tier FROM plans WHERE user_id = ? AND expires_at > ? ORDER BY expires_at DESC LIMIT 1").bind(user.user_id, Date.now()).first();
    if (row?.tier) tier = row.tier;
  }
  return json({ tier, signed_in: Boolean(user), ...LIMITS[tier] });
}

async function payPortal(request, env) {
  const user = await currentUser(request, env);
  if (!user) return json({ error: "not_signed_in" }, 401);
  const key = stripeKey(env);
  if (!key) return json({ error: "stripe_not_connected" }, 503);
  const order = await env.DB.prepare("SELECT stripe_customer_id FROM orders WHERE user_id = ? AND stripe_customer_id IS NOT NULL ORDER BY created_at DESC LIMIT 1").bind(user.user_id).first();
  if (!order?.stripe_customer_id) return json({ error: "no_subscription" }, 409);
  const portal = await stripeApi(env, "billing_portal/sessions", {
    customer: order.stripe_customer_id,
    return_url: `${originOf(request)}/pricing/`,
  });
  if (!portal?.ok) return json({ error: "stripe_portal_failed" }, 502);
  return json({ location: portal.data.url });
}

async function payStatus(request, env) {
  const key = stripeKey(env);
  const live = Boolean(key && key.startsWith("sk_live_"));
  const products = Object.keys(TIERS).filter((tierId) => env[STRIPE_PRICE_VAR[tierId]]);
  return json({
    keysBound: Boolean(key),
    ready: Boolean(key) && products.length === Object.keys(TIERS).length,
    mode: live ? "live" : "test",
    provider: "stripe",
    project: env.SHIPSITE_PROJECT_ID ?? null,
    products,
  });
}

async function contactSubmit(request, env) {
  const body = await readBody(request);
  const email = String(body.email ?? "").trim();
  const message = String(body.message ?? "").trim();
  if (!email || !/.+@.+\..+/.test(email) || !message) return json({ error: "invalid_input" }, 400);
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const hourAgo = Date.now() - 3600000;
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM shipsite_contact_messages WHERE ip = ? AND created_at > ?").bind(ip, hourAgo).first();
  if ((recent?.n ?? 0) >= 5) return json({ error: "rate_limited" }, 429);
  const id = await randomId("msg");
  await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, email, message, ip, created_at) VALUES (?,?,?,?,?)").bind(id, email, message, ip, Date.now()).run();
  return json({ ok: true });
}

export async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method.toUpperCase();
  try {
    if (path === "/api/auth/config" && method === "GET") return json(authConfig(env));
    if (path === "/api/auth/google/start" && method === "GET") return googleStart(request, env);
    if (path === "/api/auth/google/callback" && method === "GET") return googleCallback(request, env);
    if (path === "/api/auth/me" && method === "GET") {
      const session = await shipsiteSession(request, env);
      if (!session) return json({ signedIn: false }, 401);
      const identity = await env.DB.prepare("SELECT name, picture FROM shipsite_auth_identities WHERE user_sub = ? ORDER BY updated_at_ms DESC LIMIT 1")
        .bind(session.user_sub).first() ?? {};
      const planRow = await env.DB.prepare("SELECT tier_id FROM plans WHERE user_id = ? AND expires_at > ? ORDER BY expires_at DESC LIMIT 1")
        .bind(session.user_sub, Date.now()).first();
      return json({
        signedIn: true,
        user: { email: session.user_email, name: identity.name ?? null, picture: identity.picture ?? null },
        plan: planRow?.tier_id ?? "free",
        subscription: Boolean(planRow),
      });
    }
    if (path === "/api/auth/logout" && method === "POST") {
      const token = readCookie(request, SESSION_COOKIE);
      if (token && env.DB) {
        await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
      }
      const cleared = sessionCookieHeaders(request, "", 0);
      if (wantsHtml(request)) {
        const headers = new Headers({ Location: "/", "Cache-Control": "no-store" });
        for (const cookie of cleared) headers.append("Set-Cookie", cookie);
        return new Response(null, { status: 303, headers });
      }
      return json({ ok: true }, 200, { "Set-Cookie": cleared.join(", ") });
    }
    if (path === "/api/pay/checkout" && method === "GET") return payCheckout(request, env);
    if (path === "/api/pay/return" && method === "GET") return payReturn(request, env);
    if (path === "/api/pay/webhook" && method === "POST") return payWebhook(request, env);
    if (path === "/api/pay/plan" && method === "GET") return payPlan(request, env);
    if (path === "/api/pay/portal" && method === "GET") return payPortal(request, env);
    if (path === "/api/pay/status" && method === "GET") return payStatus(request, env);
    if (path === "/api/_site/contact" && method === "POST") return contactSubmit(request, env);
    if (path === "/api/_site/events" && method === "POST") return json({ ok: true });
    return json({ error: "not_found" }, 404);
  } catch (error) {
    console.error(`api-error:${path}: ${error?.message ?? error}`);
    return json({ error: "internal_error" }, 500);
  }
}
