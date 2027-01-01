## Cloudflare custom domain

The production Pages project is `uncjemjlabs` and the custom domain configured for it is `unclemjlabs.com` (with `www.unclemjlabs.com`). The Cloudflare Free zone is waiting for the registrar nameserver delegation before domain validation and certificate issuance complete. The Pages project `SITE_URL` production and preview settings point to `https://unclemjlabs.com`.

# UNCLE MJ DIGITAL LAB — Production Upgrade

Brand: **UNCLE MJ DIGITAL LAB — Build • Automate • Grow**

Official contacts:
- Email: lilmjk0fficial@gmail.com (digit zero in 0fficial)
- Zimbabwe: +263 780 833 935
- UK: +44 7349 704822
- Telegram: http://t.me/UNCLEMJbot
- WhatsApp Channel: https://chat.whatsapp.com/Lx4CyAh9Q5zFA5z2S48vjO?s=cl&p=a&iam=2

## Freehostia Chocolate deployment (current migration target)

The repository now contains a PHP 8 / MySQL implementation for Freehostia Chocolate:
- `api/index.php`: single PHP API controller for orders, customer sessions, OAuth, catalogue, admin, ads, Gemini and Paynow.
- `database.sql`: MySQL schema and seed data for the 24 catalogue services.
- `config.sample.php`: copy to `config.php`, then add private database and provider credentials.
- `.htaccess`: Apache routes for `/api/*`, `/admin`, `/orders`, `/system`; protects the private config and SQL file.
- `FREEHOSTIA-DEPLOY.md`: deployment procedure, DNS nameservers, Google OAuth callback and smoke tests.

Upload the existing root HTML/SVG files plus `.htaccess`, `api/index.php`, `database.sql` (for import), and `config.php` (private configuration) to the domain's Freehostia document root. Do not upload the obsolete `functions/` or `migrations/` folders for the PHP host. The old files are retained in Git history for reference.

Freehostia Chocolate publishes 250 MB disk, 6 GB monthly transfer and one MySQL database with 10 MB storage. The video is delivered from Cloudinary and is not stored on the hosting quota. Confirm PHP 8.x, PDO MySQL and Apache mod_rewrite in the hosting panel before launch.

**The actual account-side deployment is not completed by a repository commit.** It requires creating the MySQL database in the Freehostia control panel, uploading the web files to the assigned document root, filling in `config.php` with the panel's exact database host/name/user/password, enabling HTTPS, and changing domain nameservers at the registrar. Do not put private secrets into Git or chat. See `FREEHOSTIA-DEPLOY.md` for the required values and safe order of operations.

## Project layout
- `index.html`: existing customer storefront and application interface (preserved and connected to server APIs).
- `functions/api/`: Cloudflare Pages Functions endpoints.
- `functions/_lib/`: shared data, auth, validation and payment helpers.
- `migrations/`: D1 schema changes.
- `admin.html`: authenticated business admin interface.
- `track.html`: public order milestone tracker.
- `status.html`: live integration configuration status.
- `credits.html`: brand colophon.
- `favicon.svg`: original MJ monogram asset.

## Implemented backend
- D1 schema for users, sessions, catalogue, orders, milestones, payments, inquiries, promotions, content and audit events.
- Server-side catalogue pricing, order creation, bundle discounts, 50% deposit / 50% completion calculation and 100% upfront classification for fixed items.
- Guest order creation, order-code tracking, logged-in order history.
- Google OAuth start/callback, username + PBKDF2 password onboarding, secure HTTP-only session cookie and admin role based on the configured `ADMIN_EMAIL`.
- Admin catalogue CRUD, order milestone scheduling, client/inquiry views, KPI metrics, promotion CMS and FAQ/legal content editing.
- Gemini business assistant endpoint which receives the live catalogue and current policies on every request; business-only topic guard and per-IP rate limit.
- Paynow signed initiation and signed status/callback verification. Payment records are only marked paid after a valid, matching provider response.
- Secure response headers, branded 404, public tracker and status page.

## Configure Cloudflare Pages
Set the production and preview environment:
- Bind D1 database as `DB` to database `unclemj-digital-lab-db`.
- Plain-text variables: `SITE_URL`, `ADMIN_EMAIL`, `PAYNOW_MODE`.
- Encrypted secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GEMINI_API_KEY`, `PAYNOW_INTEGRATION_ID`, `PAYNOW_INTEGRATION_KEY`, `PAYNOW_MERCHANT_EMAIL`.
- Optional `HERO_VIDEO_URL` must point to a real HTTPS asset on a controlled media host. Optional `GEMINI_MODEL` defaults to `gemini-3.8-flash`.

The OAuth callback URL to register at Google is:
`https://uncjemjlabs.pages.dev/api/auth/google/callback`

Configure the Paynow result URL as:
`https://uncjemjlabs.pages.dev/api/payments/paynow/callback`

`.env.example` contains variable names only. Never commit real secrets.

## Current external configuration requirements
Google OAuth, Gemini and Paynow credentials were not present in the connected Cloudflare account during the implementation. Their endpoints fail closed and report an explicit unconfigured state until their credentials are installed. Do not represent payments as complete unless a provider signature and amount are verified.

Cloudflare Stream is not enabled on the connected account, so the uploaded MP4 files have not been published to a video host. The hero uses its branded visual fallback until `HERO_VIDEO_URL` is configured. Uploaded MP4 files are local conversation assets and are not in this repository.

## Important production scope notes
The upgrade provides the core server-backed storefront, order handling, identity, administration and integration routes. It does not fabricate supplier-side virtual-number inventory, card gateway availability, wallets/crypto addresses, remittance settlement, live WhatsApp/Telegram outbound messaging, custom file-upload storage, or service-specific requirement forms where no provider or implementation credentials are available. Those should remain request/quote flows until the corresponding supplier/payment interfaces are configured and tested.

## Deployment target
- Pages project: `uncjemjlabs`
- URL: `https://uncjemjlabs.pages.dev`
- Git repository: `juniorkaruma676-arch/Unclemj-digital-lab`
- Production branch: `main`

Deploy only after the branch is reviewed and the Pages build and API health checks pass.
