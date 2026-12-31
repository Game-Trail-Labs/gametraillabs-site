# Game Trail Labs contact Worker

Deploy the Worker separately from GitHub Pages. This directory has no static assets or custom routes. Use the existing Cloudflare account and its free Workers plan.

1. Check that the destination is verified and the sender domain is available for sending. Preserve inbound routing, MX records and existing Workers. Confirm the Worker name and rate limit namespace are unused by other projects.
2. Create a managed Turnstile widget for gametraillabs.com. Keep its secret only in Cloudflare. Use its public site key on both pages.
3. From this directory, using Node 24 and a current Wrangler 4, set CONTACT_TO to the verified Gmail destination in the trusted build environment. Run `node configure.mjs` to generate the ignored wrangler.json. It fixes both the binding destination and the server-side recipient. Never commit that file, .env files or tokens.
4. Run `npx wrangler deploy` and set TURNSTILE_SECRET as an encrypted Worker secret via the dashboard or `npx wrangler secret put TURNSTILE_SECRET`. The Worker refuses submissions without it. Use the assigned HTTPS workers.dev origin. The rate limit is five attempts per minute per IP per Cloudflare location, shared across both forms.
5. Verify that the form actions in index.html and agencies.html use the assigned Worker origin and the widgets use the public site key. Update the contact regression test when rotating either value. Run `node --test tests/*.cjs` in the repository root. Do not merge with placeholders.
6. From the live project and agency pages, send distinct, uniquely labeled test messages. Check Gmail for each label, sender, recipient and Reply-To. Confirm rejected submissions retain drafts. A successful API response alone does not prove inbox delivery.
