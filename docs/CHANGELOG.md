# Changelog

A dated log of what has been done. Newest first.
IDs (`S1`, `B2`, …) refer to [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

---

## 2026-12-12 — Starter catalog removed, real store details added

### Products
- The owner decided to remove every starter product and add a new catalog with correct rupee prices.
- **New script `npm run clear-products`** (`backend/scripts/clearProducts.js`). It must be run on the EC2 server, because this computer has no database credentials. By default it is a dry run; with `-- --yes` it:
  1. saves a backup to `backend/backups/` (git-ignored)
  2. deletes the product images from Cloudinary, except images that past orders still show
  3. deletes all products
  4. empties customers' saved carts
  
  Orders are not touched.
- **S8 fixed:** removing a product in the admin dashboard now also deletes its images from Cloudinary (unless an order still shows them). If Cloudinary fails, the product is still removed and the error is logged.
- **Starter catalog removed from the code:** deleted `backend/seed.js`, the `seed` npm script, 56 sample product images, and the unused sample `products` list in `frontend/src/assets/assets.js`. Nobody can re-add the old dollar-priced products by accident.
- The cart badge no longer counts items whose product has been deleted.

### B7 — Real store content (replaces the "Forever" template text)
- **New file `frontend/src/business.js`** holds the address, phone and email in one place:
  - Address: Morawaka, Matara, Sri Lanka
  - Phone: 076 480 1658 (tap to call: `tel:+94764801658`)
  - Email: dinunimashaarunodi@gmail.com
- **Footer:**
  - new description of Nimora
  - real contact details
  - working links (Home, Collection, About us, Contact); the "Delivery" and "Privacy policy" entries were removed because those pages don't exist yet
  - "Copyright © <current year> Nimora"
- **Contact page:** real address, phone and email (clickable). Removed "Careers at Forever" and the non-working "Explore Jobs" button. Added a short "how we can help" line.
- **About page:** new clothing-focused text (who Nimora is, how pieces are chosen, mission) and rewritten "Why choose us" cards. Spelling errors fixed.
- **Home page:** real subtitles for Latest Collection and Best Sellers. Newsletter subtitle replaced. Spelling fixes in the policy strip.
- **Admin header:** "Store Admin" → "Nimora Admin".

### Owner decisions applied
- **Delivery fee is Rs. 350** (was 10). It is set in `backend/config/shop.js`, which the server uses to charge, and in `frontend/src/context/ShopContext.jsx`, which the cart uses for display. Keep the two in sync.
- **Newsletter:** removed the "Subscribe now & get 20% off" promise. It now says "Subscribe to our newsletter".
- "24/7 customer support" confirmed accurate and kept.

### How it was checked
- Tests for the image helper (stubbed Cloudinary and database):
  - image IDs worked out correctly from URLs
  - other accounts' and non-Cloudinary URLs ignored
  - images used by orders kept
  - IDs sent in batches of at most 100
  - removing a product still works if Cloudinary is down
- The Phase 1 backend tests still pass.
- Both apps build, and the linters show no errors.
- `npm run clear-products` was run locally and stopped safely: no credentials here. **Not yet run against the live database.**

---

## 2026-12-12 — Phase 1: security fixes and bug fixes

### Backend
- **S1 — Server-side order pricing.** `POST /api/order/place` now accepts only `items: [{ productId, size, quantity }]` and `address`. The server looks up each product, checks the size is offered, adds the delivery fee, and saves a snapshot of name, price and image on the order. Any `amount` the client sends is ignored.
- **S2 — Rate limiting behind nginx.** Added `app.set("trust proxy", …)`, controlled by the new `TRUST_PROXY` env var (default `1`).
- **S3 — Input validation.** New `backend/utils/validate.js`. Every endpoint checks types, lengths and formats and returns `400` with a clear message instead of crashing or saving bad data. Turned on `mongoose.set("sanitizeFilter", true)`.
- **Auth middleware** now puts the user ID on `req.userId` instead of writing into `req.body`. This works even when a request has no body.
- **Emails are lowercased** at registration and login (part of S9).
- **Admin password check** is now constant-time.
- **S14 — Order statuses** limited to: Order Placed, Packing, Shipped, Out for delivery, Delivered, Cancelled.
- **S6 — CORS** refuses all cross-origin requests when `ALLOWED_ORIGINS` is empty (it used to allow every origin), and logs a warning at startup.
- **S7 — Uploads.** JPEG, PNG or WebP only, max 5 MB each, max 4 files. Temp files get random names and are deleted even when the upload fails. Upload errors now return a clear `400` message.
- **Cart:** adding an item now checks that the product exists and offers that size; quantities limited to 1–20 per line. Removing an item of a deleted product still works.
- **Orders:** the order schema now has typed `items` and `address`, plus an index on `userId`. Old orders still load and display.
- **Product removal** returns `404` if the product doesn't exist.
- JWTs are verified with the algorithm pinned to HS256. JSON request bodies are limited to 100 KB.
- New files: `backend/config/shop.js` (delivery fee, statuses, categories, sizes, limits) and `backend/utils/validate.js`.
- New env var `TRUST_PROXY` in `backend/.env.sample`.

### Frontend (store)
- Checkout sends only product IDs, sizes and quantities (matches S1).
- **B1:** cart page no longer crashes when a product in the cart was deleted; those items are skipped.
- Cart: the delete (bin) button now removes the line from the screen; before, it stayed with quantity 0.
- Cart: if the server refuses a change, the store shows the reason and reloads the saved cart.
- **B2:** "Related products" links now work and update when you move between products; the current product is no longer listed as related to itself.
- **B5:** removed the hard-coded fake star rating and "(122)" review count.
- **B6:** the Description tab shows the product's real description; the empty "Reviews" tab is removed.
- **Currency switched to Sri Lankan Rupees** (`Rs.`) in the store and admin, per the owner's decision.
- Cart totals now always show two decimals correctly (e.g. `Rs. 1,250.00`). Before, `.00` was added after the number, so 19.99 showed as "19.99.00". Fixed the "CART TUTALS" heading typo.

### Admin
- **B4:** logs out automatically when the API answers 401 (expired or invalid token).
- Added "Cancelled" to the order status dropdown.
- Prices are shown in `Rs.`, and the Add Product form says "Price (Rs.)".

### Docs
- Added `docs/` with this changelog, [ROADMAP.md](ROADMAP.md) and [SECURITY_AUDIT.md](SECURITY_AUDIT.md).
- README: links to `docs/`, explains `ALLOWED_ORIGINS` and `TRUST_PROXY`, and marks HTTPS as **required**, with Certbot commands.

### How it was checked
- A controller test script with the database mocked. It covers: prices computed on the server; client prices ignored; injected `{"$ne": null}` objects rejected; wrong sizes, negative, decimal and too-large quantities; invalid phone and oversized fields; unknown order statuses; login and register edge cases; admin login; product validation. All passed.
- `vite build` passes for the store and the admin. The linters show no errors.
- **Not yet checked against a real database or in a browser.** Do a manual test before deploying: add to cart → checkout → order appears in admin → change its status.

### Known limitations
- Login and email lookup are case-insensitive through a MongoDB collation. That can't use the email index, which is fine for now; revisit with many users.
- If one of several product images fails to upload, the images already uploaded stay on Cloudinary (see S8).

### ⚠️ Deployment note
Backend and frontend must be deployed **together**. The new backend rejects the old checkout request format, and the old backend would trust the new frontend's request without a price. Deploy the backend first, then the frontend and admin straight after.
