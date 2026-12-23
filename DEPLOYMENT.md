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
- The owner approved indexing the factual pre-launch homepage; `robots.txt`, sitemap and canonical must stay aligned with `d8dtech.com`. See `SEO-AND-MEASUREMENT.md` for the training-bot distinction and gated measurement.
- Add a `CNAME` file only when a production custom domain and DNS ownership are confirmed.
- Secrets are not required for the current static site. Add external integrations only through GitHub Secrets or environment secrets—never in source files.

## Trade updates: disabled until separately approved

The public Pages site defaults to WhatsApp and email only. The signup CTA appears only when `VITE_TRADE_SIGNUP_URL` is configured. Leave it unset until the Worker, sending domain, collection and privacy terms are approved. A Worker failure must never affect ordinary enquiries.

- Keep local/preview and production on separate D1 bindings, sending credentials and origins. Use fake data and a mock sender locally, or owner-approved verified test inboxes on Cloudflare. A preview must be access-controlled and excluded from indexing.
- After explicit approval, copy `worker/wrangler.example.jsonc` to a deployment configuration; set the approved D1 database ID, sender, origin, and notice version. Apply `worker/migrations` to that database and verify delivery for the chosen sending domain. Do not override existing inbound MX records. `SIGNUP_ENABLED` is separate from Pages configuration; disabling it stops new subscriptions while leaving existing links usable.
- Approve `TRADE_SIGNUP_PRIVACY_TEXT`, `VITE_PRIVACY_OPERATOR`, and `VITE_PRIVACY_EMAIL` before setting the GitHub Actions variable `VITE_TRADE_SIGNUP_URL=https://api.d8dtech.com`. The notice must cover purpose, consent, categories, Cloudflare processing and transfers, retention/suppression, rights and contact. Keep notices versioned alongside the Worker `NOTICE_VERSION`. The build generates `privacy.html` independently of GA4/Clarity. No actual subscriber addresses or keys belong in public variables.
- Confirm pending records expire and are purged by the scheduled job. Restrict D1 console access to designated operators. Any future campaign must select only `state='confirmed'` and support unsubscribe; approving a list does not approve sending campaigns. Review a rights or deletion request through the verified privacy contact; keep only the approved minimal suppression record. Current suppression prevents automated resubscription; handle an explicit opt-back-in request manually under the approved process.
- Before enabling both flags, verify test confirmation and unsubscribe in approved inboxes, correct sender authentication, origin/rate-limit controls, and that neither tokens nor subscriber addresses are captured by logging/analytics. To roll back, disable new signup on the Worker, unset the Pages variable and redeploy after approval; keep the Worker management endpoints, existing rows and suppression history.
