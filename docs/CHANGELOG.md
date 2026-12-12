# Changelog

A dated log of what has been done. Newest first.
IDs (`S1`, `B2`, …) refer to [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

---

## 2026-12-12 — Phase 2: stock, editing products, order pages

**Stock per size**
- **Stock count for each size.** Each product can now store how many are left in each size (e.g. S 4, M 0, L 12). The admin "Add" and "Edit" forms have a stock box for every size chosen.
- **Stock is reserved when an order is placed.** The server reserves it in one database step per item, so two customers can't buy the last piece at the same time. If any item in an order is short, nothing is taken and the customer sees which item and how many are left.
- **Cancelling an order returns its stock.** Each order item records whether stock was taken, so stock is never returned twice.
- **Products added before this change, with no stock entered, still sell without limits.** The admin list marks them "Not set: edit to add stock".
- **Store:** sold-out sizes are greyed out and crossed through, and "Only 3 left" shows when 5 or fewer remain. Product cards get a **SOLD OUT** badge, and the add button changes to SOLD OUT when every size is gone. The cart and checkout check stock too, and adding to the cart is refused when there isn't enough.

**Admin**
- **Edit products** (`/edit/:id`, new **Edit** button in the list). You can change any field, replace any of the 4 images and update stock. Replaced images are deleted from Cloudinary, unless an old order still shows them. Backend: `POST /api/product/update`.
- **Product list:**
  - search box
  - stock per size, coloured red at 0 and orange at 5 or fewer, plus a "Sold out" badge
  - a confirmation before deleting; one click no longer deletes
- **Orders page:**
  - status filter with counts
  - search by name, phone, order number, city or product
  - the short order number the customer also sees (e.g. `#1A2B3C4D`)
  - a coloured status label, and a tap-to-call phone number
  - totals formatted as `Rs. 1,250.00`
- **Cancelling an order in the admin** asks for confirmation, because it returns the stock and can't be undone. A cancelled order can't be changed afterwards; it shows "Cancelled by customer/admin" and when.

**Customers**
- **Order detail page** (`/orders/:orderId`):
  - progress steps
  - items, total and delivery address
  - the shop's phone number for changes
- After checkout, customers go straight to their new order's page. "My Orders" is now a list of cards that open the detail page.
- **Customers can cancel** while the status is still "Order Placed". After that, the page tells them to call the shop. Backend: `POST /api/order/detail` and `POST /api/order/cancel`.
- **Guest cart is kept (B3).** Items added before logging in are saved in the browser and merged into the account cart on login. Quantities are capped at 20 per item and by stock, and invalid items are dropped. Backend: `POST /api/cart/merge`.
- **Empty and error states:**
  - "New collection coming soon" when there are no products
  - a "Try again" button if the products can't load
  - a loading message while they load
  - "This product is no longer available" for deleted products
- **Delivery fee comes from the server.** New `GET /api/config` returns the delivery fee and the 20-per-item limit, so the store no longer relies on its own copy.

**Tests:** new integration tests against a real MongoDB (in-memory). They cover:
- stock reserve and release
- two buyers racing for the last item
- rollback when one line fails
- customer and admin cancellation, cancelling twice, and changing a cancelled order
- product edit with image replacement
- guest-cart merge

The earlier Phase 1 and image tests still pass. The store and admin build with no lint warnings. *Not yet pushed.*

**Dependencies and security (S13):**
- Removed the unused `stripe` and `razorpay` packages and the unused payment logos; `nodemon` is now a development-only tool.
- **Upgraded Mongoose 8 → 9** (MongoDB driver 6.20 → 7.9). The old driver had a *high* advisory: under timeouts, one request could receive another user's database reply. It also had a *critical* one: the `mongodb+srv` lookup could be redirected outside the expected domain. Mongoose 8 has no fixed release. Node 20.19 or newer is now required (Render uses 22).
- `npm audit fix` in all three apps. **0 vulnerabilities in what runs live** (backend production packages, store, admin). Two moderate warnings remain in `nodemon`, which only runs on a developer's computer.
- Re-checked after the upgrade: all tests pass, and the real server starts against a test database and answers `/`, `/api/config` and the product list. CORS still works, and a `{"$gt": ""}` login attempt is refused.

**Deploy note:** the store calls the new backend routes (`/api/config`, `/api/cart/merge`, `/api/order/detail`, `/api/order/cancel`), so deploy the backend together with the store and admin. Render and Vercel both deploy from `main`, so one push does it.

---

## 2026-12-12 — "Add to cart" feedback

**Problem reported by the owner:** clicking "ADD TO CART" showed nothing on screen. The item was added, but the only sign was the tiny cart counter (8 px text). The selected size was shown only by a faint orange border.

**Changes (store):**
- **"Added to cart (size M)" message** with a **View cart** link, shown straight away. The server is updated in the background; if the server refuses, an error message explains why and the cart is reloaded.
- **The button turns green** and reads "✓ ADDED TO CART" for 1.5 seconds after each add. It's full width on phones.
- **Sizes:** the chosen size is black with white text, and its name appears next to "Select Size". Clicking add without a size shows a red "Please select a size" note under the sizes. Size buttons wrap onto a new line on small screens. Opening another product clears the previous size choice.
- **The 20-per-item limit** is checked before adding, so the screen and server can't disagree.
- **Cart counter** in the header is bigger (10 px, bold) and fits two-digit numbers.
- **Messages** close after 2.5 seconds, with at most 3 on screen and the newest on top.

**Checked:** `vite build` passes; no new lint warnings. *Not yet pushed.*

---

## 2026-12-12 — Render backend live; checks

**Addresses:**
- Backend (Render): https://nimora-5c23.onrender.com
- Store (Vercel project `nimora`): https://nimora-two.vercel.app
- Admin (Vercel project `nimora-vud8`): https://nimora-vud8.vercel.app

**Render required card verification** (temporary $1 hold) before creating the free service. The owner added a card; the service is on the Free plan. Check the hold is released (see ROADMAP).

**Live checks on the backend:**
- ✅ Running and reachable over HTTPS, with HSTS and nosniff headers. The first request took about 23 s (free plan waking up).
- ✅ Runs the new code: an invalid product ID gets `400 "Product is invalid"`.
- ✅ Connected to the new Atlas database: the product list is empty.
- ✅ `/api/client-ip` is off (`404`).
- ❌ **CORS:** neither the store nor the admin was allowed. Most likely `ALLOWED_ORIGINS` in Render has a trailing `/` or is missing a site. Fix: set it to `https://nimora-two.vercel.app,https://nimora-vud8.vercel.app`.
- ❌ **Vercel:** both the store and admin are still built with `VITE_BACKEND_URL=http://18.140.156.60` (the old EC2). Set it to `https://nimora-5c23.onrender.com` and redeploy.

**Fixed the same day (re-checked):**
- ✅ `ALLOWED_ORIGINS` corrected in Render. The store and admin are both allowed, including the preflight for `token` / `content-type` headers.
- ✅ Store redeployed with `VITE_BACKEND_URL=https://nimora-5c23.onrender.com`.
- ✅ Admin redeployed with the same value. The first attempt had saved the text `VITE_BACKEND_URL` as the value. The Vercel variable was re-created as type **Config**, because it's public by design; Vercel warned that `VITE_` values can't be Secret.
- ✅ Admin login endpoint answers (`401` for wrong credentials).
- **The whole chain is connected:** store/admin (Vercel, HTTPS) → backend (Render Singapore, HTTPS) → database (Atlas Mumbai). **Checkout should work again**, pending the manual test (guide step 8).

**Code:** `ALLOWED_ORIGINS` entries now have any trailing `/` removed (`backend/server.js`), so `https://site.vercel.app/` also works. *Not yet pushed.*

---

## 2026-12-12 — New database; backend region set to Singapore

- **Decision: start with a new, empty MongoDB Atlas database** (project `Nimora`, free M0 cluster; the owner created it in **AWS Mumbai**, the closest region to Sri Lanka). Render has no Mumbai region, so the backend runs in Singapore, the nearest one. The owner couldn't find the old database under a "Nimora" name. It most likely holds no real orders (the old live sites couldn't reach the backend over HTTP), and a new database cuts the old EC2 server off from the shop's data. Guide steps 2, 7 and 9 updated.
- **`render.yaml`:** `region: singapore`. Without it Render uses Oregon (USA), far from Sri Lankan customers and from the database. **This must be pushed to `main` before the Render service is created**; the region can't be changed on an existing service.
- Starter product images uploaded by the old seed script may still be in Cloudinary. Optional cleanup: Cloudinary → Media Library.

