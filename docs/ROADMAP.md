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
- [ ] Set the delivery fee in rupees (`backend/config/shop.js` and `frontend/src/context/ShopContext.jsx`) — *waiting for the amount*
- [ ] **B7** Replace "Forever" branding, fake address and Lorem Ipsum with real Nimora content — *needs business details from the owner*
- [ ] **S11** Make HTTPS mandatory on the EC2 backend (Certbot) — *server task; README already updated*
- [ ] Manually test Phase 1 against a real database: sign up → add to cart → checkout → order appears in admin → change its status
- [ ] Deploy the Phase 1 changes: backend to EC2, then frontend and admin to Vercel straight after; add `TRUST_PROXY=1` to the server's `.env`

## Phase 2 — Before public launch

- [ ] Stock per size; stock reduced when an order is placed; "out of stock" shown in the store
- [ ] Admin: edit existing products
- [ ] Admin: pagination and search for orders and products
- [ ] Password reset by email
- [ ] Email verification at sign-up (**S9**)
- [ ] Order confirmation and shipping-update emails
- [ ] Order detail page for customers; customer cancellation while the status is still "Order Placed"
- [ ] Legal pages: Privacy Policy, Terms, Return/Refund Policy, Shipping Policy
- [ ] Merge the guest cart into the saved cart on login (**B3**)
- [ ] Delete Cloudinary images when a product is removed (**S8**)
- [ ] MongoDB Atlas: IP allowlist instead of `0.0.0.0/0`; enable backups (**S12**)
- [ ] Clean up dependencies; `npm audit` in all three apps (**S13**)
- [ ] Make the newsletter and contact form work, or remove them
- [ ] Get delivery fee and currency from the server instead of hard-coding them on the frontend

## Phase 3 — Growth

- [ ] Online payments with PayHere (LKR), confirmed with its server-to-server notification; refunds. Remove the unused `stripe` and `razorpay` packages.
- [ ] Admin accounts stored in the database, with roles, 2FA and an audit log (**S4**)
- [ ] httpOnly cookie sessions, refresh tokens, token revocation, CSP headers (**S5**)
- [ ] Server-side search, filtering and pagination for the catalog
- [ ] Real product reviews (verified buyers only)
- [ ] Wishlist, saved addresses, user profile
- [ ] Discount codes; shipping rules; tax
- [ ] Sales dashboard (revenue, top products, orders per day)
- [ ] SEO: per-product meta tags, sitemap.xml
- [ ] Automated tests + CI (GitHub Actions)
- [ ] Error monitoring (e.g. Sentry) and structured logs

---

## Open questions for the owner

1. Business details for the storefront (B7): store name, address, phone, contact email, About text.
2. **Delivery fee in rupees.** It is still `10`, which was meant as $10 and is now Rs. 10. What should it be? Is delivery free above a certain order value?
3. **Product prices.** The starter catalog prices (100–300) were dollar amounts and now show as Rs. 100–300. Re-price the products in the admin panel, or replace the starter catalog with your real products.

## Decisions made

| Date | Decision |
|---|---|
| 2026-12-12 | Currency is **Sri Lankan Rupees (Rs.)**. Online payments will use **PayHere** (Phase 3). |
| 2026-12-12 | Product page claims are true and stay: "100% Original Product" and "7-day return and exchange". The Return Policy page (Phase 2) must match the 7 days. |
| 2026-12-12 | HTTPS is **not yet** set up on the EC2 backend; S11 stays open. |
