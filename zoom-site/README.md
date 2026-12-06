# zoom.goldberg.pp.ua — запись на встречу + видеозвонок

Cloudflare Pages `zoom-goldberg` (аккаунт goldberg), статический `public/index.html`, языки de/en/ru/uk.
- Запись: inline-embed cal.com (`dmytro-podiatschev-xvsnlm/30min` и `/15min`), как кнопка «Termin buchen» на 2027.pp.ua.
- Короткая ссылка на комнату: https://zoom.goldberg.pp.ua/r/<код> (functions/r/[code].js, код a-z0-9 3–16) – для Location в cal.com.
- Таймер встречи: `/r/<код>?min=30` (или `?end=15:30` / ISO) передаётся в звонок – полоса оставшегося времени, предупреждение за 5 мин, «сверх времени» после конца.
- Звонок: кнопка открывает PWA https://dmitrypodyachev.github.io/mobile_v8/?room=<код> (тот же, что vc.goldberg.pp.ua);
  поле «код комнаты» — войти в существующую; `?room=<код>` в URL сайта подставляет код.

Деплой: `npx -y wrangler@3.114.0 pages deploy --project-name zoom-goldberg --branch main` (CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID).
