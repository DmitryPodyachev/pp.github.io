// GET /api/lpstatus?id=... - raw LiqPay "status" answer for an order (admin only, for learning/debugging).
import { adminGuard, config, fetchStatus, json } from '../../lib/liqpay.js';

export async function onRequestGet({ request, env }) {
  const deny = adminGuard(request, env);
  if (deny) return deny;
  const cfg = config(env);
  if (cfg.error) return json({ error: cfg.error }, 503);
  const id = new URL(request.url).searchParams.get('id') || '';
  const r = await fetchStatus(cfg, id);
  // keep it short: no card / sender details
  const keep = ['result', 'status', 'action', 'payment_id', 'order_id', 'amount', 'currency', 'err_code', 'err_description', 'is_3ds', 'paytype', 'create_date', 'end_date', 'refund_amount', 'version'];
  return json(Object.fromEntries(Object.entries(r).filter(([k]) => keep.includes(k))));
}
