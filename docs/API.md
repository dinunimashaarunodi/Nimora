# Nimora API reference

The backend API used by the store and the admin. It's for developers: a future developer, a mobile app, or anyone checking what the server accepts.

- **Live address:** `https://nimora-5c23.onrender.com`. On the free plan the first request after 15 quiet minutes takes about a minute.
- **Format:** JSON in, JSON out. Except where noted, every reply has `success: true | false`, and failed replies have a `message` that can be shown to the customer.
- **Code:** routes are in `backend/routes/`, logic in `backend/controllers/`, and shop settings (fee, sizes, districts) in `backend/config/shop.js`.

## Logging in

| Who | How to get a token | How to send it |
|---|---|---|
| Customer | `POST /api/user/login` or `/register` returns `token` | header `token: <token>` |
| Admin | `POST /api/user/admin` returns `token` | header `token: <token>` |

The **Access** column below uses these labels:

- **public:** no token needed.
- **customer:** a customer token is required.
- **admin:** the admin token is required.

A missing, expired or ended login gets `401` with `"Not Authorized. Please login again"`.

- Customer tokens last 7 days, and end early when the password changes, because the token carries a version number.
- Admin tokens last 1 day.

## Status codes

| Code | Meaning |
|---|---|
| 200 | OK. A few "already done" cases also return 200, e.g. setting a status the order already has. |
| 400 | The input is wrong. `message` says which field. |
| 401 | Not logged in, or the login has ended. |
| 403 | Logged in but not allowed, e.g. reviewing a product the customer hasn't received. |
| 404 | Not found, including hidden products for non-admins. |
| 409 | Conflict, e.g. not enough stock, a cancelled order changed, or a backward status move without confirming. |
| 413 | Image too large (over 5 MB). |
| 429 | Too many requests. Wait, then try again; the `RateLimit-*` headers say how long. |
| 503 | `/api/health` only: the database isn't answering. |

## Limits

| What | Limit |
|---|---|
| All `/api` requests | 1,000 per 15 minutes per address |
| Failed logins | 10 per 15 minutes per account, and 100 per address |
| Sign-ups | 10 per hour per address |
| Admin login, password reset/change, email confirmation | 20 per 15 minutes |
| Forgot password, resend confirmation | 5 per hour |
| Contact form, newsletter | 10 per hour |
| Checking a discount code | 20 per 15 minutes |
| Saving reviews | 20 per hour |
| Sitemap and link previews | 60 per minute |

Some daily email caps also apply (see `.env.sample`).

---

## Shop settings and status

| Method & path | Access | Input | Reply |
|---|---|---|---|
| `GET /` | public | – | the text `API Working`. Render's own health check uses this. |
| `GET /api/health` | public | – | `{ status: "ok", database: "ok" }`, or **503** `{ status: "down" }` if the database doesn't answer within 5 s. For uptime monitors; never cached. |
| `GET /api/config` | public | – | `deliveryFee`, `maxQuantityPerLine`, `catalog` (`{ Clothes: [...], Accessories: [...] }`), `sizes`, `oneSize`, `oneSizeCategories`, `districts` (25), `country` |
| `GET /sitemap.xml` | public | – | XML sitemap of the store's pages and visible products |
| `GET /share/product/:id` | public | – | a small HTML page with the product's photo, name and price for WhatsApp/Facebook link previews. Vercel sends link-preview bots here. |

## Customer account (`/api/user`)

