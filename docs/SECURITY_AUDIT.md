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
