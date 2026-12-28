# Deployment rules

This repository publishes the D8D Tech pre-launch website through **GitHub Pages** using GitHub Actions.

## Production policy

| Area | Rule |
| --- | --- |
| Production source | Only the `main` branch is eligible to publish. |
| Pull requests | Every pull request targeting `main` runs type-checking and a GitHub Pages production build. It does **not** deploy. |
| Production deploy | A push to `main` builds and deploys the site after type-checking. |
| Manual deployment | Manual runs are permitted, but the workflow refuses to publish any ref other than `main`. |
| Concurrent releases | Deployments run one at a time; an active production deployment is never cancelled by a later one. |
| Pages permissions | Only the deployment workflow receives `pages: write` and `id-token: write`; validation receives read-only repository access. |
| Site URL | The custom domain serves the build from `https://d8dtech.com/`; the GitHub project URL redirects there. |

## Change workflow

1. Create a feature branch from `main`.
2. Open a pull request into `main`.
3. Wait for **Typecheck and build** to pass.
4. Merge to `main`; the production workflow deploys the validated commit.
5. Use **Actions → Deploy GitHub Pages → Run workflow** only for a controlled redeploy of `main`.

## Configuration boundaries

- The Pages build uses `/` as its Vite base because the custom domain serves from its root. Do not switch to the repository path: it causes JavaScript and CSS requests to return 404.
- The owner approved indexing the factual pre-launch homepage; `robots.txt`, sitemap and canonical must stay aligned with `d8dtech.com`. See `SEO-AND-MEASUREMENT.md` for the AI crawler policy and gated measurement.
- Add a `CNAME` file only when a production custom domain and DNS ownership are confirmed.
- Secrets are not required for the current static site. Add external integrations only through GitHub Secrets or environment secrets—never in source files.

## Cloudflare in front of GitHub Pages

Since 24 Dec 2026 `d8dtech.com` and `www` are **proxied** through Cloudflare (orange cloud) so AI Crawl Control shows which AI crawlers fetch the site. Zone settings that must stay this way:

- **Security → Settings → AI Crawler and Agent access policies:** Search = Allow, Agents = Allow, Training = Allow (owner decision, 28 Dec 2026), **Bot Preference Sync off**. Cloudflare's defaults block AI search bots (OAI-SearchBot, PerplexityBot, Claude-SearchBot, ChatGPT-User) and replace our `robots.txt`; that defeats AI discoverability.
- **Security → Security rules → custom rule `Allow verified search engine crawlers`** (first in order): `(cf.verified_bot_category eq "Search Engine Crawler")` → Skip all managed rules and all Super Bot Fight Mode rules, logging on. Added 28 Dec 2026 because the managed *Block AI training crawlers* rule (active while Training = Block) was returning 403 to verified Googlebot and Bingbot even with Search = Allow. Spoofed user agents aren't verified, so they still get filtered. Check under Security → Events (action Skip) or with a Search Console live test.
- **Email Address Obfuscation off**, so crawlers without JavaScript see `info@d8dtech.com` rather than `[email protected]`.
- Quick check: `curl -A "OAI-SearchBot/1.0" https://d8dtech.com/` returns 200, the `GPTBot` user agent also returns 200, and `/robots.txt` starts with our own rules.

To roll back, switch the apex A records and `www` CNAME to DNS-only.

## Trade updates: manual confirmation

The Worker runs with `CONFIRMATION_MODE=manual`: signups are stored as pending and no email is sent automatically. To process them, run `node worker/issue-confirmations.mjs` after `pnpm install` (it uses the pinned local Wrangler and needs `pnpm exec wrangler login` or a token with D1 access; set `CLOUDFLARE_ACCOUNT_ID=f5af5b92e5434fcbf9234cf922778f07` if Wrangler asks). It creates confirm/unsubscribe links for each new signup and prints a ready-to-send email; send each one from info@d8dtech.com. Links expire after 7 days; requests without a link are deleted after 14 days. Choosing an automatic sender (Cloudflare Email Service or Zoho ZeptoMail) is tracked as an IT task in Notion; switching to `CONFIRMATION_MODE=email` needs a `send_email` binding, `EMAIL_FROM`, a notice update and a new `NOTICE_VERSION`.

## Trade updates: disabled until separately approved

**Live since 24 Dec 2026.** The Worker `d8d-trade-updates` serves `https://api.d8dtech.com` using `worker/wrangler.jsonc` and the EU-jurisdiction D1 database `d8d-trade-updates`. The GitHub Actions variable `VITE_TRADE_SIGNUP_URL=https://api.d8dtech.com` shows the signup form; unset it and redeploy to hide the form. Redeploy the Worker with `pnpm exec wrangler deploy -c worker/wrangler.jsonc` and apply new migrations with `pnpm exec wrangler d1 migrations apply d8d-trade-updates --remote -c worker/wrangler.jsonc`. A Worker failure must never affect ordinary enquiries.

- Keep local/preview and production on separate D1 bindings, sending credentials and origins. Use fake data and a mock sender locally, or owner-approved verified test inboxes on Cloudflare. A preview must be access-controlled and excluded from indexing.
- `worker/wrangler.example.jsonc` is the disabled template; `worker/wrangler.jsonc` is production. For a separate environment, copy the template and set its own D1 database ID, sender, origin, and notice version. Apply `worker/migrations` to that database and verify delivery for the chosen sending domain. Do not override existing inbound MX records. `SIGNUP_ENABLED` is separate from Pages configuration; disabling it stops new subscriptions while leaving existing links usable.
- The signup privacy text lives in `worker/privacy-notice.txt`; each line becomes a paragraph of the generated `privacy.html`. `VITE_PRIVACY_OPERATOR` and `VITE_PRIVACY_EMAIL` are versioned in `.env.production`. Set the Worker `NOTICE_VERSION` to the date of the notice in force (currently `2026-12-24`) and update both together whenever the notice materially changes. Only then set the GitHub Actions variable `VITE_TRADE_SIGNUP_URL=https://api.d8dtech.com`. The build generates `privacy.html` independently of GA4/Clarity. No actual subscriber addresses or keys belong in public variables.
- Create the D1 database in the EU jurisdiction (`wrangler d1 create d8d-trade-updates --jurisdiction eu`); the notice states this. In email mode, sending confirmation emails to arbitrary recipients through the `send_email` binding requires the Workers Paid plan (US$5/month including 3,000 emails, then US$0.35 per 1,000). Onboard a sending subdomain rather than changing the Zoho MX records for `d8dtech.com`.
- Confirm pending records expire and are purged by the scheduled job. Restrict D1 console access to designated operators. Any future campaign must select only `state='confirmed'` and support unsubscribe; approving a list does not approve sending campaigns. Review a rights or deletion request through the privacy contact; keep only the minimal suppression record. An unsubscribed address can rejoin only by signing up and confirming again (after the 15-minute request cooldown); until then it stays suppressed.
- Before enabling both flags, verify test confirmation and unsubscribe in approved inboxes, correct sender authentication, origin/rate-limit controls, and that neither tokens nor subscriber addresses are captured by logging/analytics. To roll back, disable new signup on the Worker, unset the Pages variable and redeploy after approval; keep the Worker management endpoints, existing rows and suppression history.
