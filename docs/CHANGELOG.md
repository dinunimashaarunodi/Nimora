# Changelog

A dated log of what has been done. Newest first.
IDs (`S1`, `B2`, …) refer to [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

---

## 2026-12-30 — Phase 4: cart and checkout can't half-happen (R27, R16), reads are GET (R29)

Approved by the owner.

- **R27 — Quick taps all count:** "Add to cart" now adds one with a single database update to that line only, while it is below the stock and the 20-per-item limit. Before, the whole cart was read and written back, so two quick taps (or two open tabs) could overwrite each other. Changing a quantity or removing a line also touches only that line. Tested: 8 taps at the same moment → 8 in the cart; 5 taps on an item with 3 left → exactly 3.
- **R16 — Checkout is all or nothing:** taking the stock, counting the discount-code use, saving the order and emptying the cart now happen in one MongoDB transaction. If anything fails, or the server stops halfway (crash, restart, free plan going to sleep), none of it is kept. Cancelling (stock and code use returned) and status changes (with "paid" on delivery) are transactions too.
- **R16 — A once-per-customer code can't be used twice at once:** three orders with the same code placed at the same moment by one customer → only one gets the discount. (The previous code failed this test.)
- **R29 — Reads use GET:** product details, cart, my orders, order details and "my review". Customer data is sent with `Cache-Control: private, no-store`. The old POST addresses still work, so store pages opened before the update keep working; remove them in a later version.
- Sizes in a cart may only contain letters, digits and spaces.
- New test file `backend/tests/cart-checkout.test.mjs` (part of `npm test`): parallel taps, stock and limit under parallel taps, a merge at the same moment as a tap, the coupon race, and failures injected halfway through checkout, cancelling and status changes.
- Checked in Chrome: every changed store and admin page, and 3 quick taps on "Add to cart" saved 3.
- **Deploy:** push and merge into `main` as usual. No new settings. Atlas supports transactions on every plan, including the free one.

---

## 2026-12-30 — Phase 4, group 4: order steps, payment on delivery, 404 page, security headers, cached product list, API reference, uptime check

Approved by the owner (R6, R7, R8, R9, R30, R31, R34, R13 in [SECURITY_AUDIT.md](SECURITY_AUDIT.md)).

- **Live bug found and fixed: the store's Collection page was blank.** A group 2 change (R20) used the chosen categories one line before they were defined, so the page crashed for every visitor once group 3 was deployed. Found with a headless-Chrome check of every page; it's fixed in `frontend/src/pages/Collection.jsx`. The store's lint now has `no-use-before-define`, which flags this mistake.
- **Admin on phones:** the page area next to the sidebar was wider than a phone screen (the product list stuck out by 46 px). It now fits; wide tables scroll inside their box.
- **R7 — Order steps go forward:** Order Placed → Packing → Shipped → Out for delivery → Delivered. Skipping ahead is fine. Going back (e.g. a wrong click) asks "Move order NIM-1001 back from Delivered to Shipped?" first; the server refuses a backward move that wasn't confirmed (`allowBackward`, 409). A correction backwards sends the customer no email.
- **R6 — Cash on delivery is marked paid when Delivered:** `payment` becomes true with a `paidAt` date, shown in the admin. Moving an order back from Delivered makes it unpaid again (the admin is warned); cancelling leaves the payment as it was.
- **R8 — "Page not found" page** in the store, for mistyped or old links, with buttons to the collection and home. Kept out of Google.
- **R9 — Security headers on both Vercel sites** (`frontend/vercel.json`, `admin/vercel.json`):
  - Content-Security-Policy: only the site's own scripts; images from Cloudinary; API calls only to the Render backend; fonts from Google Fonts (store).
  - The sites can't be shown inside other sites.
  - nosniff, a referrer policy, and camera/microphone/location turned off.
  - Built files are cached for a year (their names change on every build).
  - The admin also sends `X-Robots-Tag: noindex`, has a `noindex` tag and a `robots.txt` that blocks everything.
  - Tested in headless Chrome on every page: nothing blocked.
  - **If the backend address ever changes**, update `connect-src` in both `vercel.json` files too.
- **R30 + R31 — Product list:**
  - The public list is kept in server memory for up to 60 seconds, and any product change (edit, order, review, hide, delete) clears it at once.
  - Browsers re-check it cheaply (an unchanged list gets "304 unchanged").
  - Customers now see stock capped at 20 per size, so "Only 3 left" still works but your real stock levels stay private. The admin still sees exact numbers, never cached.
  - The full list is still sent at once (R12, fine for hundreds of products).
- **R13 — Uptime check:** new `GET /api/health` answers 200 only when the server *and* the database respond, otherwise 503. Steps for a free UptimeRobot email alert are in [DEPLOY_RENDER.md → Uptime alert](DEPLOY_RENDER.md#uptime-alert-free). Error logging (e.g. Sentry) is still open.
- **R34 — API reference:** new [API.md](API.md) lists every endpoint: access, inputs, replies, limits, order steps.
- **Tests:** new checks for order steps, payment on delivery, the stock cap, admin-only exact stock, and the cache clearing. All 8 backend test files pass.
  - Against a real local server: the health check (up, then database stopped → 503) and product-list headers.
  - In headless Chrome: every store page (logged in and out, desktop and phone widths) and every admin page, plus the Orders "move back?" flow.

---

## 2026-12-29 — Phase 4, group 3: order numbers, order history and tracking, hiding products, Sri Lankan addresses

Approved by the owner (R23, R24, R26, R28 in [SECURITY_AUDIT.md](SECURITY_AUDIT.md)).

- **R24 — Readable order numbers:** new orders are numbered **NIM-1001, NIM-1002…** (an atomic counter, `models/counterModel.js`, so two orders never share a number). Used in the store, the admin (also searchable) and every email. Orders from before keep their short code (e.g. #5F3A9C21).
- **R23 — Order history and tracking:**
  - Every order records each step with its date and who made it (`statusHistory`): placed, packing, shipped, out for delivery, delivered or cancelled. Choosing the same status twice doesn't repeat a step.
  - The customer's order page shows the date under each step; the admin order list shows each step with its time.
  - New **Courier** and **Tracking number** boxes on each order in the admin (`POST /api/order/tracking`). The customer sees them on their order page, and they are included in the "Shipped" and later emails. Tip: fill them in before choosing "Shipped". (No courier is chosen yet; when one is, the number can link to their tracking page.)
- **R26 — "Show in store" switch:** products can be hidden instead of deleted (admin → List Items → **Hide**/**Show**, or the "Show in store" box on the product form). A hidden product isn't listed, can't be opened, added to a cart or bought, and is left out of the sitemap and link previews; its stock, reviews and past orders stay. The admin still sees it (marked "Hidden"). Deleting now suggests hiding instead.
- **R28 — Sri Lankan address form:** checkout asks for the **district** (a list of all 25) instead of "State", the **postal code is optional** (5 digits if given), and the country is always Sri Lanka. The server checks the same rules, also for saved addresses. Older saved addresses with a province or other text ask the customer to choose the district.
- **Also fixed:** the home page's "Latest collection" showed the 10 *oldest* products; products now come newest first.
- **Tests:** new `tests/orders-catalog.test.mjs` (numbers, including 10 orders at once; history; tracking; hidden products everywhere; addresses). All 8 test files pass; store and admin build.

---

## 2026-12-29 — Phase 4, group 2: indexes, email outbox, faster images, login limits, new catalog

Approved by the owner (R22, R18, R3, R4, R5, R20 in [SECURITY_AUDIT.md](SECURITY_AUDIT.md)).

- **R22 — Database indexes** for orders (by date, by status, per customer), products (by date, by category) and new customers. Render builds them on the next start.
- **R18 — Email outbox.** Every email is saved first (`models/emailModel.js`), sent at once, and if Brevo fails it is retried after 1 min, 5 min, 30 min, 2 h and 6 h, then given up. An email cut off by a restart is picked up again. Brevo refusing an address (HTTP 400) is given up at once. The server checks the outbox every minute (on Render's free plan, as soon as it wakes). Sent and failed emails are deleted after 30 days. The admin dashboard's "Needs attention" shows failed and waiting emails.
- **R4 — Fake sign-ups can't use up the daily emails.** Confirmation emails are limited to 100 a day (`VERIFY_EMAILS_PER_DAY`) and contact-form notifications to 50 (`CONTACT_EMAILS_PER_DAY`); accounts are still created and customers can ask for a new link later. Order, password and owner emails are never limited. Sign-ups: 10 per hour per internet address, and a hidden field that bots fill in.
- **R5 — Login limits per account.** 10 wrong passwords on one account → that account waits 15 minutes ("…or reset your password"), from any number of addresses. Per internet address: 100 failed logins per 15 minutes. Successful logins never count. The general API limit is now 1,000 requests per 15 minutes per address. Other customers on the same mobile network address are no longer blocked. The admin login keeps its strict limit.
- **R3 — Much smaller images.**
  - Product photos are requested from Cloudinary at the size shown (`f_auto,q_auto,w_…`: WebP/AVIF, auto quality) — 600 px on product cards, 1200 px on the product page, 200–300 px thumbnails; lazy loading below the top of the page.
  - New uploads are stored at most 2000 × 2000 px.
  - Page pictures converted to WebP: home picture 1,535 KB → 43 KB, About 1,173 → 112 KB, Contact 1,037 → 64 KB, logo 321 → 23 KB (same look).
- **R20 — New catalog, in one place.** `backend/config/shop.js` now holds: **Clothes** (Tops, Dresses, Skirts & Pants, Sarees) and **Accessories** (Bags, Jewellery, Scarves); sizes **S, M, L, XL** and **One size** (never combined with other sizes). The store's filters and the admin form read them from `/api/config`. A sub-category must belong to its category. In the admin, choosing Accessories picks "One size". Products saved with an old category or size (e.g. Men, XXL) show a yellow note in the admin until they are changed.
- **Wording:** store titles, Google description, footer and About page now say women's clothing and accessories (no more "men, women and kids").
- **Tests:** outbox retries, giving up, restarts and daily limits; the bot field; one-size accessories end to end; category/size rules; real-server check of the login and sign-up limits. All 7 test files pass; store and admin build.

---

## 2026-12-29 — Phase 4, group 1: checks green, stock edits, retry-safe checkout, backups

Approved by the owner from Review 2 ([SECURITY_AUDIT.md](SECURITY_AUDIT.md), R1, R2, R32, R10).

- **R1 — GitHub checks green again.** axios 1.20 → 1.23 in the store and admin (advisory GHSA-26pv-57r2-4g6r), plus a dev-only `semver` fix in the store. All three apps: 0 known vulnerabilities. The `copilot/fix-admin-github-actions-job` branch is no longer needed (it only fixed the admin).
- **R2 — Saving a product no longer overwrites stock.** The edit form now also sends the stock it showed when it was opened (`stockBase`), and the server applies only the change typed, as an atomic `$inc`. Example: form opened at M = 4, 1 sold meanwhile, admin types 6 → saved as 5 (4 − 1 + 2), not 6. Stock never goes below 0. New sizes are set as typed; removed sizes are dropped. Older admin versions (no `stockBase`) behave as before. The form explains this under the stock boxes.
- **R32 — A retried checkout never makes a second order.** The store sends a checkout id (`requestId`, kept for the tab until the order succeeds). If the same id arrives again, even two copies at the same moment, the server answers with the order it already saved: one order, stock and discount code taken once. A unique index on (customer, checkout id) guarantees it. When the store gets no answer at all, it now says retrying is safe.
- **R10 — Database backups.** `npm run backup` saves every collection to `backend/backups/db-<date>/` (Extended JSON, so IDs and dates are exact). `npm run restore -- <folder>` puts it back: dry run first, refuses to write over existing data unless `--replace` is given. See README → Backups.
- **Tests:** new cases for edits during sales and for retried/parallel checkouts; new `tests/backup.test.mjs` (backup → restore into a second database → compare). All 7 test files pass; store and admin build.

---

## 2026-12-12 — Phase 3 (part 2): discount codes and product reviews

**Discount codes** (admin → **Discounts**, `/api/coupon/*`)
- Two kinds, as decided: **% off** (1–90%, with an optional maximum in rupees) and **a fixed amount off** (e.g. Rs. 300). There is no free-delivery code: discounts come off the items only, and the Rs. 350 delivery fee is always charged.
- Optional settings: minimum order (items total), last day it works (end of that day, Sri Lanka time), total number of uses, uses per customer (default 1; cancelled orders don't count), a private note.
- The admin list shows each code's status (Active / Off / Expired / Used up), how often it was used, and how many rupees it has given away. Codes can be edited, turned off or deleted; a code that has been used can't be renamed. Past orders keep their own copy of the discount.
- **Checkout:** an "Apply" box checks the code on the server and shows the discount before ordering. The server checks again when the order is placed and works out the price itself. If two customers take the last use of a code at the same time, only one gets it.
- Cancelling an order (by the customer or the admin) gives the use back to the code.
- The discount shows on the order page, in the admin order list and in order emails.
- Rate limit: 20 code checks per 15 minutes per visitor, so codes can't be guessed by trying many.

**Product reviews**
- **Only customers whose order was delivered** can review that product (decided by the owner). One review per customer per product; they can edit or delete it. A delivered order's page has a "Write a review" link for each item.
- Reviews show **straight away** in the store, under a new **Reviews** tab on the product page, with the average, a 5-to-1 star breakdown and "✓ Verified buyer". The customer's name is shown as first name + initial (e.g. "Nimasha A.").
- Stars and the review count also show under the product name and on product cards.
- Admin → **Reviews**: see every review (filter by 1–2 stars or hidden), **Hide** (removed from the store and the rating) or **Delete**.
- Deleting a product deletes its reviews. Rate limit: 20 review saves per hour per visitor.

**Checks:** a new test file (`backend/tests/coupons-reviews.test.mjs`) covers code rules, limits, the last-use race, cancellation, totals and the delivered-only rule. All 6 test files pass; the real server was also started and the new routes checked. Store and admin build cleanly.

---

## 2026-12-12 — Phase 3 (part 1): dashboard, SEO, profile, wishlist, automatic tests

**Sales dashboard** (admin home page, `GET /api/order/stats`)
- **Main figure: sales in the last 30 days.** Next to it:
  - today, the last 7 days, and the average order
  - items sold
  - cash collected (Delivered orders only, since payment is cash on delivery)
  - customers, and new customers in the last 30 days
- **Daily sales chart** for 30 days, with hover details and a "Show table" view.
- **Best sellers** (30 days), **low stock** (sizes with 5 or fewer left, each linking to Edit), and order counts by status.
- **"Needs attention" box:**
  - new orders to pack
  - unread messages
  - low stock
  - products with no stock entered
- Days follow Sri Lanka time. Cancelled orders never count as sales.

**SEO and link previews**
- **Every store page sets its own title and description** (e.g. "Linen Shirt | Nimora", using the product's own description), so Google shows useful results.
- **`/sitemap.xml`** lists the main pages and every product (made by the backend, and served on the store address through `frontend/vercel.json`). **`robots.txt`** points to it and keeps personal pages (cart, orders, login…) out of search results.
- **Link previews:** when a product link is shared on WhatsApp, Facebook, Telegram and similar apps, the preview shows the product name, price, description and photo (`/share/product/:id`). People who open the link go straight to the normal product page.
  - Other links show a new 1200×630 share image made from the landing picture (`og-image.jpg`, 58 KB).
  - **Limitation on Render's free plan:** if the backend is asleep, the app may give up before it wakes (about a minute), and show no preview.
- **If the shop gets its own domain:** `https://nimora-two.vercel.app` is written in `frontend/index.html` and `frontend/public/robots.txt`, and the backend address is in `frontend/vercel.json`. Change them then.

**Customer accounts**
- **My Profile** (`/profile`):
  - change your name
  - see whether your email is confirmed
  - see and delete saved addresses
  - change your password (logs out other devices; you stay logged in)
- **Saved addresses** (up to 5): at checkout, choose a saved address with one tap. "Save this address for next time" is ticked by default; duplicates aren't saved twice, and a full address book never stops an order.
- **Wishlist:** a ♡ on every product card and a SAVE button on the product page, plus the `/wishlist` page. It's saved on the account, so it needs a login (guests are asked to log in). Deleted products drop out automatically. Limit: 100.
- **Menus:** the account menu now has My Profile, Orders, Wishlist and Logout. The phone menu also gained My Profile, My Orders, Wishlist and Login/Logout, which were missing on phones.

**Security fix:** logging out other devices after a password change or reset now uses a **version number** on the account instead of a time. Before, a login made in the *same second* as the change could survive it; a new test caught this. Existing logins keep working.

**Automatic tests in the project**
- The tests that lived only on this computer are now in `backend/tests/` (5 files). Run them with `npm test` in `backend`; they use a temporary MongoDB that is downloaded the first time.
- **GitHub Actions** (`.github/workflows/ci.yml`) runs them on every push and pull request. It also runs security audits, and builds and lints the store and admin. **A red ✗ on GitHub means something broke.** It doesn't deploy anything.
- **New tests** cover:
  - profile, password change and sessions
  - saved addresses: limits, duplicates, editing, checkout saving
  - wishlist, including deleted products
  - all dashboard numbers
  - sitemap and preview pages, including escaping

  All 5 test files pass. Also checked over real HTTP: the dashboard is admin-only, an old login is refused after a password change, and the sitemap and preview pages answer. Both apps build; no new lint warnings. *Not yet pushed.*

---

## 2026-12-12 — Phase 2: emails, password reset, contact form, newsletter

**Decisions (owner):**
- No domain for now, so emails go through **Brevo** (free, 300 a day), sent from the shop Gmail. Render's free plan blocks SMTP, so Gmail can't send directly.
- Policies will be written later.
- The newsletter and contact form should work.

**Emails** (`backend/utils/mailer.js`, `emailTemplates.js`)
- **Brevo is called from the backend.** Email is **optional**: without `BREVO_API_KEY` and `MAIL_FROM`, every email is skipped and logged, and the shop works as before. A failing or slow Brevo never breaks checkout or sign-up: emails are sent in the background with a 10-second limit.
- **Customers get:**
  - email confirmation at sign-up and password reset
  - "password changed" notice
  - order received, with items, total and address
  - Shipped, Out for delivery, Delivered and Cancelled updates ("Packing" is skipped to keep emails few)
- **The owner gets** (at `ORDER_NOTIFY_EMAIL`) new orders, customer cancellations and contact messages. Replying to a contact email goes to the customer.
- **Safety:**
  - All customer text in emails is escaped.
  - Logs show only the start of addresses (`di…@gmail.com`).
- **Setup steps for the owner:** [DEPLOY_RENDER.md → Turn on emails](DEPLOY_RENDER.md#turn-on-emails-brevo-free).

**Password reset** (`/forgot-password`, `/reset-password`)
- "Forgot your password?" on the login page now works.
- The link is valid for **30 minutes** and works once. Only a hash of its secret is stored, so a database leak doesn't hand out working links.
- **The answer is always the same**, whether or not an account exists, so the form can't be used to find out who's a customer.
- **Limits:** 5 requests an hour per visitor, and one email a minute per account.
- **A reset logs out every other device:** login tokens issued before the change stop working. The customer is logged in on the device they reset from. The secret is removed from the address bar as soon as the page opens.

**Email confirmation (S9)**
- New accounts get a "Confirm your email" link, valid 24 hours.
- My Orders shows a reminder with **Send link again** until the email is confirmed.
- A password reset also confirms the email.
- **Not required to order:** the shop is cash on delivery and phones customers, so confirmation only makes sure order emails and password reset reach them. It can be made required later.

**Login sessions**
- The login check (`middleware/auth.js`) now also refuses tokens of deleted accounts, and tokens issued before the last password change.

**Contact form and newsletter**
- **Contact page:** a form (name, email, optional phone, message). Messages are saved, and they appear in the new admin page **Messages**: new/read, reply by email, call, delete. The owner is also emailed if email is set up.
- **Newsletter box** (Home, About, Contact) now saves the email. New admin page **Subscribers**: list, remove, **Copy all emails**, and **Download CSV** to import into Brevo when you want to send a newsletter.
- **Spam protection:**
  - a hidden field that bots fill in, whose submissions are quietly dropped
  - 10 form sends an hour per visitor
  - length limits on every field
- New endpoints:
  - `POST /api/contact`
  - `POST /api/newsletter/subscribe`
  - admin-only list, read and remove endpoints

**Tests:** new real-database tests (16 emails captured through a fake Brevo). They cover:
- sign-up, confirmation and resend limits
- password reset: same answer for unknown emails, expiry, single use, old sessions logged out
- order, status and cancellation emails, and HTML escaping
- newsletter duplicates and bots; contact validation, bots and read/delete
- email turned off, and Brevo failing

Also checked over real HTTP: the admin-only lists refuse customers, and the rate limits trigger at the 6th reset and the 11th form send. All earlier tests still pass. Both apps build, with no new lint warnings. *Not yet pushed.*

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
