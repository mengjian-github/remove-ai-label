// Both signed transports and the browser return use the same proof.
// Prices are frozen with this order, independent of later catalog changes.
import { TIERS, LIMITS, stripeApi, stripeKey, STRIPE_PRICE_VAR } from "./api.mjs";

const id = value => typeof value === "string" ? value : value?.id;
const same = (a,b) => typeof a === "string" && !!a && a === b;
const norm = email => typeof email === "string" ? email.trim().toLowerCase() : "";
const fail = () => { throw new Error("payment_proof_unavailable"); };
function check(ok) { if (!ok) fail(); }
function mode(env) {
  check(["production","preview"].includes(env.SHIPSITE_ENVIRONMENT) && !!env.SHIPSITE_PROJECT_ID && env.DB);
  return env.SHIPSITE_ENVIRONMENT === "production";
}
async function read(env, path, key) {
  check(typeof key === "string" && /^[a-zA-Z0-9_]{3,200}$/.test(key));
  const res = await stripeApi(env,path+"/"+key);
  check(res?.ok && res.data?.id === key && res.data.livemode === mode(env));
  return res.data;
}
const tx = async (env,commands) => {
  const result = await env.DB.batch(commands);
  check(result?.length === commands.length && result.every(r => r.success === true));
};
export async function ensureReceipts(env) {
  await tx(env,[
    env.DB.prepare("CREATE TABLE IF NOT EXISTS shipsite_events_stripe (event_id TEXT PRIMARY KEY,event_type TEXT NOT NULL,received_at INTEGER NOT NULL,response TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS rm_receipt_checks (order_id TEXT PRIMARY KEY, project TEXT NOT NULL,live INTEGER NOT NULL,original_user TEXT NOT NULL,claimed_by TEXT,price TEXT NOT NULL,promo TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS rm_export_usage (order_id TEXT NOT NULL,started INTEGER NOT NULL,id TEXT NOT NULL,n INTEGER NOT NULL CHECK(n>0 AND n<=500),PRIMARY KEY(order_id,id))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS rm_receipts (invoice TEXT PRIMARY KEY,order_id TEXT NOT NULL,sub TEXT NOT NULL,charge TEXT UNIQUE NOT NULL,customer TEXT NOT NULL,cents INTEGER NOT NULL,paid_until INTEGER NOT NULL,refunded INTEGER NOT NULL DEFAULT 0)")
  ]);
}
export async function recordCheckout(env,statement,order,buyer,price,promo) {
  await ensureReceipts(env);
  await tx(env,[statement,env.DB.prepare(
    "INSERT INTO rm_receipt_checks (order_id,project,live,original_user,price,promo) VALUES(?,?,?,?,?,?)"
  ).bind(order,env.SHIPSITE_PROJECT_ID,+mode(env),buyer,price,promo || null)]);
}
const byId = (env,key) => env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(key).first();
async function chargeFor(env,inv) {
  let ch = id(inv.charge), pi = id(inv.payment_intent);
  if (!ch && !pi) {
    const payments = inv.payments?.data?.filter(p=>p.status==="paid");
    check(!inv.payments?.has_more && payments?.length===1 && payments[0].amount_paid===inv.amount_paid);
    pi = id(payments[0].payment?.payment_intent);
    ch = id(payments[0].payment?.charge);
  }
  if (!ch) {
    const payment = await read(env,"payment_intents",pi);
    check(payment.status==="succeeded" && payment.amount_received===inv.amount_paid && id(payment.customer)===id(inv.customer) && payment.currency===inv.currency);
    ch = id(payment.latest_charge);
  }
  const charge = await read(env,"charges",ch);
  check(charge.paid===true && charge.status==="succeeded" && charge.amount===inv.amount_paid &&
    id(charge.customer)===id(inv.customer) && (!charge.invoice || id(charge.invoice)===inv.id) &&
    (!pi || id(charge.payment_intent)===pi) && charge.currency===inv.currency);
  check(Number.isSafeInteger(charge.amount_refunded) && charge.amount_refunded>=0 && charge.amount_refunded<charge.amount &&
    charge.refunded===false && !charge.disputed);
  return charge;
}
function metadata(meta,env,order,origin) {
  check(same(meta?.shipsite_project_id,env.SHIPSITE_PROJECT_ID) && meta.order_id===order.id &&
    meta.shipsite_tier_id===order.tier_id && same(meta.buyer_user_id,origin));
  if(origin.startsWith("usr_")) check(same("usr_"+meta.buyer_user_sub,origin));
}
function sessionFor(session,env,order,origin) {
  metadata(session?.metadata,env,order,origin);
  check(session.livemode===mode(env) && session.mode==="subscription" && session.id===order.stripe_session_id &&
    session.client_reference_id===origin && session.payment_status==="paid" && session.status==="complete" && session.currency==="usd");
}
async function verify(env,order,event,restoring) {
  check(order && ["paid","pending"].includes(order.status) && Object.hasOwn(TIERS,order.tier_id) && stripeKey(env));
  const t = TIERS[order.tier_id], cents = t.amount*100;
  check(order.currency==="usd" && order.tier===t.tier && order.amount_usd===t.amount);
  const snap = await env.DB.prepare("SELECT * FROM rm_receipt_checks WHERE order_id=?").bind(order.id).first();
  if (snap) check(snap.live===+mode(env) && snap.project===env.SHIPSITE_PROJECT_ID && same(snap.claimed_by||snap.original_user,order.user_id));
  const original = snap?.original_user || order.user_id;
  const session = await read(env,"checkout/sessions",order.stripe_session_id);
  sessionFor(session,env,order,original);
  const price = snap ? snap.price : env[STRIPE_PRICE_VAR[order.tier_id]];
  const customer = id(session.customer), subId = id(session.subscription);
  check(customer && subId && (!order.stripe_customer_id || order.stripe_customer_id===customer));
  if(event?.type.startsWith("checkout.session.")) {
    const notified = event.data.object;
    sessionFor(notified,env,order,original);
    check(id(notified.customer)===customer && id(notified.subscription)===subId && notified.amount_total===session.amount_total);
  }
  const email = norm(session.customer_details?.email);
  if (restoring) check(email && email===norm(order.customer_email) && email===norm(restoring.email) &&
    (original==="guest" || original.startsWith("guest:")) && (order.user_id===original || order.user_id===restoring.user_id));
  const promo = snap ? snap.promo : order.tier_id==="pro" ? env.STRIPE_PROMO_PRO_MONTHLY : null;
  const promoMatch = order.tier_id==="pro" && promo && session.discounts?.length===1 &&
    id(session.discounts[0].promotion_code)===promo && session.total_details?.amount_discount===cents-100;
  check(session.amount_subtotal===cents && (session.amount_total===cents && !snap?.promo || session.amount_total===100 && promoMatch));
  const sub = await read(env,"subscriptions",subId);
  metadata(sub.metadata,env,order,original);
  check(id(sub.customer)===customer && sub.status==="active" && !sub.items?.has_more && sub.items?.data?.length===1);
  const item = sub.items.data[0];
  const interval = t.period==="yearly" ? "year" : "month";
  check(same(id(item.price),price) && item.quantity===1 && item.price.unit_amount===cents && item.price.currency==="usd" &&
        item.price.recurring?.interval===interval && item.price.recurring.interval_count===1);
  const inv = await read(env,"invoices",id(sub.latest_invoice));
  const reason = inv.billing_reason, initial = reason==="subscription_create";
  check(initial || reason==="subscription_cycle");
  if(initial && session.invoice)check(id(session.invoice)===inv.id);
  if(event?.type==="invoice.paid") {
    const n=event.data.object;
    check(n.id===inv.id && n.amount_paid===inv.amount_paid && n.status==="paid" && id(n.customer)===customer && n.currency==="usd");
  }
  check(inv.status==="paid" && inv.paid!==false && inv.currency==="usd" && id(inv.customer)===customer &&
        id(inv.subscription||inv.parent?.subscription_details?.subscription)===subId &&
        inv.amount_paid===(initial?session.amount_total:cents) && !inv.paid_out_of_band);
  const end = (item.current_period_end??sub.current_period_end)*1000;
  const line=inv.lines?.data?.[0];
  check(!inv.lines?.has_more && inv.lines?.data?.length===1 && id(line.price||line.pricing?.price_details?.price)===price &&
        line.period?.end*1000===end && Number.isSafeInteger(end) && end>Date.now());
  const charge = await chargeFor(env,inv);
  return {snap,original,price,promo,charge,inv,customer,subId,email,end,session};
}
const receipt = (env,mark,type,now,clause,...params) => env.DB.prepare(
  "INSERT INTO shipsite_events_stripe (event_id,event_type,received_at,response) SELECT ?,?,?,CASE WHEN ("+
  clause+") THEN 'verified' ELSE NULL END ON CONFLICT(event_id) DO NOTHING"
).bind(mark,type,now,...params);

