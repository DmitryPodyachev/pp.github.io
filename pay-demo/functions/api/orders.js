// GET /api/orders - last orders for /admin (Basic Auth ADMIN_AUTH; 404 if the secret is not set).
import { adminGuard, json } from '../../lib/liqpay.js';

export async function onRequestGet({ request, env }) {
  const deny = adminGuard(request, env);
  if (deny) return deny;
  const list = await env.PAY_KV.list({ prefix: 'order:', limit: 1000 });
  const rows = list.keys.map((k) => ({ id: k.name.slice(6), ...k.metadata })).sort((a, b) => (b.created || '').localeCompare(a.created || ''));
  return json(rows.slice(0, 200));
}
