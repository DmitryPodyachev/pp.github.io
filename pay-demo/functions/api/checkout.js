// POST /api/checkout (form: item=<code>) -> creates an order in KV and auto-submits the LiqPay form.
import { CATALOG, CHECKOUT_URL, config, encodeData, sign, putOrder, esc } from '../../lib/liqpay.js';

export async function onRequestPost({ request, env }) {
  const cfg = config(env);
  if (cfg.error) return new Response(cfg.error, { status: 503 });

  const form = await request.formData();
  const code = String(form.get('item') || '');
  const item = CATALOG[code];
  if (!item) return new Response('Unknown item', { status: 400 });

  const origin = new URL(request.url).origin;
  const id = 'demo-' + Date.now() + '-' + crypto.randomUUID().slice(0, 8);
  const order = { id, item: code, name: item.name, amount: item.amount, currency: item.currency, status: 'created', created: new Date().toISOString(), history: [] };
  await putOrder(env, order);

  const params = {
    version: cfg.version,
    public_key: cfg.pub,
    action: 'pay',
    amount: item.amount,
    currency: item.currency,
    description: item.name + ' #' + id,
    order_id: id,
    language: 'uk',
    result_url: `${origin}/result?order=${encodeURIComponent(id)}`,
    server_url: `${origin}/api/callback`,
  };
  const data = encodeData(params);
  const signature = await sign(cfg.priv, data, cfg.algo);
  console.log('checkout', id, code, item.amount, item.currency);

  const html = `<!doctype html><meta charset="utf-8"><title>LiqPay…</title>
<body onload="document.forms[0].submit()" style="font-family:sans-serif;padding:2em">
<form method="POST" action="${CHECKOUT_URL}" accept-charset="utf-8">
<input type="hidden" name="data" value="${esc(data)}">
<input type="hidden" name="signature" value="${esc(signature)}">
<p>Переходимо на LiqPay… Замовлення ${esc(id)}</p>
<button type="submit">Перейти до оплати</button>
</form></body>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
