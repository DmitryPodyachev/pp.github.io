# pay-demo — LiqPay sandbox on Cloudflare Pages Functions

Учебный стенд приёма оплаты. https://pay.goldberg.pp.ua (= https://pay-demo-9sh.pages.dev) (проект Pages `pay-demo`, аккаунт goldberg, KV `pay-demo-orders`).

## Поток
1. `public/index.html` — товары; форма шлёт только код товара (цены в `lib/liqpay.js`, CATALOG).
2. `POST /api/checkout` — заказ в KV (`order:<id>`, TTL 30 дней), `data`/`signature`, автосабмит на `https://www.liqpay.ua/api/3/checkout`.
3. `POST /api/callback` (server_url) — проверка подписи (SHA1 или SHA3-256), суммы и валюты, запись статуса.
   Статусы не откатываются с финального на промежуточный (callback-и могут прийти не по порядку).
4. `/result?order=<id>` опрашивает `GET /api/order`; если callback ещё не пришёл — сервер спрашивает LiqPay (`action=status`).
5. `GET /api/orders` — последние заказы, Basic Auth из `ADMIN_AUTH` (если секрет не задан — 404).

## Секреты (Pages → pay-demo → Settings → Variables and Secrets, тип Secret)
- `LIQPAY_PUBLIC_KEY`, `LIQPAY_PRIVATE_KEY` — sandbox-ключи (`sandbox_...`) из кабинета LiqPay. Боевые ключи отклоняются, пока не задан `ALLOW_LIVE=1`.
- опционально: `ADMIN_AUTH` = `login:pass`, `LIQPAY_SIGN=sha3`, `LIQPAY_VERSION` (по умолчанию 3).
После изменения секретов — новый деплой.

## Тестовые карты
`4242424242424242` успех, `4000000000003063` успех с 3DS, `4000000000000002` отказ (limit); CVV любой, срок в будущем.

## Деплой
```bash
export CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=<account id>
npx -y wrangler@3.114.0 pages deploy --project-name pay-demo --branch main
npx -y wrangler@3.114.0 pages deployment tail --project-name pay-demo   # логи callback-ов
```
Локально: `npx -y wrangler@3.114.0 pages dev public --kv PAY_KV --binding LIQPAY_PUBLIC_KEY=sandbox_x --binding LIQPAY_PRIVATE_KEY=sandbox_y`
(LiqPay не достучится до localhost — callback-и в локальном режиме имитировать curl-ом.)

## Проверено
2026-12-05: sandbox-оплата картой 4242… → callback (подпись SHA1) → статус success.
