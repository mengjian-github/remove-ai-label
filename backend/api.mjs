// Remove AI Label — the site's own Worker API (backend contract:
// .shipsite/plan/backend-contract.md). Google sign-in sessions, Stripe
// orders/plans and the contact form live in D1 (binding DB). No image ever
// reaches this Worker: the tool runs entirely in the visitor's browser.

export const TIERS = {
  "pro": { tier: "pro", period: "monthly", amount: 10 },
  "pro-annual": { tier: "pro", period: "yearly", amount: 100 },
  "studio": { tier: "studio", period: "monthly", amount: 20 },
  "studio-annual": { tier: "studio", period: "yearly", amount: 200 },
};

// Entitlements the pricing contract states (prd.md pricing contract).
export const LIMITS = {
  free: { batch_images_max: 30, max_file_mb: 20, saved_presets: 0, batch_report: false, zip_batches: false },
  pro: { batch_images_max: 200, max_file_mb: 50, saved_presets: 50, batch_report: false, zip_batches: true },
  studio: { batch_images_max: null, max_file_mb: 50, saved_presets: null, batch_report: true, zip_batches: true },
};

const STRIPE_PRICE_VAR = {
  "pro": "STRIPE_PRICE_PRO_MONTHLY",
  "pro-annual": "STRIPE_PRICE_PRO_YEARLY",
  "studio": "STRIPE_PRICE_STUDIO_MONTHLY",
  "studio-annual": "STRIPE_PRICE_STUDIO_YEARLY",
};

const SESSION_COOKIE = "shipsite_session";
const SESSION_DAYS = 30;
const SIGN_IN_HOSTS = ["https://accounts.google.com", "https://oauth2.googleapis.com"];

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

// A call the page itself makes (fetch/XHR) wants JSON; a visitor opening the
// address by clicking a link is browser navigation and must land on a page.
function isJsonOnlyRequest(request) {
  if ((request.headers.get("Sec-Fetch-Mode") ?? "") === "cors") return true;
  const accept = request.headers.get("Accept") ?? "";
  return accept.includes("application/json") && !accept.includes("text/html");
}

