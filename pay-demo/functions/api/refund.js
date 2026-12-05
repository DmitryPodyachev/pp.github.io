// POST /api/refund {id, amount?} - refund via LiqPay API (admin only). Without amount: the rest of the paid sum.
import { adminGuard, config, getOrder, putOrder, refund, PAID, json } from '../../lib/liqpay.js';

export async function onRequestPost({ request, env }) {
  const deny = adminGuard(request, env);
  if (deny) return deny;
  const cfg = config(env);
  if (cfg.error) return json({ error: cfg.error }, 503);

  const body = await request.json().catch(() => ({}));
  const order = await getOrder(env, String(body.id || ''));
  if (!order) return json({ error: 'order not found' }, 404);
  if (!PAID.has(order.status)) return json({ error: `order is ${order.status}, only paid orders can be refunded` }, 409);

  const left = Math.round((order.amount - (order.refunded || 0)) * 100) / 100;
  const amount = body.amount === undefined || body.amount === '' ? left : Math.round(Number(body.amount) * 100) / 100;
  if (!(amount > 0) || amount > left) return json({ error: `amount must be > 0 and <= ${left}` }, 400);

  let r;
  try {
    r = await refund(cfg, order.id, amount);
  } catch (e) {
    return json({ error: 'LiqPay request failed: ' + e.message }, 500);
  }
  console.log('refund', order.id, amount, r.result, r.status, r.err_code || '');
  const entry = { ts: new Date().toISOString(), source: 'refund-api', status: r.status || r.result, payment_id: r.payment_id, err_code: r.err_code, err_description: r.err_description, amount };
  order.history = (order.history || []).concat(entry).slice(-20);
  if (r.result === 'ok' && r.status !== 'error' && r.status !== 'failure') {
    order.refunded = Math.round(((order.refunded || 0) + amount) * 100) / 100;
    if (order.refunded >= order.amount) order.status = 'reversed';
  }
  order.updated = entry.ts;
  await putOrder(env, order);
  return json({ ok: r.result === 'ok', liqpay: { result: r.result, status: r.status, err_code: r.err_code, err_description: r.err_description, wait_amount: r.wait_amount }, order: { id: order.id, status: order.status, refunded: order.refunded || 0, amount: order.amount } });  // 200 even on LiqPay error: Cloudflare replaces 502 bodies
}
