# UNCLE MJ DIGITAL LAB — Production Upgrade Track

This branch is a safe upgrade track based on the existing `main` branch. The original `index.html` is a 144 KB single-file SPA; it is preserved intact pending a staged refactor and regression test plan.

## Brand configuration
- UNCLE MJ DIGITAL LAB — Build • Automate • Grow
- Email: lilmjk0fficial@gmail.com (zero in 0fficial)
- Zimbabwe: +263 780 833 935
- UK: +44 7349 704822
- Telegram: http://t.me/UNCLEMJbot
- WhatsApp Channel: https://chat.whatsapp.com/Lx4CyAh9Q5zFA5z2S48vjO?s=cl&p=a&iam=2

## Current repository audit (main at 2027-01-01)
- Only one tracked source file exists: `index.html`.
- The page contains a broad front-end catalogue, SPA view switching, cart UI, simulated account flow, simulated MOREAI responses, canvas globe, FAQ and legal copy.
- The account flow is client-side simulation, not Google OAuth or secure username/password authentication.
- Order/inquiry flows do not persist to a server-side database or create admin records.
- Checkout UI is not a verified Paynow/payment integration. Do not represent client-side state as payment confirmation.
- AI chat is canned browser-side text, not a Gemini backend proxy and not synchronized with a live catalogue.
- No actual admin command center, authenticated authorization boundary, client dashboard API, durable order tracker, CMS API, webhook processing, or server-side secrets integration is present in the repository.
- No video assets are tracked in the repository. Uploaded reference videos must be copied into a controlled static asset location (or Cloudflare Stream/R2) before the hero can reference them.
- No package manifest, build/test scripts, automated tests, server functions, database migrations, or deployment config are tracked.

## Security and production requirements
1. Build server-side endpoints before enabling account, order, payment, admin, or AI claims.
2. Verify Google OAuth tokens server-side; never trust a browser-supplied email or role for admin access.
3. Store Paynow and Gemini credentials as encrypted Cloudflare environment secrets. Never put secret values in HTML, JavaScript, git history, or build-time public variables.
4. Verify Paynow callbacks/signatures server-side and make webhook handling idempotent. A browser redirect is not proof of payment.
5. Persist orders and milestone events transactionally; derive balances from server-side order totals and recorded payments.
6. Treat virtual-number ordering as an availability/fulfilment request until a real supplier API and lawful-use review are connected.
7. Use server-side catalogue data as the single source of truth for public pages, checkout and AI context.
8. Add rate limiting, input validation, CSRF/origin protections where applicable, audit logs, backups, and least-privilege admin authorization.

## Cloudflare deployment
Target project slug: `uncjemjlabs` (Cloudflare Pages project names must be lowercase alphanumeric/hyphens).
Target URL: `https://uncjemjlabs.pages.dev`.
The Pages project did not exist in the connected Cloudflare account at the time of the initial check. Create it and connect this GitHub repository's `main` branch after a production build and smoke tests pass. Do not point production traffic at an untested branch.

## Environment
See `.env.example`. Real values are intentionally absent.
