// GET /api/order?id=... -> order status for result.html.
// If the callback has not come yet, asks LiqPay directly (action=status) and stores the answer.
import { config, getOrder, putOrder, applyPayment, fetchStatus, FINAL, json } from '../../lib/liqpay.js';

export async function onRequestGet({ request, env }) {
  const id = new URL(request.url).searchParams.get('id') || '';
  const order = await getOrder(env, id);
  if (!order) return json({ error: 'not found' }, 404);

  const cfg = config(env);
  if (!cfg.error && !FINAL.has(order.status) && Date.now() - Date.parse(order.created) > 5000) {
    try {
      const p = await fetchStatus(cfg, id);
      if (p.payment_id && p.status && p.status !== order.status) {  // no payment_id = buyer has not paid yet
        applyPayment(order, p, 'status-api');
        await putOrder(env, order);
      }
    } catch (e) {
      console.log('status api failed', e.message);
    }
  }
  const { history, ...pub } = order;
  return json({ ...pub, history: history.map(({ ts, source, status, err_code }) => ({ ts, source, status, err_code })) });
}
