# Heaven Reptiles — free-host migration (Netlify), prep 2026-12-14

Personal Vercel team `atim` is paused until 13 Jan 2027; no paid plan.
Target: Netlify Free (300 credits/month hard cap: production deploy = 15,
bandwidth = 20/GB, requests = 2/10k, compute = 10/GB-hour).
Budget rule: ONE production deploy per day max (daily blog) = ~450 credits
if done daily — TOO MUCH. Pause the daily blog deploy or batch blog posts
to at most ~2 production deploys/week while on Netlify Free, and keep
traffic/images lean. Branch/deploy previews cost 0 credits: test there.

## Env vars to set in Netlify (names only — values from Vercel env /
## Neon / Resend / Cloudflare Turnstile / Upstash dashboards, via secure flow)
Required: DATABASE_URL, NEON_AUTH_BASE_URL, NEON_AUTH_COOKIE_SECRET,
CART_COOKIE_SECRET, CRON_SECRET, REVALIDATE_SECRET, RESEND_API_KEY,
EMAIL_FROM, ORDER_FROM_EMAIL, ORDER_REPLY_TO_EMAIL,
ORDER_NOTIFICATION_EMAIL, CONTACT_INBOX_EMAIL,
NEXT_PUBLIC_SITE_URL (=https://www.heavenreptiles.shop, build-time),
NEXT_PUBLIC_TURNSTILE_SITE_KEY (build-time), TURNSTILE_SECRET_KEY,
AWS_ENDPOINT_URL_S3, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
Optional: UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN
(postgres rate-limiter fallback exists), DATABASE_URL_UNPOOLED
(migrations only, not runtime). Not needed: PEXELS/UNSPLASH (scripts),
E2E_* (tests), VERCEL_* (auto on Vercel only).
Regenerable instead of copying: CRON_SECRET, REVALIDATE_SECRET,
CART_COOKIE_SECRET (changing it invalidates guest carts),
NEON_AUTH_COOKIE_SECRET (changing it logs everyone out),
RESEND_API_KEY (new key in Resend), TURNSTILE_SECRET_KEY (rotate in
Cloudflare; also add heavenreptiles.shop hostnames there if not present).
Must copy from source dashboards: DATABASE_URL / NEON_AUTH_BASE_URL /
AWS_* (Neon console), UPSTASH_* (Upstash console).
Also: Neon Auth trusted origins / redirect URLs must include
https://www.heavenreptiles.shop (and the netlify.app preview URL for tests).
GitHub Actions sync-products uses SITE_URL secret -> repoint to the
Netlify/custom-domain URL so /api/revalidate hits the live site.

## Known risks to verify on a branch deploy (0 credits) before DNS
- src/proxy.ts China block reads x-vercel-ip-country (absent on Netlify):
  geo-block silently off until rewritten for Netlify geo.
- src/lib/db/pool.ts imports @vercel/functions attachDatabasePool:
  verify it no-ops cleanly off Vercel (admin/checkout smoke test).
- Next 16.4.6 + Netlify Next.js Runtime: check build log + ISR revalidate.
- Neon free quota was already exceeded once (anole price): DB errors are
  a Neon limit, not a Netlify one.

## DNS (zone currently in paused Vercel DNS; edit there if accessible,
## otherwise move nameservers at registrar to a free DNS host and
## recreate ALL records below)
Change only: apex A -> 75.2.60.5 (single A, delete other apex A/AAAA),
www CNAME -> <site>.netlify.app. Primary domain: www.
Preserve untouched: MX 10 mx.zoho.com / 20 mx2.zoho.com / 50 mx3.zoho.com,
TXT SPF + zoho-verification + google-site-verification,
_dmarc TXT, zmail._domainkey TXT (Zoho DKIM).
Then Netlify Domain management -> verify -> HTTPS certificate.
