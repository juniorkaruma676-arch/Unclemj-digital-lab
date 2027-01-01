# UNCLE MJ DIGITAL LAB — Freehostia Chocolate deployment

This folder/repository has been adapted for Freehostia's PHP 8 + MySQL hosting. It does **not** require a serverless functions runtime.

## Files to place in the domain's web document root

Upload these files/folders into the document root assigned to `unclemjlabs.com` in Freehostia's Website Manager:

- `index.html`
- `admin.html`
- `track.html`
- `status.html`
- `credits.html`
- `_404.html`
- `favicon.svg`
- `.htaccess`
- `database.sql` (only temporarily for phpMyAdmin import; remove after import)
- `config.sample.php` (copy to `config.php`, then edit it)
- `api/index.php` (keep the `api` folder structure)

Do **not** upload the old `functions/` or `migrations/` directories. They are the old Pages/D1 backend and are not used by this PHP deployment.

## Freehostia control panel setup

1. In Freehostia, open the hosted domain and note its **document root**. Upload to that exact folder; addon/hosted domains may have a folder other than the account's default web root.
2. Set the domain's PHP version to **PHP 8.0 or later** and confirm the PDO MySQL extension is available.
3. Create the one MySQL database and database user included in Chocolate. Note the database host, database name, username and password shown by Freehostia.
4. Open phpMyAdmin for that database and import `database.sql` once. It creates the schema and seeds the existing 24 catalogue services. Do not import it repeatedly after customer records exist.
5. Copy `config.sample.php` to `config.php`. Enter the exact database host/name/user/password from Freehostia. Add Google, Gemini and Paynow credentials only when you have them. The config file is denied from public web requests by `.htaccess`.
6. Check that `mod_rewrite` and `.htaccess` are enabled. This is required for `/api/*`, `/admin`, `/orders` and `/system`.
7. Enable a Let's Encrypt certificate for `unclemjlabs.com` and `www.unclemjlabs.com` in the Freehostia panel. Force HTTPS only after the certificate is active.

## Domain DNS

Your screenshot shows these Freehostia authoritative nameservers:

- NS1: `dns1.freehostia.com`
- NS2: `dns2.freehostia.com`

The screenshot also shows Freehostia's default route IP as `162.210.102.230`. The nameserver change must be made at the company where `unclemjlabs.com` was registered (the registrar), not in the Freehostia email-verification screen. Use ICANN Lookup to identify that company when you are unsure: https://lookup.icann.org/

At that registrar, change the domain's nameservers to the two Freehostia nameservers above. Do not change nameservers until the Freehostia document root is populated and the site/database are ready. If Freehostia instead asks you to configure DNS records manually, use the exact A/CNAME values displayed in its DNS manager; do not guess additional IPs.

Your email is currently a Gmail address. Do not change or delete existing MX, SPF, DKIM or DMARC records during this migration. If you later use Google Workspace on the custom domain, preserve Google's MX and TXT records when updating website DNS.

## Google OAuth

After HTTPS is active, create/update the Google OAuth web application and add this exact authorised redirect URI:

`https://unclemjlabs.com/api/auth/google/callback`

Put the client ID and secret in `config.php` only. The Google account matching `admin_email` receives the admin role after sign-in.

## Runtime secrets

Set in the private `config.php`, never in HTML/JavaScript:
- Google OAuth: `google_client_id`, `google_client_secret`
- Gemini: `gemini_api_key`, optional `gemini_model`
- Paynow: `paynow_integration_id`, `paynow_integration_key`, `paynow_merchant_email`, `paynow_mode`, optional `paynow_api_base`

Paynow remains disabled until merchant credentials are supplied and a sandbox transaction is verified. Never mark an order paid manually based only on a screenshot or customer message.

## First smoke tests

After upload, open these URLs:

- `https://unclemjlabs.com/api/health` — should return JSON with `ok:true` and database `operational`.
- `https://unclemjlabs.com/api/catalog` — should list the 24 seeded services.
- `https://unclemjlabs.com/` — storefront.
- `https://unclemjlabs.com/admin` — admin sign-in.
- `https://unclemjlabs.com/orders` — order tracker.
- `https://unclemjlabs.com/system` — service status.

If `api/health` reports a database or server error, check the PHP error log in Freehostia before accepting orders.

## Chocolate plan capacity notes

Freehostia lists the Chocolate plan as 250 MB disk, 6 GB monthly transfer, one MySQL database with 10 MB storage and a 2 MB individual file limit. The hero video is delivered from Cloudinary and is not stored on Freehostia. Keep customer file uploads disabled until a separate safe storage route is available. Back up the SQL database outside Freehostia regularly.

## Important access boundary

The repository has been prepared, but the actual server upload, database creation, DNS nameserver change and SSL issuance require access to the Freehostia hosting panel and the domain registrar account. Email verification alone does not grant control of those account actions. Never send passwords, FTP credentials, database passwords or OAuth secrets in a chat message.