// Send a signed-out browser to the existing Google sign-in flow and back to
// exactly where the visitor was heading (same plan, same offer).
function signInRedirectFor(request, returnToPath) {
  const origin = originOf(request);
  const back = new URL(returnToPath, origin).href;
  return new Response(null, {
    status: 302,
    headers: { Location: `/api/auth/google/start?returnTo=${encodeURIComponent(back)}`, "Cache-Control": "no-store" },
  });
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

function sessionCookie(value, maxAgeSeconds) {
  const parts = [`${SESSION_COOKIE}=${value}`, "Path=/", "HttpOnly", "Secure", "SameSite=Lax", `Max-Age=${maxAgeSeconds}`];
  return parts.join("; ");
}

function getCookie(request, name) {
  const header = request.headers.get("Cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return null;
}

async function randomId(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${hex}`;
}

// --- D1 helpers -----------------------------------------------------------

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Sessions live in the platform's shipsite_sessions table (lib/shipsite-auth.mjs
// writes it for broker sign-in; the direct Google callback below writes the same
// shape when the broker pair is not bound). token_hash is the SHA-256 hex of the
// shipsite_session cookie token; expires_at is an ISO string.
async function currentUser(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || !env.DB) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    "SELECT id AS sid, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?"
  ).bind(tokenHash).first();
  if (!row) return null;
  const expires = typeof row.expires_at === "string" ? Date.parse(row.expires_at) : Number(row.expires_at);
  if (!Number.isFinite(expires) || expires < Date.now()) {
    await env.DB.prepare("DELETE FROM shipsite_sessions WHERE id = ?").bind(row.sid).run();
    return null;
  }
  return { sid: row.sid, user_sub: row.user_sub, user_id: `usr_${row.user_sub}`, email: row.user_email };
}

async function insertSession(env, userSub, userEmail) {
  const token = await randomId("tok");
  const sid = await randomId("ses");
  await env.DB.prepare(
    "INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at) VALUES (?,?,?,?,?)"
  ).bind(sid, await sha256Hex(token), userSub, userEmail ?? null, new Date(Date.now() + SESSION_DAYS * 86400000).toISOString()).run();
  return token;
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

// Shared fulfillment sink for already-verified provider events (Stripe
// webhook and the platform relay both land here via backend/fulfill.mjs).
// Dedupes by provider order + buyer + tier, refunds by refund id, then grants
// or revokes the entitlement. Throws on failure; callers answer 5xx.
export async function shipEntitlement(env, { orderId, buyerUserId, tierId, priceId, amountUsd, currency, livemode, source, refundId }) {
  if (!env.DB) throw new Error("no_database");
  if (!TIERS[tierId]) throw new Error(`unknown_tier:${tierId}`);
  if (refundId) {
    await env.DB.prepare("DELETE FROM plans WHERE user_id = ? AND order_id = ?").bind(buyerUserId, orderId).run();
    return { received: true, revoked: true };
  }
  const existing = await env.DB.prepare(
    "SELECT id FROM plans WHERE user_id = ? AND tier_id = ? AND order_id = ?"
  ).bind(buyerUserId, tierId, orderId).first();
  if (existing) return { received: true, duplicate: true };
  await grantPlan(env, buyerUserId, tierId, source || "webhook", orderId);
  return { received: true, granted: tierId };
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
  const token = await insertSession(env, info.sub, info.email ?? null);
  return new Response(null, { status: 302, headers: { Location: `${home}?signed_in=1`, "Set-Cookie": sessionCookie(token, SESSION_DAYS * 86400), "Cache-Control": "no-store" } });
}

async function payCheckout(request, env) {
  const user = await currentUser(request, env);
  // Guest checkout stays open: sign-in is never required to buy. A signed-in
  // buyer's order binds to their user id; a guest's binds to the email the
  // payment provider collects on its own page, which fulfillment stores.
  const buyerUserId = user?.user_id ?? "guest";
  const key = stripeKey(env);
  if (!key) return json({ error: "stripe_not_connected" }, 503);
  const tierId = new URL(request.url).searchParams.get("plan") ?? "";
  const def = TIERS[tierId];
  if (!def) return json({ error: "unknown_plan" }, 400);
  const checkoutUrl = new URL(request.url);
  const requestedPeriod = checkoutUrl.searchParams.get("interval") || checkoutUrl.searchParams.get("period");
  if (requestedPeriod && requestedPeriod !== def.period) return json({ error: "wrong_interval" }, 400);
  const priceVar = STRIPE_PRICE_VAR[tierId];
  const priceId = env[priceVar];
  if (!priceId) return json({ error: "stripe_not_connected" }, 503);
  const origin = originOf(request);
  const orderId = await randomId("ord");
  const session = await stripeApi(env, "checkout/sessions", {
    mode: "subscription",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": 1,
    // Intro offer ($1 first month on Pro monthly): the platform's own first-time
    // promotion code, restricted to a customer's first purchase on Stripe.
    ...(tierId === "pro" && env.STRIPE_PROMO_PRO_MONTHLY
      ? { "discounts[0][promotion_code]": env.STRIPE_PROMO_PRO_MONTHLY }
      : {}),
    client_reference_id: buyerUserId,
    success_url: `${origin}/api/pay/return?order=${orderId}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/pricing/?checkout=cancelled`,
    "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID ?? "",
    "metadata[shipsite_tier_id]": tierId,
    "metadata[order_id]": orderId,
    "metadata[buyer_user_id]": buyerUserId,
    "metadata[buyer_user_sub]": user?.user_sub ?? "",
    "subscription_data[metadata][shipsite_project_id]": env.SHIPSITE_PROJECT_ID ?? "",
    "subscription_data[metadata][shipsite_tier_id]": tierId,
    "subscription_data[metadata][order_id]": orderId,
    "subscription_data[metadata][buyer_user_id]": buyerUserId,
    "subscription_data[metadata][buyer_user_sub]": user?.user_sub ?? "",
  });
  if (!session?.ok) {
    // A browser navigation that clicks a buy link must never get raw JSON;
    // the page's own fetch calls keep the JSON error.
    if (!isJsonOnlyRequest(request)) {
      console.error("stripe_checkout_failed", session?.data?.error?.message ?? "unknown");
      return Response.redirect(`${origin}/pricing/?checkout=unavailable`, 302);
    }
    return json({ error: "stripe_checkout_failed", detail: session?.data?.error?.message ?? "unknown" }, 502);
  }
  await env.DB.prepare("INSERT INTO orders (id, user_id, customer_email, tier_id, tier, status, stripe_session_id, amount_usd, currency, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .bind(orderId, buyerUserId, user?.email ?? null, tierId, def.tier, "pending", session.data.id, def.amount, "usd", Date.now()).run();
  if (request.headers.get("x-shipsite-checkout") === "inline-v1") return json({ redirect: session.data.url, location: session.data.url });
  if (!isJsonOnlyRequest(request)) return new Response(null, { status: 302, headers: { Location: session.data.url, "Cache-Control": "no-store" } });
  return json({ location: session.data.url });
}

export { stripeKey, stripeApi, verifyStripeSignature };

async function payReturn(request, env) {
  const url = new URL(request.url);
  const orderId = url.searchParams.get("order");
  const sessionId = url.searchParams.get("session_id");
  // The already-verified Stripe event path shares this gate (backend/fulfill.mjs).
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
    await env.DB.prepare("UPDATE orders SET status = 'paid', stripe_customer_id = ?, customer_email = COALESCE(?, customer_email), amount_paid_usd = ? WHERE id = ?")
      .bind(data.customer ?? null, data.customer_details?.email ?? null, (data.amount_total ?? 0) / 100, orderId).run();
    await grantPlan(env, order.user_id, tierId, "stripe_return", orderId);
  }
  const status = paid ? "paid" : order.status === "paid" ? "paid" : "pending";
  if (wantsHtml(request)) {
    return Response.redirect(`${originOf(request)}${status === "paid" ? "/?payment=success" : "/pricing/?checkout=processing"}`, 302);
  }
  return json({ status });
}

// POST /api/pay/restore — a signed-in visitor asks this site to re-apply the
// entitlement their paid orders carry, on any device. The match happens here,
// server-side: only the Google-verified session's own identity (user id, or
// the email the buyer checked out with as a guest) against orders this site's
// fulfillment marked paid. A return URL, a query parameter or a client-supplied
// email never grants anything; grants go through the same idempotent
// shipEntitlement sink as the webhook, so a retry cannot double-grant.
async function payRestore(request, env) {
  const user = await currentUser(request, env);
  if (!user) return json({ error: "not_signed_in" }, 401);
  if (!env.DB) return json({ error: "db_unavailable" }, 503);
  const email = (user.email ?? "").toLowerCase();
  if (!email) return json({ error: "no_verified_email" }, 409);
  const rows = await env.DB.prepare(
    "SELECT id, tier_id FROM orders WHERE status = 'paid' AND tier_id IS NOT NULL AND (user_id = ? OR lower(user_id) = ? OR lower(COALESCE(customer_email, '')) = ?)"
  ).bind(user.user_id, email, email).all();
  const restored = [];
  for (const order of rows.results ?? []) {
    if (!TIERS[order.tier_id]) continue;
    await shipEntitlement(env, { orderId: order.id, buyerUserId: user.user_id, tierId: order.tier_id, source: "restore" });
    restored.push(order.tier_id);
  }
  return json({ ok: true, restored }, 200, { "Cache-Control": "no-store" });
}

async function payWebhook(request, env) {
  const payload = await request.text();
  // Verification happens here, on the signed Stripe delivery; fulfillment itself
  // (backend/fulfill.mjs) is shared with the platform relay and never re-checks
  // a signature. An already-verified event only.
  const ok = await verifyStripeSignature(request, env, payload);
  if (!ok) return json({ error: "invalid_signature" }, 400);
  let event;
  try {
    event = JSON.parse(payload);
  } catch {
    return json({ error: "invalid_signature" }, 400);
  }
  const { fulfillStripeEvent } = await import("./fulfill.mjs");
  let outcome;
  try {
    outcome = await fulfillStripeEvent(event, env);
  } catch (error) {
    console.error(`stripe-fulfill:${event?.type ?? "unknown"}: ${error?.message ?? error}`);
    return json({ error: "fulfillment_failed" }, 500);
  }
  if (outcome === false) return json({ error: "fulfillment_failed" }, 500);
  return json({ received: true });
}

async function payPlan(request, env) {
  const user = await currentUser(request, env);
  let tier = "free";
  if (user && env.DB) {
    const row = await env.DB.prepare("SELECT tier FROM plans WHERE user_id = ? AND expires_at > ? ORDER BY expires_at DESC LIMIT 1").bind(user.user_id, Date.now()).first();
    if (row?.tier) tier = row.tier;
    else if (user.email) {
      const paid = await env.DB.prepare("SELECT tier_id FROM orders WHERE status = 'paid' AND tier_id IS NOT NULL AND lower(COALESCE(customer_email, '')) = lower(?) ORDER BY created_at DESC LIMIT 1").bind(user.email).first();
      if (paid?.tier_id && TIERS[paid.tier_id]) tier = paid.tier_id;
    }
  }
  return json({ tier, signed_in: Boolean(user), ...LIMITS[tier], plans: { free: { ...LIMITS.free, price_usd: 0 }, pro: { ...LIMITS.pro, price_usd: 10 }, studio: { ...LIMITS.studio, price_usd: 20 } } });
}

async function payPortal(request, env) {
  const user = await currentUser(request, env);
  if (!user) {
    if (isJsonOnlyRequest(request)) return json({ error: "not_signed_in" }, 401);
    return signInRedirectFor(request, "/api/pay/portal");
  }
  const key = stripeKey(env);
  if (!key) return json({ error: "stripe_not_connected" }, 503);
  const order = await env.DB.prepare("SELECT stripe_customer_id FROM orders WHERE user_id = ? AND stripe_customer_id IS NOT NULL ORDER BY created_at DESC LIMIT 1").bind(user.user_id).first();
  if (!order?.stripe_customer_id) return json({ error: "no_subscription" }, 409);
  const portal = await stripeApi(env, "billing_portal/sessions", {
    customer: order.stripe_customer_id,
    return_url: `${originOf(request)}/pricing/`,
  });
  if (!portal?.ok) return json({ error: "stripe_portal_failed" }, 502);
  if (!isJsonOnlyRequest(request)) return new Response(null, { status: 302, headers: { Location: portal.data.url, "Cache-Control": "no-store" } });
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
  const path = new URL(request.url).pathname;
  const payload = JSON.stringify({ name: String(body.name ?? "").trim(), email, message });
  await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, email, message, ip, created_at) VALUES (?,?,?,?,?,?,?)").bind(id, path, payload, email, message, ip, Date.now()).run();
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
      const user = await currentUser(request, env);
      if (!user) return json({ signedIn: false }, 401, { "Cache-Control": "no-store" });
      let plan = "free";
      let subscription = false;
      const p = await env.DB.prepare("SELECT tier, expires_at FROM plans WHERE user_id = ? ORDER BY created_at DESC LIMIT 1").bind(user.user_id).first();
      const pExpires = p ? (typeof p.expires_at === "string" ? Date.parse(p.expires_at) : Number(p.expires_at)) : 0;
      if (p && Number.isFinite(pExpires) && pExpires > Date.now()) {
        plan = p.tier || "free";
        subscription = true;
      }
      return json({ signedIn: true, user: { email: user.email ?? null, name: null, picture: null }, plan, subscription }, 200, { "Cache-Control": "no-store" });
    }
    if (path === "/api/auth/logout" && method === "POST") {
      const user = await currentUser(request, env);
      if (user) await env.DB.prepare("DELETE FROM shipsite_sessions WHERE id = ?").bind(user.sid).run();
      const cookies = [
        sessionCookie("", 0),
        "shipsite_session_hint=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
      ].join(", ");
      if (wantsHtml(request)) {
        return new Response(null, { status: 303, headers: { Location: `${originOf(request)}/`, "Set-Cookie": cookies, "Cache-Control": "no-store" } });
      }
      return json({ ok: true }, 200, { "Set-Cookie": cookies });
    }
    if (path === "/api/pay/checkout" && method === "GET") return payCheckout(request, env);
    if (path === "/api/pay/return" && method === "GET") return payReturn(request, env);
    if (path === "/api/pay/webhook" && method === "POST") return payWebhook(request, env);
    if (path === "/api/pay/plan" && method === "GET") return payPlan(request, env);
    if (path === "/api/pay/portal" && method === "GET") return payPortal(request, env);
    if (path === "/api/pay/status" && method === "GET") return payStatus(request, env);
    if (path === "/api/pay/restore" && method === "POST") return payRestore(request, env);
    if (path === "/api/_site/contact" && method === "POST") return contactSubmit(request, env);
    if (path === "/api/_site/events") return handleEvents(request, env);
    return json({ error: "not_found" }, 404);
  } catch (error) {
    console.error(`api-error:${path}: ${error?.message ?? error}`);
    return json({ error: "internal_error" }, 500);
  }
}

// /api/_site/events — the browser measurement kit's first-party event sink
// (owner-accounts.md). Written to D1; never answers ok before the row exists.
let eventsSchemaReady = false;

async function handleEvents(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const name = String(body?.name ?? "").slice(0, 80);
  if (!name) return json({ error: "missing_name" }, 400);
  const path2 = String(body?.path ?? "/").slice(0, 200);
  const props =
    body?.props && typeof body.props === "object" && !Array.isArray(body.props)
      ? body.props
      : {};
  const sid =
    typeof body?.sid === "string" ? body.sid : body?.sid != null ? String(body.sid) : null;

  if (!env.DB) return json({ error: "events_db_unavailable" }, 503);

  try {
    if (!eventsSchemaReady) {
      await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT, props TEXT, occurred_at TEXT NOT NULL, sid TEXT)"
      ).run();
      await env.DB.prepare(
        "CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred_at ON shipsite_events(occurred_at)"
      ).run();
      eventsSchemaReady = true;
    }
    await env.DB.prepare(
      "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)"
    )
      .bind(
        crypto.randomUUID(),
        name,
        path2,
        JSON.stringify(props).slice(0, 8000),
        new Date().toISOString(),
        sid || null
      )
      .run();
    return json({ ok: true });
  } catch (error) {
    console.error(`events-write-failed: ${error?.message ?? error}`);
    return json({ error: "events_write_failed" }, 500);
  }
}
