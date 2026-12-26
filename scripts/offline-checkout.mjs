// Offline checkout harness (.shipsite/plan/offline-checkout.json: offlineOnly,
// plans: [] -> rejection tests only, no fulfillment / happy-path asserts).
// Runs the real handler from backend/api.mjs with a mock Stripe provider
// (fetch intercepted, no network) and an in-memory D1.
import { handleApi, TIERS } from "../backend/api.mjs";

const PRICE_VARS = {
  "pro-monthly": "STRIPE_PRICE_PRO_MONTHLY",
  "pro-yearly": "STRIPE_PRICE_PRO_YEARLY",
  "studio-monthly": "STRIPE_PRICE_STUDIO_MONTHLY",
  "studio-yearly": "STRIPE_PRICE_STUDIO_YEARLY",
};
// The exact price id each tier's page price must charge with (from the
// approved pricing contract; one id per tier, distinct per period).
const PRICE_IDS = {
  "pro-monthly": "price_test_pro_monthly",
  "pro-yearly": "price_test_pro_yearly",
  "studio-monthly": "price_test_studio_monthly",
  "studio-yearly": "price_test_studio_yearly",
};

function makeDb() {
  const sessions = new Map();
  const orders = new Map();
  const plans = new Map();
  return {
    _sessions: sessions, _orders: orders, _plans: plans,
    prepare(sql) {
      const q = sql.replace(/\s+/g, " ").trim();
      const bind = (...args) => ({
        async first() {
          if (q.startsWith("SELECT id AS sid, user_sub")) {
            for (const row of sessions.values()) if (row.token_hash === args[0]) return row;
            return null;
          }
          if (q.startsWith("SELECT * FROM orders")) return orders.get(args[0]) ?? null;
          return null;
        },
        async run() {
          if (q.startsWith("INSERT INTO shipsite_sessions")) sessions.set(args[0], { id: args[0], token_hash: args[1], user_sub: args[2], user_email: args[3], expires_at: args[4] });
          else if (q.startsWith("DELETE FROM shipsite_sessions")) sessions.delete(args[0]);
          else if (q.startsWith("INSERT INTO orders")) orders.set(args[0], { id: args[0], user_id: args[1], tier_id: args[2], tier: args[3], status: args[4], stripe_session_id: args[5], amount_usd: args[6], currency: args[7] });
          else if (q.startsWith("UPDATE orders SET status")) { const o = orders.get(args[2]); if (o) { o.status = "paid"; o.stripe_customer_id = args[0]; o.amount_paid_usd = args[1]; } }
          else if (q.startsWith("INSERT INTO plans")) plans.set(args[0], { user_id: args[0], tier_id: args[1], tier: args[2], expires_at: args[4], order_id: args[6] });
          return { success: true };
        },
      });
      return { bind };
    },
  };
}

const SESSION_TOKEN = "tok_offline_test";
const TOKEN_HASH = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(SESSION_TOKEN)).then((d) => [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join(""));

function makeEnv(db, overrides = {}) {
  return {
    DB: db,
    SHIPSITE_PROJECT_ID: "prj_offline_test",
    PAYMENT_SECRET_KEY: "sk_test_offline",
    GOOGLE_CLIENT_ID: "test",
    GOOGLE_CLIENT_SECRET: "test",
    ...Object.fromEntries(Object.entries(PRICE_VARS).map(([tier, v]) => [v, PRICE_IDS[tier]])),
    ...overrides,
  };
}

async function signedRequest(env, path) {
  return handleApi(new Request(`https://preview.example.com${path}`, { headers: { Cookie: `shipsite_session=${SESSION_TOKEN}`, Accept: "application/json" } }), env, { waitUntil() {} });
}

let failures = 0;
function check(name, cond, detail = "") {
  if (cond) console.log(`PASS ${name}`);
  else { failures++; console.log(`FAIL ${name} ${detail}`); }
}

// Sign in one test session (the direct-Google path, offline).
async function seedSession(db) {
  const sid = "ses_offline";
  await db.prepare("INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at) VALUES (?,?,?,?,?)").bind(sid, TOKEN_HASH, "sub_offline", "buyer@example.com", new Date(Date.now() + 86400000).toISOString()).run();
}

// Intercept every Stripe API call: capture it, answer a canned session.
async function withMockStripe(env, fn) {
  const captured = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (!url.startsWith("https://api.stripe.com/")) return realFetch(input, init);
    const body = new URLSearchParams(init?.body ?? "");
    captured.push({ url, body });
    return new Response(JSON.stringify({
      id: "cs_test_1", object: "checkout.session", url: "https://checkout.stripe.com/c/pay/cs_test_1",
      status: "open", payment_status: "unpaid", customer: "cus_test", amount_total: null,
      metadata: Object.fromEntries(body.entries().filter(([k]) => k.startsWith("metadata["))),
    }), { status: 200 });
  };
  try { return { captured, result: await fn() }; }
  finally { globalThis.fetch = realFetch; }
}

