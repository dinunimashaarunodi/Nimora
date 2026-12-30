# Nimora Roadmap

What's planned, what's in progress, and what's done. Tick the box when an item is finished, and add an entry to [CHANGELOG.md](CHANGELOG.md).
IDs like `S1` and `B2` point to findings in [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

**Last updated:** 2026-12-12

---

## Phase 1 — Urgent fixes (security & broken features)

- [x] **S1** Calculate order totals on the server; ignore prices sent by the browser
- [x] **S2** Trust the nginx proxy so rate limiting works per visitor
- [x] **S3** Validate input on every API endpoint; sanitize MongoDB query filters
- [x] **S14** Allow only a fixed list of order statuses
- [x] **S6** CORS refuses all origins when `ALLOWED_ORIGINS` is empty
- [x] **S7** Upload limits: 5 MB, image files only, temp files always cleaned up
- [x] **B1** Fix the cart page crash when a product has been deleted
- [x] **B2** Fix "Related products" links
- [x] **B4** Admin dashboard logs out automatically when its token expires
- [x] **B5** Remove the fake star ratings and review count
- [x] **B6** Show the real product description in the Description tab
- [x] Switch the currency display from `$` to `Rs.` (store and admin)
- [x] Set the delivery fee to Rs. 350 (`backend/config/shop.js` and `frontend/src/context/ShopContext.jsx`)
- [x] **B7** Replace "Forever" branding, fake address and Lorem Ipsum with real Nimora content
- [x] Remove the starter catalog from the code (seed script, sample images) and add the `clear-products` script
- [x] Newsletter box: removed the "20% off" offer; it now says "Subscribe to our newsletter"
- [x] Prepare a Render deployment for the backend instead of AWS (`render.yaml`, [DEPLOY_RENDER.md](DEPLOY_RENDER.md))

### Go live (follow [DEPLOY_RENDER.md](DEPLOY_RENDER.md))
- [x] Merge `Nimasha` into `main` and push to GitHub (PR #1, 2026-12-12). Vercel rebuilt both sites from `main`. **Checkout is down until the Render backend is live and Vercel points at it.**
- [x] Backend region: the `render.yaml` Singapore commit (`a9fcc27`) didn't reach `main` before the service was created. Measured response times suggest the service runs in Singapore anyway: a database query adds only ~0.1 s. *Owner: confirm in Render → Settings → Region.*
- [x] Guide step 2: new Atlas project `Nimora`, free M0 cluster in **Mumbai**, user `nimora-render`
- [ ] Reset the `nimora-render` password (it was posted in chat), and make sure Network Access allows access from anywhere — *owner*
- [x] Guide steps 3–4: Cloudinary keys; Render service created on the Free plan (2026-12-12). Render required card verification.
- [ ] **Check the $1 card verification hold was returned** (Render/Stripe). If it's still missing after about 10 days (around 2026-12-22), contact the bank or Render support — *owner*
- [x] Render backend checked: live at https://nimora-5c23.onrender.com, new code, database connected, HTTPS
- [x] Render → Environment: `ALLOWED_ORIGINS` set; store and admin both allowed (checked, including preflight)
- [x] Store (`nimora`): `VITE_BACKEND_URL=https://nimora-5c23.onrender.com`, redeployed (checked)
- [x] Admin (`nimora-vud8`): `VITE_BACKEND_URL=https://nimora-5c23.onrender.com`, redeployed (checked; admin login endpoint answers)
- [x] **S11** HTTPS for the backend: on Render, HTTPS with HSTS (checked)
- [x] "Add to cart" feedback: message with View cart link, green confirmation on the button, clear size selection, bigger cart counter (see CHANGELOG)
- [ ] **Commit and push** the pending work: `render.yaml` region (`a9fcc27`), `ALLOWED_ORIGINS` trailing-slash fix, add-to-cart feedback, Phase 2 (below), docs
- [ ] Guide step 6: check the IP setting with `/api/client-ip`, then remove `SHOW_CLIENT_IP` — *owner*
- [x] ~~Guide step 7: remove the old products~~ — not needed: the new database starts empty
- [ ] Guide step 8: test the live shop (add product → sign up → cart → checkout → admin status change)
- [ ] Add the new products with rupee prices through the admin dashboard — *owner*
- [ ] **S15** Guide step 9: cut off the old EC2 backend by deleting the old Atlas database user. When AWS access is back: terminate EC2, release the Elastic IP, check billing.

## Phase 2 — Before public launch

- [x] Stock per size; stock reduced when an order is placed; "out of stock" shown in the store
- [x] Admin: edit existing products
- [x] Admin: search for orders and products; order status filter. *Pagination later, when there are hundreds of orders.*
- [x] Password reset by email (works once Brevo is set up: [DEPLOY_RENDER.md → Turn on emails](DEPLOY_RENDER.md#turn-on-emails-brevo-free))
- [x] Email verification at sign-up (**S9**): a reminder, not required to order
- [x] Order confirmation and shipping-update emails, plus new-order alerts for the owner
- [ ] **Turn on emails:** Brevo account, sender, API key, and the Render variables — *owner* ([guide](DEPLOY_RENDER.md#turn-on-emails-brevo-free))
- [x] Order detail page for customers; customer cancellation while the status is still "Order Placed"
- [ ] Legal pages: Privacy Policy, Terms, Return/Refund Policy, Shipping Policy — *waiting for the owner's policy details*
- [x] Merge the guest cart into the saved cart on login (**B3**)
- [x] Delete Cloudinary images when a product is removed (**S8**) — *done early, 2026-12-12*
- [ ] "Delivery" and "Privacy policy" footer links, once those pages exist
- [x] A "New collection coming soon" message while the store has no products
- [ ] Move the backend to a paid Render plan so it doesn't sleep, once the shop has regular customers
- [ ] MongoDB Atlas: enable backups. An IP allowlist instead of `0.0.0.0/0` needs a host with fixed outbound IPs, i.e. a paid plan (**S12**)
- [x] Clean up dependencies; `npm audit` in all three apps (**S13**). Mongoose upgraded 8 → 9.
- [x] Newsletter and contact form work; admin **Messages** and **Subscribers** pages
- [x] Get the delivery fee and per-item limit from the server (`/api/config`). Currency stays `Rs.` in the frontend.

## Phase 3 — Growth

- [ ] Online payments with PayHere (LKR), confirmed with its server-to-server notification; refunds. (The unused `stripe` and `razorpay` packages were removed in Phase 2.)
- [ ] Admin accounts stored in the database, with roles, 2FA and an audit log (**S4**)
- [ ] httpOnly cookie sessions, refresh tokens, token revocation, CSP headers (**S5**)
- [ ] Server-side search, filtering and pagination for the catalog
- [x] Real product reviews (only customers with a delivered order; admin can hide or delete)
- [x] Wishlist, saved addresses, user profile (change name and password)
- [x] Discount codes (% off and fixed amount off; no free-delivery codes)
- [ ] Shipping rules (e.g. different fees by area); tax
- [x] Sales dashboard (revenue, top products, orders per day, low stock, needs-attention list)
- [x] SEO: page titles and descriptions, sitemap.xml, robots.txt, product link previews for WhatsApp/Facebook
- [x] Automated tests in `backend/tests` + CI (GitHub Actions: tests, audits, builds)
- [ ] Error monitoring (e.g. Sentry) and structured logs

---

## Phase 4 — Review 2 fixes (proposed 2026-12-29)

Approved and done: group 1 (R1, R2, R32, R10), group 2 (R22, R18, R3, R4, R5, R20) and group 3 (R23, R24, R26, R28) on 2026-12-29; group 4 (R6, R7, R8, R9, R30, R31, R34, R13 uptime) on 2026-12-30. The rest waits for the owner's approval.

Details and IDs in [SECURITY_AUDIT.md → Review 2](SECURITY_AUDIT.md).

- [x] R1 Update axios in the store and admin so the automatic checks pass again
- [x] R2 Stop product edits from overwriting stock taken by new orders
- [x] R3 Smaller, faster images (Cloudinary resizing, lazy loading, WebP page pictures)
- [x] R4 Protect the daily email allowance from fake sign-ups
- [x] R5 Login limits per email + address, so shared mobile addresses don't block customers
- [x] R6 Mark cash-on-delivery orders paid when delivered
- [x] R7 Order status can only move forward (with a confirm to go back)
- [x] R8 "Page not found" page
- [x] R9 Security headers on the store and admin sites
- [x] R10 Database backup command (saved on the owner's computer)
- [x] R13 Uptime check (`/api/health`) + UptimeRobot steps; **owner:** create the free monitor
- [ ] R13b Error log (e.g. Sentry; needs an account)
- [x] R32 Safe-to-retry checkout (no duplicate orders)
- [x] R18 Email outbox with retries
- [x] R22 Database indexes
- [x] R23 + R24 Order status history, courier tracking number, readable order numbers (link to a courier's tracking page once one is chosen)
- [x] R26 "Show in store" switch for products
- [x] R27 Cart changes as single atomic updates (2026-12-30)
- [x] R28 Sri Lankan address form (districts)
- [x] R30 + R31 Cached public product list; public stock capped at 20
- [x] R29 Reads as GET instead of POST (2026-12-30). Later: remove the old POST versions once no old pages are open (a few weeks after deploying)
- [x] R20 Categories and sizes from one place (Clothes / Accessories, S–XL + One size)
- [x] R34 API reference ([API.md](API.md))
- [ ] ~~Automatic page check in GitHub (headless Chrome opens every page)~~ — not now (owner decided 2026-12-30). Pages are checked by hand in Chrome before each report instead.
- [x] R16 Small timing gaps: checkout, cancelling and status changes are transactions (2026-12-30)
- [ ] R12, R14, R15, R17, R19, R21, R25, R33 Later (see Phase 3 items and owner decisions)

---

## Open questions for the owner

1. **Legal pages** (when you're ready): how long does delivery take, and which areas do you deliver to? For returns within 7 days: who pays return delivery, and is it a refund or an exchange only?
2. **Email confirmation:** keep it as a reminder only (now), or require a confirmed email before ordering?

## Decisions made

| Date | Decision |
|---|---|
| 2026-12-12 | Currency is **Sri Lankan Rupees (Rs.)**. Online payments will use **PayHere** (Phase 3). |
| 2026-12-12 | Product page claims are true and stay: "100% Original Product" and "7-day return and exchange". The Return Policy page (Phase 2) must match the 7 days. |
| 2026-12-12 | HTTPS is **not yet** set up on the EC2 backend; S11 stays open. |
| 2026-12-12 | **Remove all starter products**; the owner will add a new catalog with correct rupee prices. |
| 2026-12-12 | Public contact details: Morawaka, Matara, Sri Lanka · 076 480 1658 · dinunimashaarunodi@gmail.com |
| 2026-12-12 | Delivery fee: **Rs. 350** flat per order. |
| 2026-12-12 | No newsletter discount: the "20% off" offer was removed. |
| 2026-12-12 | "24/7 customer support" is accurate and stays. |
| 2026-12-12 | Owner can't sign in to AWS: the backend moves to **Render** (free plan to start). Store and admin stay on Vercel. |
| 2026-12-12 | **No domain yet.** Emails go through **Brevo** (free) from the shop Gmail. Render's free plan blocks SMTP. |
| 2026-12-12 | Policies (legal pages) will be written later. |
| 2026-12-12 | Newsletter and contact form: **make them work** (saved, shown in the admin). |
| 2026-12-12 | **Reviews:** only customers whose order was delivered. They appear straight away; the admin can hide or delete them. |
| 2026-12-12 | **Discount codes:** % off and fixed amount off, on the items only. **No free-delivery codes.** |
| 2026-12-29 | Review 2 approved; work goes **one group at a time**, starting with R1, R2, R32, R10. |
| 2026-12-29 | **Catalog:** women's wear, clothes and accessories (for now). **Sizes: S–XL.** (Changes R20: categories and sizes in one place.) |
| 2026-12-29 | Sub-categories: **Clothes** → Tops, Dresses, Skirts & Pants, Sarees; **Accessories** → Bags, Jewellery, Scarves. Accessories use **One size**. |
| 2026-12-29 | **No courier chosen yet** (R23 tracking waits for this). |
| 2026-12-12 | Start with a **new, empty Atlas database**, created in **AWS Mumbai**. The backend runs in Render **Singapore**, the nearest Render region. |
