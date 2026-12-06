// LiqPay helpers: data = base64(JSON), signature = base64(hash(private + data + private)).
// The docs show the hash both as SHA1 (code samples, SDKs) and SHA3-256 (text):
// we sign with LIQPAY_SIGN (sha1 by default) and accept either on callbacks.
import { sha3_256 } from './sha3.js';

export const CHECKOUT_URL = 'https://www.liqpay.ua/api/3/checkout';
export const API_URL = 'https://www.liqpay.ua/api/request';

// Prices live on the server: the browser only sends the item code.
export const CATALOG = {
  coffee: { name: 'Кава (тестовий товар)', amount: 1, currency: 'UAH' },
  book: { name: 'Книга (тестовий товар)', amount: 25.5, currency: 'UAH' },
};
// Донати в євро: don5 … don100
for (const a of [5, 10, 15, 20, 50, 100]) CATALOG['don' + a] = { name: `Донат ${a} EUR`, amount: a, currency: 'EUR' };

export const FINAL = new Set(['success', 'sandbox', 'failure', 'error', 'reversed']);
export const PAID = new Set(['success', 'sandbox']);

const enc = new TextEncoder();

function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

export function encodeData(obj) {
  return b64(enc.encode(JSON.stringify(obj)));
}

export function decodeData(data) {
  const bin = atob(data);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

export async function sign(priv, data, algo = 'sha1') {
  const input = enc.encode(priv + data + priv);
  if (algo === 'sha3') return b64(sha3_256(input));
  return b64(new Uint8Array(await crypto.subtle.digest('SHA-1', input)));
}

// Constant-time string comparison.
export function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

// Returns 'sha1' | 'sha3' if the signature is valid, otherwise null.
export async function verify(priv, data, signature) {
  for (const algo of ['sha1', 'sha3']) {
    if (same(await sign(priv, data, algo), signature)) return algo;
  }
  return null;
}

// Config from Pages secrets. Live (non-sandbox) keys are refused unless ALLOW_LIVE=1.
export function config(env) {
  const pub = env.LIQPAY_PUBLIC_KEY, priv = env.LIQPAY_PRIVATE_KEY;
  if (!pub || !priv) return { error: 'LiqPay keys are not set (LIQPAY_PUBLIC_KEY, LIQPAY_PRIVATE_KEY)' };
  const sandbox = pub.startsWith('sandbox_');
  if (!sandbox && env.ALLOW_LIVE !== '1') return { error: 'Live LiqPay keys are refused: set ALLOW_LIVE=1 to accept real payments' };
  return { pub, priv, sandbox, algo: env.LIQPAY_SIGN === 'sha3' ? 'sha3' : 'sha1', version: Number(env.LIQPAY_VERSION || 3) };
}

// Server-to-server request to LiqPay (/api/request): status, refund, ...
export async function apiRequest(cfg, params) {
  const data = encodeData({ version: cfg.version, public_key: cfg.pub, ...params });
  const body = new URLSearchParams({ data, signature: await sign(cfg.priv, data, cfg.algo) }).toString();
  const r = await fetch(API_URL, { method: 'POST', body, redirect: 'manual', headers: {
    'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'pay-demo/1.0', accept: '*/*',
    // Cloudflare adds X-Forwarded-For with its IPv6 egress address; LiqPay answers "Bad request" (err_request)
    // when the first X-Forwarded-For entry is IPv6. An IPv4 first entry makes it parse the request normally.
    'x-forwarded-for': '127.0.0.1',
  } });
  if (r.status >= 300 && r.status < 400) return { result: 'error', status: 'error', err_code: 'redirect_' + r.status, err_description: r.headers.get('location') || '' };
  const text = await r.text();
  try { return JSON.parse(text); } catch (e) { return { result: 'error', status: 'error', err_code: 'http_' + r.status, err_description: text.slice(0, 200) }; }
}

// Status request (used when the callback has not arrived yet).
export function fetchStatus(cfg, orderId) {
  return apiRequest(cfg, { action: 'status', order_id: orderId });
}

// Refund (full or partial). LiqPay answers {result: ok|error, status: reversed|..., err_code, err_description}.
export function refund(cfg, orderId, amount) {
  return apiRequest(cfg, { action: 'refund', order_id: orderId, amount });
}

// Basic Auth against ADMIN_AUTH ("login:pass"). Returns null if allowed, otherwise a Response.
export function adminGuard(request, env) {
  if (!env.ADMIN_AUTH) return new Response('Not found', { status: 404 });
  const h = request.headers.get('authorization') || '';
  let given = '';
  try { given = h.startsWith('Basic ') ? atob(h.slice(6)) : ''; } catch (e) { given = ''; }
  if (!same(given, env.ADMIN_AUTH)) {
    return new Response('Auth required', { status: 401, headers: { 'www-authenticate': 'Basic realm="pay-demo admin", charset="UTF-8"', 'cache-control': 'no-store' } });
  }
  // POST only from our own pages (Basic Auth is sent by the browser automatically: protect against CSRF).
  if (request.method !== 'GET') {
    const origin = request.headers.get('origin');
    if (origin !== new URL(request.url).origin) return new Response('Bad origin', { status: 403 });
  }
  return null;
}

export const ORDER_TTL = 30 * 24 * 3600;

export async function getOrder(env, id) {
  return env.PAY_KV.get('order:' + id, 'json');
}

export async function putOrder(env, order) {
  await env.PAY_KV.put('order:' + order.id, JSON.stringify(order), {
    expirationTtl: ORDER_TTL,
    metadata: { status: order.status, amount: order.amount, currency: order.currency, item: order.item, created: order.created, payment_id: order.payment_id, refunded: order.refunded },
  });
}

// Apply a LiqPay payment object to the order; checks amount/currency against what we asked for.
export function applyPayment(order, p, source) {
  const entry = { ts: new Date().toISOString(), source, status: p.status, payment_id: p.payment_id, err_code: p.err_code, err_description: p.err_description };
  order.history = (order.history || []).concat(entry).slice(-20);
  if (PAID.has(p.status) && (Number(p.amount) !== order.amount || p.currency !== order.currency)) {
    order.status = 'mismatch';
    entry.note = `paid ${p.amount} ${p.currency}, expected ${order.amount} ${order.currency}`;
    return order;
  }
  // Callbacks may come out of order: never go back from a final status (or mismatch) to an intermediate one.
  const locked = order.status === 'mismatch' || (FINAL.has(order.status) && !FINAL.has(p.status));
  if (p.status && !locked) order.status = p.status;
  if (p.payment_id) order.payment_id = p.payment_id;
  order.updated = entry.ts;
  return order;
}

export function json(obj, status = 200) {
  return new Response(JSON.stringify(obj, null, 2), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