---

## 2026-12-12 — Code pushed; live status check

- The owner pushed `Nimasha` and merged it into `main` (pull request #1, merge commit `63a3554`).
- Vercel built both projects from `63a3554`, and **both builds succeeded**:
  - `nimora-vud8` = **admin dashboard**, public address https://nimora-vud8.vercel.app
  - `nimora` = **store**. Its public address still needs confirming: `nimora.vercel.app` redirects to `www.nimora.site`, which may not belong to us.
- **Findings:**
  - The live admin was built with `VITE_BACKEND_URL=http://18.140.156.60`, the old EC2 server over **plain HTTP**. Browsers block HTTPS sites from calling HTTP APIs, so the live admin most likely could never reach the backend. The Render move fixes this (HTTPS).
  - The old EC2 backend at `18.140.156.60` is **still running, with the old code**. An invalid product lookup returns `500`, not the new code's `400`. This confirms **S15**: it still trusts client prices and uses the same database. Cut it off by deleting its Atlas database user (guide step 9).
  - **Checkout is currently down:** the new store sends the new order format, and the old backend can't handle it. It works again once guide steps 2–5 are done.

---

## 2026-12-12 — Backend moves from AWS EC2 to Render

**Why:** the owner can't currently sign in to the AWS account, so the backend can't be updated there. Render deploys from GitHub, needs no server login, and gives HTTPS automatically.

- **`render.yaml`** (repo root): a Render Blueprint for the backend.
  - Free plan; builds from `backend/` on the `main` branch; `npm ci` then `npm start`.
  - Health check on `/`.
  - `JWT_SECRET` is generated by Render, `TRUST_PROXY=1`, Node 22.
  - Every other secret is typed into Render's dashboard and is never in git.
- **`docs/DEPLOY_RENDER.md`**: a step-by-step guide covering Atlas access, the Render setup, pointing Vercel at the new API, checking the IP setting, removing the old products from your own computer, testing, and cutting off the old EC2 server.
- **`GET /api/client-ip`**: a check that `TRUST_PROXY` is right on Render. It only exists while the env var `SHOW_CLIENT_IP=true` is set, and it shows visitors only their own IP.
- `backend/package.json` now requires Node 20 or newer (`engines`).
- README: Render is now the main backend deployment; the EC2 steps are kept for reference.

### How it was checked
- `server.js` started with a non-existent database: every import loaded, and it stopped only at the database connection, as expected.
- Render's proxy behaviour isn't officially documented. A community report says it appends to `X-Forwarded-For`, which suits `TRUST_PROXY=1`. Step 6 of the guide confirms it on the live service.

### Trade-offs accepted
- **Free plan sleeps** after 15 minutes without traffic; the first visitor then waits about 1 minute. Upgrade to a paid plan once the shop has regular customers.
- **Atlas must allow `0.0.0.0/0`**, because Render's free plan has no fixed IP. The database is protected by its own user and password (see S12).
- **New `JWT_SECRET`:** everyone is logged out once.

### Cost check
- The guide now explains costs. With `plan: free` this setup costs nothing. Render may ask for a card as an identity check (a temporary ~$1 charge that is reversed). Vercel's free Hobby plan is meant for non-commercial use, so check its terms before taking real orders.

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
