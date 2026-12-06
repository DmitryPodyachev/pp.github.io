const APP = 'https://dmitrypodyachev.github.io/mobile_v8/';
// /r/<code>?min=30 (или ?end=15:30) → звонок с таймером встречи
export function onRequestGet({ params, request }) {
  const code = String(params.code || '').toLowerCase();
  if (!/^[a-z0-9]{3,16}$/.test(code)) return new Response('Bad room code', { status: 400 });
  const qs = new URL(request.url).searchParams;
  let extra = '';
  const min = qs.get('min');
  if (min && /^\d{1,3}$/.test(min)) extra += '&min=' + min;
  const end = qs.get('end');
  if (end && /^[0-9T:.\-+Z]{1,32}$/.test(end)) extra += '&end=' + encodeURIComponent(end);
  return Response.redirect(APP + '?room=' + code + extra, 302);
}
