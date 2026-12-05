// GET /api/orders - last orders (Basic Auth from secret ADMIN_AUTH = "login:pass"; 404 if not set).
import { same, json } from '../../lib/liqpay.js';

export async function onRequestGet({ request, env }) {
  if (!env.ADMIN_AUTH) return new Response('Not found', { status: 404 });
  const h = request.headers.get('authorization') || '';
  const given = h.startsWith('Basic ') ? atob(h.slice(6)) : '';
  if (!same(given, env.ADMIN_AUTH)) {
    return new Response('Auth required', { status: 401, headers: { 'www-authenticate': 'Basic realm="pay-demo admin"' } });
  }
  const list = await env.PAY_KV.list({ prefix: 'order:', limit: 1000 });
  const rows = list.keys.map((k) => ({ id: k.name.slice(6), ...k.metadata })).sort((a, b) => (b.created || '').localeCompare(a.created || ''));
  return json(rows.slice(0, 100));
}