export async function settle(env,order,{event,restore}={}) {
  await ensureReceipts(env);
  const {snap,original,price,promo,charge,inv,customer,subId,email,end,session} = await verify(env,order,event,restore);
  const user = restore?.user_id || order.user_id;
  const guest = user==="guest";
  check(guest || user.startsWith("usr_") || /^guest:[0-9a-f]{64}$/.test(user));
  const now=Date.now(),stmt=q=>env.DB.prepare(q);
  const key=event?.id || (restore?"restore:":"return:")+inv.id;
  const cmd=[];
  if(!snap)cmd.push(stmt("INSERT INTO rm_receipt_checks (order_id,project,live,original_user,price,promo) VALUES(?,?,?,?,?,?) ON CONFLICT(order_id) DO NOTHING")
    .bind(order.id,env.SHIPSITE_PROJECT_ID,+mode(env),original,price,promo||null));
  cmd.push(
    stmt("INSERT INTO rm_receipts(invoice,order_id,sub,charge,customer,cents,paid_until) VALUES(?,?,?,?,?,?,?) ON CONFLICT(invoice) DO NOTHING")
      .bind(inv.id,order.id,subId,charge.id,customer,inv.amount_paid,end),
    stmt("UPDATE orders SET status='paid',user_id=?,stripe_customer_id=?,customer_email=?,amount_paid_usd=? WHERE id=? AND user_id=? AND tier_id=? AND currency='usd' AND stripe_session_id=? AND status IN ('pending','paid') AND EXISTS(SELECT 1 FROM rm_receipts WHERE invoice=? AND order_id=orders.id AND customer=? AND charge=? AND sub=? AND cents=? AND refunded=0)")
      .bind(user,customer,email||order.customer_email||null,session.amount_total/100,order.id,order.user_id,order.tier_id,session.id,inv.id,customer,charge.id,subId,inv.amount_paid)
  );
  if(restore && user!==order.user_id)cmd.push(stmt("UPDATE rm_receipt_checks SET claimed_by=? WHERE order_id=? AND original_user=? AND claimed_by IS NULL").bind(user,order.id,order.user_id));
  if(restore && user!==order.user_id && order.user_id!=="guest") cmd.push(
    stmt("DELETE FROM plans WHERE user_id=? AND order_id=? AND source='stripe_verified'").bind(order.user_id,order.id));
  if(!guest)cmd.push(
    stmt("INSERT INTO plans(user_id,tier_id,tier,batch_images_max,expires_at,source,order_id,created_at) SELECT ?,?,?,?,?,'stripe_verified',?,? FROM orders WHERE id=? AND status='paid' AND user_id=? ON CONFLICT(user_id) DO UPDATE SET tier_id=excluded.tier_id,tier=excluded.tier,batch_images_max=excluded.batch_images_max,expires_at=excluded.expires_at,source=excluded.source,order_id=excluded.order_id WHERE plans.expires_at<=? OR (plans.order_id=excluded.order_id AND plans.expires_at<=excluded.expires_at)")
      .bind(user,order.tier_id,order.tier,LIMITS[order.tier].batch_images_max,end,order.id,now,order.id,user,now));
  cmd.push(receipt(env,key,event?.type || (restore?"restore":"return"),now,
    "EXISTS(SELECT 1 FROM orders o JOIN rm_receipts r ON o.id=r.order_id JOIN rm_receipt_checks s ON s.order_id=o.id WHERE o.id=? AND o.status='paid' AND o.user_id=? AND r.invoice=? AND r.charge=? AND r.sub=? AND r.customer=? AND r.cents=? AND r.paid_until=? AND r.refunded=0 AND s.project=? AND s.live=? AND s.original_user=? AND s.price=? AND coalesce(s.claimed_by,s.original_user)=o.user_id)"+
    (guest?"":" AND EXISTS(SELECT 1 FROM plans WHERE user_id=? AND order_id=? AND source='stripe_verified' AND tier_id=? AND expires_at=?)"),
    order.id,user,inv.id,charge.id,subId,customer,inv.amount_paid,end,env.SHIPSITE_PROJECT_ID,+mode(env),original,price,...(guest?[]:[user,order.id,order.tier_id,end])));
  await tx(env,cmd);
  return {received:true,granted:!guest,tier:order.tier};
}