| Method & path | Access | Input | Reply |
|---|---|---|---|
| `POST /register` | public | `name`, `email`, `password` (8+ characters). `website` must be empty: it's a hidden field for catching bots. | `token`. A confirmation email is sent. |
| `POST /login` | public | `email`, `password` | `token` |
| `POST /admin` | public | `email`, `password` (the owner's, from Render settings) | `token` (admin) |
| `GET /me` | customer | – | `user: { name, email, emailVerified, ... }` |
| `POST /verify-email` | public | `token` (from the email link) | `message` |
| `POST /resend-verification` | customer | – | `message` |
| `POST /forgot-password` | public | `email` | always the same `message`, so it doesn't reveal whether the email has an account |
| `POST /reset-password` | public | `token` (from the email), `password` | `message`, new `token` |
| `POST /change-password` | customer | `currentPassword`, `newPassword` | `message`, new `token`. Other devices are logged out. |
| `POST /profile` | customer | `name` | `name` |
| `GET /addresses` | customer | – | `addresses` |
| `POST /addresses/save` | customer | `address` (see [Address](#address)); `id` to edit one | `addresses` |
| `POST /addresses/remove` | customer | `id` | `addresses` |
| `GET /wishlist` | customer | – | `wishlist` (product ids, newest first) |
| `POST /wishlist/toggle` | customer | `productId` | `saved` (true/false) |

## Products (`/api/product`)

| Method & path | Access | Input | Reply |
|---|---|---|---|
| `GET /list` | public / admin | – | `products`, newest first. **Public:** hidden products left out; stock per size capped at 20, so exact stock stays private; kept in server memory for up to 60 s and cleared at once by any product change; `Cache-Control: no-cache` with an ETag (an unchanged list gets `304`). **Admin token:** every product with exact stock; `private, no-store`. |
| `GET /single/:productId` | public / admin | – | `product`, with the same public/admin rules. Hidden products get 404 for non-admins. (`POST /single` with `productId` still works for older pages.) |
| `POST /add` | admin | form-data: `name`, `description`, `price`, `category`, `subCategory` (must belong to the category), `sizes` (JSON list; "One size" alone or S–XL), `stock` (JSON `{ size: count }`), `bestseller`, `hidden`, files `image1`–`image4` (JPG/PNG/WebP, max 5 MB, at least 1) | `message` |
| `POST /update` | admin | form-data: `id`, any fields from `/add`. `stockBase` is the stock shown when the form opened; only the difference is applied, so orders placed meanwhile aren't undone. New `imageN` files replace that slot. | `message` |
| `POST /visibility` | admin | `id`, `hidden` (true/false) | `message` |
| `POST /remove` | admin | `id` | `message`. Its reviews and unused images are deleted; past orders keep their copy. |

## Cart (`/api/cart`)

| Method & path | Access | Input | Reply |
|---|---|---|---|
| `GET /get` | customer | – | `cartData` (`{ productId: { size: quantity } }`). Never stored by the browser. (`POST /get` still works for older pages.) |
| `POST /add` | customer | `itemId`, `size` | `message`. Adds one in a single atomic update, so quick taps all count. 409 if over stock, 400 if more than 20 of one item. |
| `POST /update` | customer | `itemId`, `size`, `quantity` (0 removes it) | `message`. Changes only that line. |
| `POST /merge` | customer | `cartData` (the cart built before logging in) | merged `cartData` |

Sizes may only contain letters, digits and spaces (they become part of the database path).

## Orders (`/api/order`)

| Method & path | Access | Input | Reply |
|---|---|---|---|
| `POST /check-coupon` | customer | `items`, `couponCode` | `code`, `description`, `subtotal`, `discount`, `deliveryFee`, `total` |
| `POST /place` | customer | `items: [{ productId, size, quantity }]`, `address` (see [Address](#address)), `couponCode` (optional), `saveAddress` (true to save it), `requestId` (8–64 letters, digits or `-`; one per checkout) | `orderId`, `amount`. **Prices, discount and the Rs. 350 delivery fee are worked out by the server.** Taking stock, counting the code use, saving the order and emptying the cart happen in one transaction: all or nothing. Sending the same `requestId` again returns the first order with `alreadyPlaced: true`, so retrying after a dropped connection never makes two orders. |
| `GET /userorders` | customer | – | `orders` (the customer's own). Never stored by the browser. (`POST` still works for older pages.) |
| `GET /detail/:orderId` | customer | – | `order` (only the customer's own). Never stored by the browser. (`POST /detail` with `orderId` still works for older pages.) |
| `POST /cancel` | customer | `orderId` | `message`. Only while "Order Placed"; stock and the code use are returned in the same transaction. |
| `GET /list` | admin | – | `orders`, newest first |
| `GET /stats` | admin | – | dashboard figures: periods, daily sales, top products, items needing attention |
| `POST /status` | admin | `orderId`, `status`, `allowBackward` (optional, `true`) | `message`. See [Order steps](#order-steps). |
| `POST /tracking` | admin | `orderId`, `courier`, `trackingNumber` (up to 60 characters each; empty clears it) | `message` |

### Order steps

`Order Placed → Packing → Shipped → Out for delivery → Delivered`, or `Cancelled` from any step.

- **Forward:** a step can move forward, skipping steps if needed.
- **Backward:** returns **409** with `needsConfirm: true` unless `allowBackward: true` is sent. The admin page asks first, then sends it.
- **Cancelled is final:** cancelling returns the stock and the discount-code use, and the order can't change afterwards.
- **Cash on delivery:** an order becomes `payment: true` with a `paidAt` date when it reaches "Delivered". Moving it back from Delivered makes it unpaid again; cancelling leaves the payment as it was.
- **Emails:** the customer is emailed for Shipped, Out for delivery, Delivered and Cancelled, but not for a backward correction.
- **History:** every change is added to `statusHistory: [{ status, at, by }]`.

### Address

`firstName`, `lastName`, `email`, `phone` (7–20 digits, spaces, `+ ( ) -` allowed, e.g. 0771234567), `street`, `city`, `state` (one of the 25 **districts**, any capitalisation), `zipcode` (optional, 5 digits). `country` is always set to "Sri Lanka".

## Discount codes (`/api/coupon`, admin)

| Method & path | Input | Reply |
|---|---|---|
| `GET /list` | – | `coupons` with uses |
| `POST /save` | `code` (3–20 letters/digits/`-`, new codes only), `type` (`percent` or `fixed`), `value` (1–90 for percent), `maxDiscount` (percent only), `minOrder`, `expiresAt` (`YYYY-MM-DD`, ends that day in Sri Lanka), `usageLimit`, `perCustomerLimit`, `active`, `note`; `id` to edit one | `message` |
| `POST /toggle` | `id`, `active` | `message` |
| `POST /remove` | `id` | `message` |

Codes come off the items only; delivery is always charged.

## Reviews (`/api/review`)

| Method & path | Access | Input | Reply |
|---|---|---|---|
| `GET /list?productId=…` | public | – | `reviews` (visible ones), `summary` (`count`, `average`, star breakdown) |
| `GET /mine?productId=…` | customer | – | (`POST /mine` with `productId` still works for older pages.) `canReview` (only after an order with it is Delivered) and the customer's review, if any |
| `POST /save` | customer | `productId`, `rating` (1–5), `comment` | `message`. One review per customer per product; saving again edits it. |
| `POST /delete` | customer | `productId` | `message` |
| `GET /all` | admin | – | `reviews` (all, including hidden) |
| `POST /hide` | admin | `id`, `hidden` | `message` |
| `POST /remove` | admin | `id` | `message` |

## Contact form and newsletter

| Method & path | Access | Input | Reply |
|---|---|---|---|
| `POST /api/contact` | public | `name`, `email`, `phone` (optional), `message` | `message`. Saved for the admin, and emailed to the owner. |
| `GET /api/contact/list` | admin | – | `messages`, `unread` |
| `POST /api/contact/read` | admin | `id`, `read` | – |
| `POST /api/contact/remove` | admin | `id` | `message` |
| `POST /api/newsletter/subscribe` | public | `email` | `message` |
| `GET /api/newsletter/list` | admin | – | `subscribers`, `total` |
| `POST /api/newsletter/remove` | admin | `id` | `message` |

---

## Keeping this up to date

When a route is added or changed in `backend/routes/`, update this file in the same change. The automatic tests in `backend/tests/` show working examples of most calls.

Known differences from common API style, kept so the store, admin and server stay in step (R29, R33 in [SECURITY_AUDIT.md](SECURITY_AUDIT.md)):

- Some reads use POST.
- The login header is `token` rather than `Authorization: Bearer`.
- Ids go in the body rather than the URL.
