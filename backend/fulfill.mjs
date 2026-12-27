// Shared Stripe fulfillment for this site: the direct /api/pay/webhook route
// and the kit-mounted /api/pay/relay route both call fulfillStripeEvent with an
import { shipEntitlement } from "./api.mjs";

// ALREADY VERIFIED Stripe event (no Stripe-Signature / OWNER_RELAY_SECRET check
// lives here). Every order and business effect commits through shipEntitlement
// in backend/api.mjs, which dedupes by order id, buyer, tier, price, amount,
// currency and livemode; the event id itself is deduped here across both paths
// in shipsite_events_stripe so a retry or a delivery over the other path is
// recorded once and never re-applied.

const ensureStripeEventTable = async (env) => {
  if (!env?.DB) throw new Error("db_missing");
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shipsite_events_stripe (
    event_id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    received_at INTEGER NOT NULL,
    response TEXT NOT NULL
  )`).run();
};

const first = (...values) => values.find((v) => v !== undefined && v !== null) ?? null;

/** @returns {Promise<{received: boolean, duplicate?: boolean}>} */
export async function fulfillStripeEvent(event, env) {
  if (!event || typeof event !== "object") return false;
  if (!env?.DB) return false;

  const type = String(event.type || "");
  const eventKey = typeof event.id === "string" && /^evt_[A-Za-z0-9_]+$/.test(event.id)
    ? event.id
    : `evt_${String(type)}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  await ensureStripeEventTable(env);
  const seen = await env.DB.prepare("SELECT event_id FROM shipsite_events_stripe WHERE event_id=?").bind(eventKey).first();
  if (seen) return { received: true, duplicate: true };

  let result = { received: true };
  const obj = event?.data?.object;

  if (type === "checkout.session.completed") {
    const metadata = obj?.metadata || {};
    // No projects are connected yet (the platform binds them later), so the
    // order's own project tag decides eligibility; reject conflicting tags.
    const orderProject = metadata.shipsite_project_id || "";
    if (orderProject && orderProject !== (env.SHIPSITE_PROJECT_ID || "")) {
      // A project other than this one: acknowledge, record nothing.
      result = { received: true };
    } else if (obj?.mode === "subscription") {
      const subId = typeof obj.subscription === "string" ? obj.subscription : obj.subscription?.id;
      const tierId = metadata.shipsite_tier_id || metadata.plan || "";
      const buyer = metadata.buyer_user_id || metadata.buyer_user_sub || obj?.customer_details?.email || "";
      const priceCents = Number(first(metadata.price_cents, obj?.amount_total, obj?.amount_subtotal) || 0);
      const currency = String(obj?.currency || metadata.currency || "usd").toLowerCase();
      if (!subId || !tierId || !buyer || !Number.isFinite(priceCents) || priceCents <= 0) {
        throw new Error("subscription_order_incomplete");
      }
      await env.DB.prepare(`INSERT INTO orders (id, user_id, tier_id, tier, status, stripe_session_id, stripe_customer_id,
        amount_usd, amount_paid_usd, currency, livemode, project_id, created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO NOTHING`)
        .bind(`sub_${subId}`, buyer, tierId, tierId, "subscription", String(obj.id || ""), String(obj.customer || obj?.customer_details?.email || ""),
          Math.round(priceCents / 100), Math.round(priceCents / 100), currency, event.livemode === true ? 1 : 0,
          orderProject || (env.SHIPSITE_PROJECT_ID || ""), Math.floor(Date.now() / 1000))
        .run();
      result = await shipEntitlement(env, {
        orderId: `sub_${subId}`, buyerUserId: buyer, tierId, priceId: metadata.shipsite_price_id || "",
        amountUsd: Math.round(priceCents / 100), currency, livemode: event.livemode === true,
        source: "webhook", providerEventId: eventKey, stripeCustomerId: String(obj.customer || ""),
        subscriptionId: subId, refundId: "",
      });
    } else if (obj?.payment_status === "paid") {
      // One-time payment checkout session. Persist the order bound to the
      // buyer, project, tier, price, amount, currency and mode before the
      // entitlement grant, and never infer the buyer from a last pending row.
      const metadata = obj?.metadata || {};
      const buyer = metadata.buyer_user_sub || metadata.buyer_user_id || obj?.customer_details?.email || "";
      const tierId = metadata.shipsite_tier_id || metadata.plan || "";
      const amountUsd = Number(metadata.amount_usd || Math.round((Number(obj?.amount_total) || 0) / 100)) || 0;
      const currency = String(obj?.currency || metadata.currency || "usd").toLowerCase();
      if (!buyer || !tierId || !Number.isFinite(amountUsd) || amountUsd <= 0) {
        // Not an order of ours (or incomplete): acknowledge with no side effects.
        result = { received: true };
      } else {
        const orderId = metadata.order_id || String(obj.id || "");
        const paidEmail = String(obj?.customer_details?.email || "").toLowerCase();
        await env.DB.prepare(`INSERT INTO orders (id, user_id, tier_id, tier, status, stripe_session_id, stripe_customer_id,
          amount_usd, amount_paid_usd, currency, livemode, project_id, created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
          ON CONFLICT(id) DO NOTHING`)
          .bind(orderId, buyer, tierId, tierId, "paid", String(obj.id || ""), String(obj.customer || ""),
            amountUsd, amountUsd, currency, event.livemode === true ? 1 : 0,
            orderProject || (env.SHIPSITE_PROJECT_ID || ""), Math.floor(Date.now() / 1000))
          .run();
        // A guest's pending row was created at checkout with a placeholder
        // buyer; the provider now gives the verified paid email. Bind the
        // order to it (never infer it from a last pending row: this is the
        // session's own order id) so the same entitlement restores by email.
        if (paidEmail && paidEmail.includes("@")) {
          await env.DB.prepare("UPDATE orders SET user_id = CASE WHEN user_id = 'guest' OR user_id = '' THEN ? ELSE user_id END, customer_email = COALESCE(?, customer_email) WHERE id = ?")
            .bind(paidEmail, paidEmail, orderId).run();
        }
        result = await shipEntitlement(env, {
          orderId, buyerUserId: buyer, tierId, priceId: metadata.shipsite_price_id || "",
          amountUsd, currency, livemode: event.livemode === true,
          source: "webhook", providerEventId: eventKey, stripeCustomerId: String(obj.customer || ""),
          subscriptionId: "", refundId: "",
        });
      }
    }
  } else if (type === "invoice.payment_succeeded") {
    // Recurring payment: grant the entitled plan. An order row must already
    // exist from checkout (created by the Worker's own checkout route), so the
    // buyer and tier come from it — never from the invoice alone.
    const subId = typeof obj?.subscription === "string" ? obj.subscription : obj?.parent?.subscription_details?.subscription;
    if (!subId) return { received: true }; // not ours
    const order = await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(`sub_${subId}`).first();
    if (!order) return { received: true }; // no matching order: acknowledge without side effects
    const amountUsd = Number(order.amount_usd || Math.round((Number(obj?.amount_paid) || obj?.amount_paid === 0 ? Number(obj.amount_paid) : 0) / 100)) || Number(order.amount_usd || 0) || 0;
    result = await shipEntitlement(env, {
      orderId: order.id, buyerUserId: order.user_id, tierId: order.tier_id, priceId: order.price_id || "",
      amountUsd, currency: String(order.currency || "usd"), livemode: event.livemode === true,
      source: "webhook", providerEventId: eventKey, stripeCustomerId: String(order.stripe_customer_id || obj.customer || ""),
      subscriptionId: subId, refundId: "",
    });
  } else if (type === "customer.subscription.updated" || type === "customer.subscription.deleted") {
    const subId = String(obj?.id || "");
    const orderId = `sub_${subId}`;
    const active = type === "customer.subscription.updated" &&
      ["active", "trialing"].includes(String(obj?.status || ""));
    const cancelAtPeriodEnd = type === "customer.subscription.updated" && obj?.cancel_at_period_end === true;
    const periodEnd = first(obj?.cancel_at, obj?.current_period_end, obj?.items?.data?.[0]?.current_period_end);
    await env.DB.prepare(
      `UPDATE orders SET status = ?,
        cancel_at_period_end = ?,
        cancel_at = CASE WHEN ? = 1 THEN ? ELSE cancel_at END,
        period_end = COALESCE(?, period_end)
       WHERE id = ?`)
      .bind(active ? "subscription" : "canceled", cancelAtPeriodEnd ? 1 : 0,
        cancelAtPeriodEnd ? 1 : 0,
        Number.isFinite(Number(periodEnd)) ? Number(periodEnd) : null,
        Number.isFinite(Number(periodEnd)) ? Number(periodEnd) : null,
        orderId)
      .run();
    result = { received: true };
  } else if (type === "charge.refunded") {
    // A refund revokes the entitlement for the buyer of this charge's order.
    // The refund id is the idempotency key, so retries never double-revoke.
    const refundId = String(obj?.latest_refund || obj?.refunds?.data?.[0]?.id || "");
    const chargeId = String(obj?.id || "");
    const metaOrderId = String(obj?.metadata?.order_id || "");
    const session = (chargeId || metaOrderId)
      ? await env.DB.prepare("SELECT * FROM orders WHERE id=? OR stripe_session_id=? OR id=? OR stripe_customer_id=?")
        .bind(metaOrderId || chargeId, chargeId, chargeId, chargeId).first()
      : null;
    if (!session) return { received: true }; // unrelated charge: acknowledge, no side effects
    const buyer = session.user_id || "";
    if (!buyer || !refundId) return { received: true };
    result = await shipEntitlement(env, {
      orderId: session.id, buyerUserId: buyer, tierId: session.tier_id || "", priceId: session.price_id || "",
      amountUsd: Number(session.amount_paid_usd || session.amount_usd || 0), currency: String(session.currency || "usd"),
      livemode: event.livemode === true, source: "webhook", providerEventId: eventKey,
      stripeCustomerId: String(session.stripe_customer_id || ""), subscriptionId: "", refundId,
    });
  } else if (type === "checkout.session.expired" || type === "checkout.session.canceled") {
    // No entitlement is ever granted for an expired or cancelled checkout.
    result = { received: true };
  }
  // Any other event type is acknowledged with no side effects.

  await env.DB.prepare("INSERT OR IGNORE INTO shipsite_events_stripe (event_id,event_type,received_at,response) VALUES (?,?,?,?)")
    .bind(eventKey, type.slice(0, 120), Date.now(), JSON.stringify(result))
    .run();
  return result;
}
