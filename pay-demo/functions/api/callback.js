// POST /api/callback - LiqPay server_url. Form fields: data (base64 JSON), signature.
import { config, verify, decodeData, getOrder, putOrder, applyPayment } from '../../lib/liqpay.js';

export async function onRequestPost({ request, env }) {
  const cfg = config(env);
  if (cfg.error) return new Response(cfg.error, { status: 503 });

  const form = await request.formData();
  const data = String(form.get('data') || ''), signature = String(form.get('signature') || '');
  const algo = await verify(cfg.priv, data, signature);
  if (!algo) {
    console.log('callback: bad signature');
    return new Response('bad signature', { status: 403 });
  }
  const p = decodeData(data);
  console.log('callback', algo, p.order_id, p.status, p.amount, p.currency, p.err_code || '');

  const order = await getOrder(env, p.order_id);
  if (!order) return new Response('unknown order', { status: 404 });
  applyPayment(order, p, 'callback/' + algo);
  await putOrder(env, order);
  return new Response('ok');
}
