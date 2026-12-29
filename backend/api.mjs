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
  pro: { batch_images_max: 200, max_file_mb: 50, saved_presets: 50, batch_report: true, zip_batches: true },
  studio: { batch_images_max: 500, max_file_mb: 50, saved_presets: null, batch_report: true, zip_batches: true },
};

export const STRIPE_PRICE_VAR = {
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

function stripeKey(env) {
  if (env.SHIPSITE_ENVIRONMENT === "production") return env.PAYMENT_SECRET_KEY ?? null;
  return env.SHIPSITE_ENVIRONMENT==="preview" ? env.PAYMENT_TEST_SECRET_KEY ?? null : null;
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
  const secret = env.SHIPSITE_ENVIRONMENT==="production" ? env.STRIPE_WEBHOOK_SECRET : env.SHIPSITE_ENVIRONMENT==="preview" ? env.STRIPE_TEST_WEBHOOK_SECRET || env.PAYMENT_TEST_WEBHOOK_SECRET : null;
  if (!secret) return false;
  const header = request.headers.get("Stripe-Signature") ?? "";
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2)));
  const timestamp = parts.t;
  const given = parts.v1;
  if (!/^\d+$/.test(timestamp||"") || !/^[a-f0-9]{64}$/.test(given||"")) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 600) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${payload}`));
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  let mismatch=0; for(let i=0;i<expected.length;i++)mismatch|=expected.charCodeAt(i)^given.charCodeAt(i); return mismatch===0;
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
  if (!env.DB || !env.SHIPSITE_PROJECT_ID || ["0","false"].includes(String(env.PUBLIC_SALES_ALLOWED).toLowerCase())) return json({error:"sales_unavailable"},503);
  const buyer=await getBuyer(request,user,true);
  const buyerUserId=buyer.id;
  const key = stripeKey(env);
  if (!key) return json({ error: "stripe_not_connected" }, 503);
  const tierId = new URL(request.url).searchParams.get("plan") ?? "";
  if(new URL(request.url).searchParams.getAll("plan").length!==1 || !Object.hasOwn(TIERS,tierId))return json({error:"unknown_plan"},400);
  const def = TIERS[tierId];
  if (!def) return json({ error: "unknown_plan" }, 400);
  const checkoutUrl = new URL(request.url);
  if ([...checkoutUrl.searchParams.getAll("period"), ...checkoutUrl.searchParams.getAll("interval")].some(k=>k!==def.period)) return json({ error: "wrong_interval" }, 400);
  const priceVar = STRIPE_PRICE_VAR[tierId];
  const priceId = env[priceVar];
  if (!priceId || (tierId==="pro" && !env.STRIPE_PROMO_PRO_MONTHLY)) return json({error:"stripe_not_connected"},503);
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
  if(!session.data?.id || session.data.livemode!==(env.SHIPSITE_ENVIRONMENT==="production") || !/^https:\/\/checkout\.stripe\.com\//.test(session.data.url||""))return json({error:"checkout_not_ready"},503);
  const {recordCheckout}=await import("./fulfill.mjs");
  const statement=env.DB.prepare("INSERT INTO orders (id, user_id, customer_email, tier_id, tier, status, stripe_session_id, amount_usd, currency, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .bind(orderId, buyerUserId, user?.email ?? null, tierId, def.tier, "pending", session.data.id, def.amount, "usd", Date.now());
  await recordCheckout(env,statement,orderId,buyerUserId,priceId,tierId==="pro"?env.STRIPE_PROMO_PRO_MONTHLY:null);
  if (request.headers.get("x-shipsite-checkout") === "inline-v1") return json({ redirect: session.data.url, location: session.data.url },200,buyer.headers);
  if (!isJsonOnlyRequest(request)) return new Response(null, { status: 302, headers: { Location: session.data.url, "Cache-Control": "no-store", ...buyer.headers } });
  return json({ location: session.data.url },200,buyer.headers);
}

export { stripeKey, stripeApi, verifyStripeSignature };


const buyerCookie = "__Host-rm-purchase";
async function getBuyer(request,user,issue=false) {
  if(user)return {id:user.user_id,headers:{}};
  let token=getCookie(request,buyerCookie);
  if(!/^[0-9a-f]{64}$/.test(token||"")) {
    if(!issue)return null;
    token=[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,"0")).join("");
  }
  return { id:"guest:"+await sha256Hex(token), headers:issue?{"Set-Cookie":buyerCookie+"="+token+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000"}:{} };
}
async function planFor(env,buyer) {
  if(!buyer || buyer.id==="guest" || !env.DB || !env.SHIPSITE_PROJECT_ID || !["production","preview"].includes(env.SHIPSITE_ENVIRONMENT))return null;
  const row=await env.DB.prepare(
    "SELECT p.tier,p.tier_id,p.order_id,p.source,p.expires_at,p.created_at FROM plans p JOIN orders o ON o.id=p.order_id AND o.user_id=p.user_id AND o.tier_id=p.tier_id AND o.tier=p.tier WHERE p.user_id=? AND p.expires_at>? AND p.source='stripe_verified' AND o.status='paid' AND o.amount_paid_usd>0 AND o.currency='usd' AND length(o.stripe_session_id)>0"
  ).bind(buyer.id,Date.now()).first();
  if(!row)return null;
  const verified=await env.DB.prepare("SELECT 1 current FROM rm_receipt_checks k JOIN rm_receipts r ON r.order_id=k.order_id WHERE k.order_id=? AND k.project=? AND k.live=? AND r.refunded=0 AND r.cents>0 AND r.paid_until=? AND coalesce(k.claimed_by,k.original_user)=? LIMIT 1")
    .bind(row.order_id,env.SHIPSITE_PROJECT_ID,env.SHIPSITE_ENVIRONMENT==="production"?1:0,row.expires_at,buyer.id).first();
  return verified && Object.hasOwn(TIERS,row.tier_id) && TIERS[row.tier_id].tier===row.tier ? row:null;
}

async function payReturn(request,env) {
  const u=new URL(request.url);
  const key=u.searchParams.get("order"), sid=u.searchParams.get("session_id");
  const pending=(code=409) => wantsHtml(request)
    ? Response.redirect(originOf(request)+"/pricing/?checkout=processing",302)
    : json({status:"pending",paid:false},code);
  if(!key||!sid||!env.DB||!stripeKey(env)||u.searchParams.getAll("order").length!==1 || u.searchParams.getAll("session_id").length!==1)return pending();
  const user=await currentUser(request,env);
  const buyer=await getBuyer(request,user);
  if(!buyer)return pending();
  const order=await env.DB.prepare("SELECT * FROM orders WHERE id=? AND stripe_session_id=? AND user_id=?").bind(key,sid,buyer.id).first();
  if(!order)return pending();
  try{
    const {settle}=await import("./fulfill.mjs");
    await settle(env,order);
    const plan=await planFor(env,buyer);
    if(plan?.order_id!==key)return pending();
    return wantsHtml(request)?Response.redirect(originOf(request)+"/?payment=success",302):json({status:"paid",paid:true,tier:plan.tier});
  }catch{return pending(503);}
}
async function payRestore(request,env) {
  const user=await currentUser(request,env);
  if(!user)return json({error:"not_signed_in",restored:false},401);
  const email=(user.email||"").trim().toLowerCase();
  const from=request.headers.get("origin");
  if(!email||!email.includes("@")||(from && from!==new URL(request.url).origin))return json({restored:false},403);
  const buyer=await getBuyer(request,user);
  const current=await planFor(env,buyer);
  if(current)return json({restored:true,tier:current.tier});
  const rows=await env.DB.prepare("SELECT * FROM orders WHERE status='paid' AND (user_id='guest' OR user_id LIKE 'guest:%') AND lower(trim(customer_email))=? ORDER BY created_at DESC LIMIT 2").bind(email).all();
  if(rows.results.length!==1)return json({restored:false},409);
  const order=rows.results[0];
  try{
    const {settle}=await import("./fulfill.mjs");
    await settle(env,order,{restore:user});
    const after=await planFor(env,buyer);
    if(after?.order_id===order.id)return json({restored:true,tier:after.tier});
  }catch{return json({restored:false},503);}
  return json({restored:false},409);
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


function usageWindow(created,now){
  const a=new Date(Number(created)),b=new Date(now);
  if(!Number.isFinite(a.valueOf())||a>b)return null;
  const month=(offset)=>{
    const y=b.getUTCFullYear(),m=b.getUTCMonth()+offset;
    return Date.UTC(y,m,Math.min(a.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate()),a.getUTCHours(),a.getUTCMinutes(),a.getUTCSeconds(),a.getUTCMilliseconds());
  };
  return month(0)>now?month(-1):month(0);
}
const chargeLimit=tier=>tier==="pro"?200:tier==="studio"?500:0;
async function monthlyAccess(env,plan) {
  if(!plan)return {};
  const start=usageWindow(plan.created_at,Date.now());
  if(start==null)throw Error("missing billing period");
  const used=await env.DB.prepare("SELECT COALESCE(SUM(n),0) n FROM rm_export_usage WHERE order_id=? AND started=?").bind(plan.order_id,start).first();
  const limit=chargeLimit(plan.tier);
  return {access_ref:await sha256Hex("local-v1:"+plan.order_id),remaining:Math.max(0,limit-Number(used.n)),monthly:limit};
}

// An export is counted only after the browser has built and re-read the
// whole batch. Idempotency and the balance check share the same statement.
// Images, filenames, metadata values and local presets never leave the tab.
async function authorizeExport(request,env) {
  if(request.headers.get("origin")!==new URL(request.url).origin || !/^application\/json(?:;|$)/i.test(request.headers.get("content-type")??""))return json({ok:false},403);
  const input=await request.json().catch(()=>null);
  if(!Number.isSafeInteger(input?.n)||input.n<1||input.n>500||typeof input.key!=="string"||!/^[a-f0-9-]{36}$/.test(input.key)||
      Object.keys(input).some(k=>!["n","key","ref"].includes(k)))return json({ok:false},400);
  const user=await currentUser(request,env),buyer=await getBuyer(request,user),plan=await planFor(env,buyer);
  if(!plan||!buyer||input.ref!==await sha256Hex("local-v1:"+plan.order_id))return json({ok:false},403);
  const max=chargeLimit(plan.tier),now=Date.now(),start=usageWindow(plan.created_at,now);
  if(!max||input.n>max||start==null)return json({ok:false},409);
  const live=env.SHIPSITE_ENVIRONMENT==="production"?1:0;
  const res=await env.DB.prepare(
    "INSERT INTO rm_export_usage (order_id,started,id,n) SELECT ?,?,?,? WHERE (SELECT COALESCE(SUM(n),0) FROM rm_export_usage WHERE order_id=? AND started=?)+?<=? AND EXISTS(SELECT 1 FROM plans p JOIN orders o ON o.id=p.order_id AND o.user_id=p.user_id AND o.tier_id=p.tier_id AND o.tier=p.tier JOIN rm_receipt_checks k ON k.order_id=p.order_id JOIN rm_receipts r ON r.order_id=p.order_id AND r.paid_until=p.expires_at AND r.refunded=0 WHERE k.project=? AND k.live=? AND p.source='stripe_verified' AND p.order_id=? AND p.tier=? AND p.expires_at>? AND o.status='paid' AND p.user_id=?) ON CONFLICT(order_id,id) DO NOTHING"
  ).bind(plan.order_id,start,input.key,input.n,plan.order_id,start,input.n,max,env.SHIPSITE_PROJECT_ID,live,plan.order_id,plan.tier,now,buyer.id).run();
  if(!res.success)throw Error("usage_not_written");
  const match=await env.DB.prepare("SELECT n FROM rm_export_usage WHERE order_id=? AND started=? AND id=?").bind(plan.order_id,start,input.key).first();
  const current=await planFor(env,buyer);
  if(current?.order_id!==plan.order_id || current?.tier!==plan.tier)return json({ok:false},403);
  const summary=await monthlyAccess(env,current);
  if(match?.n!==input.n)return json({ok:false,...summary},409);
  return json({ok:true,...summary});
}

async function payPlan(request, env) {
  const user = await currentUser(request, env);
  const buyer=await getBuyer(request,user);
  const plan=await planFor(env,buyer);
  const tier=plan?.tier || "free";
  const sid=new URL(request.url).searchParams.get("session_id");
  if(sid){
    const row=buyer?await env.DB.prepare("SELECT id,status FROM orders WHERE stripe_session_id=? AND user_id=?").bind(sid,buyer.id).first():null;
    const paid=!!row && row.id===plan?.order_id;
    return json({status:paid?"active":row && ["canceled","refunded"].includes(row.status)?row.status:"pending",plan:paid?tier:null,paid});
  }
  return json({ tier, plan:tier, ...await monthlyAccess(env,plan), batch_limit:tier==="free"?10:LIMITS[tier].batch_images_max, signed_in: Boolean(user), ...LIMITS[tier], plans: { free: { ...LIMITS.free, price_usd: 0 }, pro: { ...LIMITS.pro, price_usd: 10 }, studio: { ...LIMITS.studio, price_usd: 20 } } });
}

async function payPortal(request, env) {
  const user = await currentUser(request, env);
  if (!user) {
    if (isJsonOnlyRequest(request)) return json({ error: "not_signed_in" }, 401);
    return signInRedirectFor(request, "/api/pay/portal");
  }
  const key = stripeKey(env);
  if (!key) return json({ error: "stripe_not_connected" }, 503);
  const order = await env.DB.prepare("SELECT stripe_customer_id FROM orders WHERE user_id = ? AND status='paid' AND stripe_customer_id IS NOT NULL ORDER BY created_at DESC LIMIT 1").bind(user.user_id).first();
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
    ready: Boolean(key && env.SHIPSITE_PROJECT_ID && env.STRIPE_PROMO_PRO_MONTHLY) && !["0","false"].includes(String(env.PUBLIC_SALES_ALLOWED).toLowerCase()) && products.length === Object.keys(TIERS).length,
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
      const plan=(await planFor(env,await getBuyer(request,user)))?.tier || "free";
      const subscription=plan!=="free";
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
    if (path === "/api/pay/batch" && method === "POST") return authorizeExport(request,env);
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