async function revoke(env,event,sub,cents,charge,customer) {
  const row = await env.DB.prepare(
    "SELECT r.*, o.user_id FROM rm_receipts r JOIN orders o ON o.id=r.order_id JOIN rm_receipt_checks c ON c.order_id=o.id WHERE c.live=? AND c.project=? AND " +
    (charge?"r.charge=?":"r.sub=? ORDER BY r.paid_until DESC LIMIT 1")
  ).bind(+mode(env),env.SHIPSITE_PROJECT_ID,charge||sub).first();
  if(!row) return {received:true,unmatched:true};
  check(same(customer,row.customer) && (!charge||cents===row.cents));
  const now=Date.now(),stmt=q=>env.DB.prepare(q);
  const clauses = charge?"invoice=?":"sub=?";
  const k=charge||sub;
  await tx(env,[
    stmt("UPDATE rm_receipts SET refunded=1 WHERE "+clauses).bind(charge?row.invoice:k),
    stmt("UPDATE orders SET status=? WHERE id=? AND user_id=? AND NOT EXISTS (SELECT 1 FROM rm_receipts WHERE order_id=? AND refunded=0 AND paid_until>?)")
      .bind(charge?"refunded":"canceled",row.order_id,row.user_id,row.order_id,now),
    stmt("DELETE FROM plans WHERE user_id=? AND order_id=? AND source='stripe_verified' AND expires_at<=? AND NOT EXISTS (SELECT 1 FROM rm_receipts WHERE order_id=? AND refunded=0 AND paid_until>=plans.expires_at)")
      .bind(row.user_id,row.order_id,row.paid_until,row.order_id),
    receipt(env,event.id,event.type,now,"EXISTS(SELECT 1 FROM rm_receipts WHERE invoice=? AND refunded=1) AND NOT EXISTS (SELECT 1 FROM plans WHERE order_id=? AND source='stripe_verified' AND expires_at<=?)",row.invoice,row.order_id,row.paid_until)
  ]);
  return {received:true};
}
export async function fulfillStripeEvent(event,env) {
  const kind=event?.type,obj=event?.data?.object;
  check(event?.livemode===mode(env) && obj && /^evt_[a-zA-Z0-9]+$/.test(event.id));
  if(obj.livemode!==undefined) check(obj.livemode===event.livemode);
  if(obj.metadata?.shipsite_project_id && obj.metadata.shipsite_project_id!==env.SHIPSITE_PROJECT_ID) return {received:true,foreign:true};
  await ensureReceipts(env);
  if(await env.DB.prepare("SELECT event_id FROM shipsite_events_stripe WHERE event_id=? AND response='verified'").bind(event.id).first())
    return {received:true,duplicate:true};
  if(kind==="charge.refunded"||kind==="refund.created"||kind==="refund.updated") {
    const ch=kind==="charge.refunded"?obj:await read(env,"charges",id(obj.charge));
    if(!ch.refunded || ch.amount_refunded<ch.amount)return {received:true};
    check(ch.currency==="usd" && ch.paid===true && ch.amount_refunded===ch.amount && ch.amount>0 && !!ch.id);
    return revoke(env,event,null,ch.amount,ch.id,id(ch.customer));
  }
  if(kind==="customer.subscription.deleted") {
    check(obj.id && obj.status==="canceled");
    return revoke(env,event,obj.id,null,null,id(obj.customer));
  }
  if(kind==="checkout.session.completed"||kind==="checkout.session.async_payment_succeeded") {
    if(obj.payment_status!=="paid")return {received:true,pending:true};
    return settle(env,await byId(env,obj.metadata?.order_id||""),{event});
  }
  if(kind==="invoice.paid"&&["subscription_create","subscription_cycle"].includes(obj.billing_reason)){
    const sub=await read(env,"subscriptions",id(obj.subscription||obj.parent?.subscription_details?.subscription));
    if(sub.metadata?.shipsite_project_id!==env.SHIPSITE_PROJECT_ID)return {received:true,foreign:true};
    if(id(sub.latest_invoice)!==obj.id)return {received:true,stale:true};
    return settle(env,await byId(env,sub.metadata.order_id),{event});
  }
  return {received:true,ignored:true};
}
