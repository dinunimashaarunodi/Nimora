# Security & Readiness Audit

**Audit date:** 2026-12-12
**Scope:** `backend/`, `frontend/`, `admin/`, and the deployment steps in the root `README.md`.

Status key: ✅ fixed · 🚧 in progress · ⬜ open

Each finding has an ID (S1, S2, …) that is referenced from [ROADMAP.md](ROADMAP.md) and [CHANGELOG.md](CHANGELOG.md).

## What is already done well

- Passwords hashed with bcrypt.
- `helmet` security headers on the API.
- Generic error messages (no stack traces sent to clients).
- Required environment variables checked at startup.
- The user ID comes from the verified token, so users can only see their own cart and orders.
- `.env` is git-ignored. The `backend/.env` that was committed earlier in history was empty, so no secrets leaked.

---

## Critical

### S1 — Customers can set their own price ✅
`POST /api/order/place` saved `items` and `amount` exactly as the browser sent them. Anyone could place an order for any amount (for example `amount: 1`), and the admin panel would show that as the amount to collect.

**Fix:** the browser sends only `{ productId, size, quantity }`. The server looks up each product, checks the size and quantity, and calculates the total itself. The order stores a snapshot of name, price and image.

### S2 — Rate limiting treats every visitor as one IP behind nginx ✅
Express didn't trust nginx's `X-Forwarded-For` header, so every request appeared to come from `127.0.0.1`. The login limit (20 per 15 minutes) and the API limit (300 per 15 minutes) applied to *all visitors combined*. One person could lock everyone out of login, and normal traffic could take the store offline.

**Fix:** `app.set("trust proxy", …)`, controlled by the `TRUST_PROXY` environment variable (default `1`, meaning one proxy: nginx).

## High

### S3 — Request data isn't validated ✅
No endpoint checked the type or shape of incoming data. Effects:
- **Cart:** accepted any item ID or size, and quantities that were negative, text or huge.
- **Orders:** `address` could be any object of any size. The admin could save any text as an order status.
- **Login:** accepted MongoDB query objects such as `{"$ne": null}` in place of an email.

**Fix:** validation added to every endpoint, plus `mongoose.set("sanitizeFilter", true)`.

### S4 — Admin login is weak ⬜
- **Shared login:** one email/password from `.env`, compared as plain text. No separate admin accounts, no 2FA, no record of who did what, no way to revoke a token.
- **Expired sessions:** when the admin token expires, the dashboard still looks logged in, but every action fails.

**Partly done:** the password comparison is now constant-time, and the admin dashboard logs out automatically when the API answers 401.
**Still open:** admin accounts stored in the database, 2FA, an audit log.

### S5 — Login tokens are kept in `localStorage` 🚧
- **XSS risk:** any script injection can steal tokens, and tokens last 7 days.
- **Logout doesn't end the session:** it only clears the browser. The token stays valid until it expires.
- **No CSP on the frontends:** `helmet` protects only the API, not the Vercel-hosted frontends.

**Fix:** httpOnly + Secure + SameSite cookies, shorter-lived access tokens with refresh tokens, a way to revoke tokens, and a Content-Security-Policy via `vercel.json` headers.

**Progress (2026-12-12):** tokens can now be revoked per account (`tokenVersion`): a password change or reset ends every other session, and tokens of deleted accounts are refused. Cookies, refresh tokens and CSP are still open.

## Medium / Low

