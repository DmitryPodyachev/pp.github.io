// /admin page: same Basic Auth as the admin API.
import { adminGuard } from '../../lib/liqpay.js';

export async function onRequest({ request, env, next }) {
  const deny = adminGuard(request, env);
  if (deny) return deny;
  const res = await next();
  const out = new Response(res.body, res);
  out.headers.set('cache-control', 'no-store');
  return out;
}
