// /r/<room code> -> the call app (same as vc.goldberg.pp.ua). Code: a-z0-9, 3-16 chars (as in the app).
const APP = 'https://dmitrypodyachev.github.io/mobile_v8/';
export function onRequestGet({ params }) {
  const code = String(params.code || '').toLowerCase();
  if (!/^[a-z0-9]{3,16}$/.test(code)) return new Response('Bad room code', { status: 400 });
  return Response.redirect(APP + '?room=' + code, 302);
}