| ID | Issue | Status |
|---|---|---|
| S6 | CORS allowed *every* origin when `ALLOWED_ORIGINS` was empty | ✅ now refuses all |
| S7 | Image uploads had no size limit and no image-type check; temp files leaked on failure | ✅ |
| S8 | Deleting a product left its images on Cloudinary | ✅ images deleted unless an order still shows them |
| S9 | Emails weren't lowercased (`A@x.com` and `a@x.com` became two accounts); no email verification; weak password rule | ✅ lowercasing; email confirmation link (hashed, 24 h); password reset (hashed, 30 min, single use, logs out other sessions); rate limits on email-sending endpoints |
| S10 | Missing fields caused 500 errors (e.g. `password.length` with no password) | ✅ covered by S3 |
| S11 | HTTPS was "recommended" in the README; it's required | ✅ backend on Render with HTTPS + HSTS (2026-12-12) |
| S12 | Atlas open to `0.0.0.0/0`; the free M0 cluster has no backups | ⬜ `0.0.0.0/0` accepted for now (Render's free plan has no fixed IP); use a strong, Render-only DB user; backups still open |
| S15 | The old EC2 backend (`18.140.156.60`) **is still running pre-fix code** (S1 price bug) against the same database; confirmed 2026-12-12 | ⬜ delete the old Atlas DB user after the Render move; terminate EC2 when AWS access is back |
| S13 | Unused `stripe`, `razorpay` and `nodemon` in production dependencies; `npm audit` not run | ✅ removed / moved to dev; Mongoose 8 → 9 for the MongoDB driver fixes; 0 production vulnerabilities in all three apps (2026-12-12) |
| S14 | Admin could save any text as an order status | ✅ fixed list of statuses |
| S16 | New in Phase 3: discount codes and reviews could be abused (guessing codes, using a code more than allowed, fake reviews) | ✅ codes checked and priced on the server; uses claimed atomically; rate limits on code checks (20/15 min) and review saves (20/h); reviews only from customers with a delivered order (2026-12-12) |

## Correctness bugs found during the audit

| ID | Bug | Status |
|---|---|---|
| B1 | Cart page crashes if a product in the cart was deleted (`productData.image` is undefined) | ✅ |
| B2 | "Related products" links go to `/product/undefined` (`item.id` instead of `item._id`) | ✅ |
| B3 | A guest's cart is lost on refresh; logging in replaces it instead of merging | ✅ guest cart kept in the browser and merged on login |
| B4 | Admin dashboard stays "logged in" with an expired token | ✅ |
| B5 | Product page shows hard-coded fake ratings ("4 stars (122)") | ✅ removed |
| B6 | Product page "Description" tab shows tutorial filler text, not the product description | ✅ |
| B7 | Leftover template content: "Forever" brand, `forever.com` emails, fake US address, Lorem Ipsum | ✅ replaced with real Nimora details |

---

## Review 2 — 2026-12-29 (whole codebase, live setup)

Proposed fixes; each waits for the owner's approval before work starts. IDs R1, R2, … are used in [ROADMAP.md](ROADMAP.md) Phase 4.

**Problems that exist today**

| ID | Problem | Effect | Status |
|---|---|---|---|
| R1 | A new axios advisory (GHSA-26pv-57r2-4g6r, high) in the store and admin. The automatic checks on `main` have failed since 2026-12-26. A Copilot branch fixes the admin only. | Red ✗ on GitHub; real risk is low (the apps use a full backend address) | ✅ 2026-12-29 |
| R2 | Saving a product in the admin overwrites its stock with the numbers shown when the form was opened | Orders placed while the form was open are "given back", so the shop can sell items it doesn't have | ✅ only the typed change is applied (2026-12-29) |
| R3 | Product photos are served at full upload size, with no lazy loading; Home/About/Contact pictures are 0.8–1.2 MB PNGs | Slow on mobile data; uses up Cloudinary's free monthly allowance | ✅ Cloudinary sizing + lazy loading + WebP (2026-12-29) |
| R4 | Every sign-up sends an email, and one visitor may sign up 20 times per 15 minutes | Bots can use up Brevo's 300 emails/day; password resets and order emails then stop for the rest of the day | ✅ daily caps on sign-up/contact emails, 10 sign-ups/h per address, bot field (2026-12-29) |
| R5 | Login (20 per 15 min) and API (300 per 15 min) limits count per internet address only | Mobile networks often put many customers behind one address, so real customers can be blocked at busy times | ✅ failed logins counted per account and per address; API limit 1,000 (2026-12-29) |
| R6 | Cash-on-delivery orders are never marked paid | Admin shows "Payment: Pending" even for delivered orders | ✅ paid + date when Delivered; unpaid again if moved back (2026-12-30) |
| R7 | Order status can go backwards (e.g. Delivered → Order Placed) | A mistaken click lets the customer cancel a delivered order, and the stock is added back | ✅ forward only; going back needs confirming (2026-12-30) |
| R8 | No "page not found" page in the store | Mistyped or old links show an empty page | ✅ (2026-12-30) |
| R9 | No security headers on the two Vercel sites (no Content-Security-Policy, the admin can be shown inside other sites, the admin can be listed by Google) | Makes stealing logins (kept in browser storage, S5) and click-tricks easier | ✅ CSP, no framing, nosniff, referrer and permissions policies; admin noindex (2026-12-30) |

**Risks as the shop grows**

| ID | Risk | Status |
|---|---|---|
| R10 | No database backups (Atlas free M0 has none) | ✅ `npm run backup` / `npm run restore` (2026-12-29); the owner must run it regularly |
| R11 | Free-plan limits: Render sleeps (~1 min first load, link previews fail); Atlas 512 MB; Cloudinary 25 credits/month; Brevo 300 emails/day; Vercel Hobby is for non-commercial use | ⬜ owner decision on paid plans |
| R12 | The store downloads every product on every visit; the admin loads every order | ⬜ (fine for hundreds, slow for thousands) |
| R13 | No error monitoring or uptime alert: a broken checkout goes unnoticed | 🟡 `/api/health` + UptimeRobot steps (2026-12-30); error log still open |
| R14 | One shared admin password, no 2FA, admin logins can't be ended early (S4) | ⬜ |
| R15 | No Privacy/Terms/Returns pages; customers can't delete their account (Sri Lanka's Personal Data Protection Act) | ⬜ needs owner details |
| R16 | Small races: a fast double-tap on "Add to cart" can count once; one customer placing two orders at the same moment could use a once-per-customer code twice; a server restart in the middle of checkout could lose a stock count or a code use | ✅ 2026-12-30: cart changes are single atomic updates; checkout, cancelling and status changes are transactions (all or nothing), which also stops a once-per-customer code being used twice at once |