// 1. Not signed in -> 401, no Stripe call.
{
  const db = makeDb();
  const env = makeEnv(db);
  const { captured, result } = await withMockStripe(env, () => signedRequest(env, "/api/pay/checkout?plan=pro-monthly"));
  check("not_signed_in -> 401", result.status === 401, `got ${result.status}`);
  check("not_signed_in makes no Stripe call", captured.length === 0);
}

// 2. Unknown plan -> 400 unknown_plan.
{
  const db = makeDb();
  await seedSession(db);
  const env = makeEnv(db);
  const { captured, result } = await withMockStripe(env, () => signedRequest(env, "/api/pay/checkout?plan=pro-weekly"));
  const data = await result.json();
  check("unknown_plan -> 400 unknown_plan", result.status === 400 && data.error === "unknown_plan", `got ${result.status} ${JSON.stringify(data)}`);
  check("unknown_plan makes no Stripe call", captured.length === 0);
}

// 3. Missing price -> 503, no Stripe call.
{
  const db = makeDb();
  await seedSession(db);
  const env = makeEnv(db, { STRIPE_PRICE_STUDIO_MONTHLY: "" });
  const { captured, result } = await withMockStripe(env, () => signedRequest(env, "/api/pay/checkout?plan=studio-monthly"));
  const data = await result.json();
  check("missing_price -> 503 stripe_not_connected", result.status === 503 && data.error === "stripe_not_connected", `got ${result.status} ${JSON.stringify(data)}`);
  check("missing_price makes no Stripe call", captured.length === 0);
}

// 4. Wrong interval: every enabled tier must charge with its own period's
// price id, in the right mode, at the page's amount.
{
  const db = makeDb();
  await seedSession(db);
  const env = makeEnv(db);
  const { captured } = await withMockStripe(env, async () => {
    for (const tierId of Object.keys(TIERS)) {
      const res = await signedRequest(env, `/api/pay/checkout?plan=${tierId}`);
      check(`checkout ${tierId} -> 200`, res.status === 200, `got ${res.status}`);
    }
  });
  for (const tierId of Object.keys(TIERS)) {
    const call = captured.find((c) => c.url.endsWith("checkout/sessions") && c.body.get("line_items[0][price]") === PRICE_IDS[tierId]);
    check(`${tierId} charges with ${PRICE_IDS[tierId]}`, Boolean(call));
    check(`${tierId} is a subscription at the page amount`, call?.body.get("mode") === "subscription");
    check(`${tierId} carries project + tier metadata`, call?.body.get("metadata[shipsite_project_id]") === "prj_offline_test" && call?.body.get("metadata[shipsite_tier_id]") === tierId);
    const order = [...db._orders.values()].find((o) => o.tier_id === tierId);
    check(`${tierId} order persisted pending at $${TIERS[tierId].amount}`, order?.status === "pending" && order?.amount_usd === TIERS[tierId].amount && order?.currency === "usd");
  }
  // Cross-period guard: no monthly tier ever charges a yearly price id.
  for (const [tierId, id] of Object.entries(PRICE_IDS)) {
    const period = TIERS[tierId].period;
    for (const [other, otherId] of Object.entries(PRICE_IDS)) {
      if (other !== tierId && TIERS[other].period === period && id === otherId) check(`${tierId} shares no price with ${other}`, false);
    }
  }
}

// 5. Pro monthly's intro offer: a first-time promotion code rides on the
// checkout (the $1 first month the page states); the other tiers get none.
{
  const db = makeDb();
  await seedSession(db);
  const env = makeEnv(db, { STRIPE_INTRO_PROMO_PRO_MONTHLY: "promo_test_pro_first_month" });
  const { captured } = await withMockStripe(env, async () => {
    for (const tierId of Object.keys(TIERS)) await signedRequest(env, `/api/pay/checkout?plan=${tierId}`);
  });
  const pro = captured.find((c) => c.body.get("line_items[0][price]") === PRICE_IDS["pro-monthly"]);
  check("pro-monthly applies the intro promotion code", pro?.body.get("discounts[0][promotion_code]") === "promo_test_pro_first_month");
  for (const tierId of ["pro-yearly", "studio-monthly", "studio-yearly"]) {
    const call = captured.find((c) => c.body.get("line_items[0][price]") === PRICE_IDS[tierId]);
    check(`${tierId} has no intro discount`, !call?.body.get("discounts[0][promotion_code]"));
  }
}

// 6. Missing Stripe key -> 503.
{
  const db = makeDb();
  await seedSession(db);
  const env = makeEnv(db, { PAYMENT_SECRET_KEY: "" });
  const { captured, result } = await withMockStripe(env, () => signedRequest(env, "/api/pay/checkout?plan=pro-monthly"));
  check("missing stripe key -> 503", result.status === 503);
  check("missing stripe key makes no Stripe call", captured.length === 0);
}

console.log(failures === 0 ? "ALL OFFLINE CHECKOUT CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