### Review 2 — architecture, database and API (2026-12-29)

**Architecture today:** store and admin are two separate React sites on Vercel; one Express API on Render (Singapore); MongoDB Atlas M0 (Mumbai); Cloudinary for images; Brevo for email. One API ("monolith") is the right size for this shop: keep it, don't split it into services.

| ID | Area | Finding | Status |
|---|---|---|---|
| R17 | Architecture | The server (Singapore) and database (Mumbai) are in different countries. Every database step crosses that distance, and a checkout makes about 10 in a row. | ⬜ align regions when moving to paid plans |
| R18 | Architecture | Emails are "send and forget": if the server restarts or sleeps just after an order, the email is lost with no retry and no record | ✅ outbox with retries (2026-12-29) |
| R19 | Architecture | Rate-limit counts live in server memory: they reset whenever the free server sleeps or restarts, and won't work with two servers | ⬜ low (fix when upgrading) |
| R20 | Architecture | Categories, sub-categories and sizes are written in code in three places (backend, admin, store); "Winterwear" and S–XXL only may not fit the shop | ✅ one catalog in backend/config/shop.js, served by /api/config (2026-12-29) |
| R21 | Architecture | No API version: the store and admin must always be deployed together with the backend | ⬜ low (rule: one push to `main`) |
| R22 | Database | Missing indexes for orders by date and status, and products by date/category: every admin order list and dashboard reads every order | ✅ (2026-12-29) |
| R23 | Database | Orders keep no status history (only the cancel time) and have no courier / tracking number | ✅ status history + courier/tracking fields (2026-12-29) |
| R24 | Database | Order numbers are random 8-character codes (#6F3A9C1B), hard to read over the phone | ✅ NIM-1001… (2026-12-29) |
| R25 | Database | Mixed data types: dates stored as numbers in orders/products but as dates elsewhere; IDs stored as text in orders/reviews | ⬜ leave for now (needs a migration) |
| R26 | Database | Products can't be hidden, only deleted (which also deletes their reviews) | ✅ hide/show (2026-12-29) |
| R27 | Database | The cart is rewritten whole on every change (cause of the double-tap issue in R16) | ✅ 2026-12-30: each change updates only its own line |
| R28 | Database | Address fields are US-style (state, zipcode, country) instead of Sri Lankan districts | ✅ 25 districts, optional postal code (2026-12-29) |
| R29 | API | Several reads use POST (product/single, cart/get, order/userorders, order/detail, review/mine), so browsers and CDNs can't cache them | ✅ 2026-12-30: GET (the product is re-checked cheaply; customer data is never stored). POST kept for older open pages; remove later |
| R30 | API | No caching on the product list: every visit goes Render → Mumbai database | ✅ 60 s server cache cleared by any product change; ETag/304 (2026-12-30) |
| R31 | API | The public product list returns every product at once, with exact stock numbers for every size | ✅ public stock capped at 20 (2026-12-30); all products at once stays as R12 |
| R32 | API | Placing an order isn't safe to retry: if the connection drops after the order is saved, trying again creates a second order and takes stock twice | ✅ checkout id + unique index (2026-12-29) |
| R33 | API | Non-standard login header (`token` instead of `Authorization: Bearer`), IDs in the body instead of the URL | ⬜ low |
| R34 | API | No API reference document | ✅ [API.md](API.md) (2026-12-30) |
| R35 | Store | The Collection page crashed (blank) for every visitor: a value used before it was defined (from R20). Live from the group 3 deploy until fixed. | ✅ fixed + lint rule (2026-12-30) |
| R36 | Admin | On phones the page area was wider than the screen | ✅ (2026-12-30) |

