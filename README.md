<p align="center">
  <img src="frontend/public/landing.png" alt="Nimora – Live your story" width="720">
</p>

<h1 align="center">Nimora</h1>
<p align="center">A full-stack e-commerce platform for a Sri Lankan clothing brand: customer store, admin dashboard and REST API.</p>

<p align="center">
  <a href="https://nimora-two.vercel.app">Live store</a> ·
  <a href="docs/CHANGELOG.md">Changelog</a> ·
  <a href="docs/ROADMAP.md">Roadmap</a> ·
  <a href="docs/API.md">API reference</a>
</p>

<p align="center">
  <img src="https://github.com/dinunimashaarunodi/Nimora/actions/workflows/ci.yml/badge.svg" alt="CI">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/Express-5-000000?logo=express" alt="Express 5">
  <img src="https://img.shields.io/badge/MongoDB-Mongoose_9-47A248?logo=mongodb&logoColor=white" alt="MongoDB">
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4">
</p>

---

## Screenshots

| Store home | Collection with filters | Product page |
|---|---|---|
| ![Store home](docs/screenshots/home.png) | ![Collection with filters](docs/screenshots/collection.png) | ![Product page](docs/screenshots/product.png) |

The live store runs on Render's free plan, so the first visit can take up to a minute while the API wakes up. The admin dashboard is private and needs the owner's login.

## Features

### Customer store
- Product catalog with search, category filters and related products
- Sizes with **stock tracked per size**; "out of stock" shown live
- Cart that works as a guest and **merges into the saved cart on login**
- Checkout with **discount codes** (% off or fixed amount), delivery fee from the server, Cash on Delivery
- Order history, order detail page, and cancellation while an order is still "Order Placed"
- **Verified-buyer reviews**: only customers whose order was delivered can review a product
- Wishlist, saved addresses, profile, change password
- Sign-up email verification, **password reset by email**, order confirmation and shipping-update emails
- SEO: page titles and descriptions, `sitemap.xml`, `robots.txt`, link previews for WhatsApp and Facebook

### Admin dashboard
- **Sales dashboard**: revenue, orders per day, top products, low stock, orders needing attention
- Add, edit and remove products, with images stored on Cloudinary
- Order management with search, status filter and status updates
- Discount code manager (limits, expiry, uses per customer, usage stats)
- Review moderation (hide or delete), contact messages and newsletter subscribers

### Security and reliability
- **Prices are calculated on the server**; totals sent by the browser are ignored
- Input validation on every endpoint and MongoDB query-filter sanitising
- JWT auth, bcrypt password hashing, `helmet` headers, strict CORS allowlist
- Rate limits on the API, login, emails, coupon checks and reviews
- Safe handling of the last use of a discount code when two customers order at once
- Retry-safe checkout: a repeated request (dropped connection) never creates a second order
- Stock edits in the admin keep sales made while the form was open
- Email outbox with automatic retries, and daily caps so bots can't use up the email allowance
- Login limits per account (customers sharing a mobile network address don't block each other)
- Images served at the size shown, in WebP/AVIF, via Cloudinary
- Readable order numbers (NIM-1001), order history with dates, courier tracking numbers
- Hide products from the store without deleting them; Sri Lankan address form (25 districts)
- Order steps only move forward (going back needs confirming); cash-on-delivery orders marked paid on delivery
- Content-Security-Policy and other security headers on both sites; admin kept out of search engines
- Cached public product list (cleared on any change), with stock numbers capped so real stock stays private
- `/api/health` for uptime monitoring (server and database)
- Upload limits (5 MB, images only) and cleanup of unused Cloudinary images
- A written [security audit](docs/SECURITY_AUDIT.md) with each finding and its fix

## Tech stack

| Part | Technology |
|---|---|
| Store (`frontend/`) | React 19, Vite, Tailwind CSS 4, React Router 7, Axios |
| Admin (`admin/`) | React 19, Vite, Tailwind CSS 4 |
| API (`backend/`) | Node.js, Express 5, MongoDB Atlas with Mongoose 9, JWT, Multer, Cloudinary |
| Email | Brevo transactional email API |
| Testing and CI | Node test suites with `mongodb-memory-server`; GitHub Actions runs tests, lint, builds and `npm audit` on every push |
| Hosting | Store and admin on Vercel, API on Render |

## Architecture

```
 Customer ──► Store (React, Vercel) ─┐
                                     ├──► REST API (Express, Render) ──► MongoDB Atlas
 Owner ────► Admin (React, Vercel) ──┘              │
                                                    ├──► Cloudinary (product images)
                                                    └──► Brevo (emails)
```

## What I built

I started Nimora in April 2025 from a React e-commerce starter template: the basic store pages, cart and a simple Express API. Since then I have turned it into a working shop for my own clothing brand. My main work:

- **Made checkout safe.** The server now works out every order total itself, checks every request, and limits how fast anyone can call the login and order endpoints. I wrote up each problem I found and its fix in a [security audit](docs/SECURITY_AUDIT.md).
- **Built the shop features a real store needs:** stock for each size, discount codes, reviews from customers who actually received their order, a wishlist, saved addresses and a profile page.
- **Built the admin side:** a sales dashboard, product editing, order search and filters, discount and review management, and pages for contact messages and newsletter sign-ups.
- **Added emails:** sign-up verification, password reset, order confirmations and shipping updates, sent through Brevo.
- **Made it findable:** page titles and descriptions, a sitemap, and link previews when a product is shared on WhatsApp or Facebook.
- **Set up testing and deployment:** backend tests that run against a temporary database, GitHub Actions that test, lint, build and audit all three apps on every push, and hosting on Render and Vercel after moving off AWS EC2.

## Run it locally

You need Node.js 20.19 or newer, a MongoDB Atlas connection string and a Cloudinary account (both have free tiers).

```bash
# 1. API
cd backend
cp .env.sample .env      # fill in MONGODB_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, CLOUDINARY_*
npm install
npm run server           # http://localhost:4000

# 2. Store
cd ../frontend
cp .env.sample .env      # already points at localhost:4000
npm install
npm run dev              # http://localhost:5173

# 3. Admin
cd ../admin
cp .env.sample .env
npm install
npm run dev              # http://localhost:5174
```

Emails are optional. Without the Brevo variables the shop runs normally and skips emails. The full list of environment variables is in each app's `.env.sample`.

### Tests

```bash
cd backend
npm test
```

The tests start a temporary in-memory MongoDB and never touch a real database. They cover order pricing, stock, accounts and emails, coupons and reviews, the dashboard stats and SEO routes, and a backup-and-restore round trip.

### Backups

The free Atlas plan keeps no backups, so make your own (e.g. every week, and before big changes):

```bash
cd backend
npm run backup                                   # saves backend/backups/db-<date>/
npm run restore -- backups/db-<date>             # dry run: shows what it would do
npm run restore -- backups/db-<date> --yes       # restores into an empty database
```

Both need `MONGODB_URI` in `backend/.env` on your computer (the same value as in Render). Backups contain customers' personal details: keep them private (`backups/` is git-ignored).

## Deployment

- API on Render: [docs/DEPLOY_RENDER.md](docs/DEPLOY_RENDER.md) (Blueprint in [`render.yaml`](render.yaml)); endpoints in [docs/API.md](docs/API.md)
- Store and admin on Vercel: import the repo twice, with root directory `frontend` and `admin`, and set `VITE_BACKEND_URL` to the API's URL. Both include a `vercel.json` with the SPA rewrite and security headers; if the API address changes, update `connect-src` there too.

## Roadmap

- Online payments with PayHere (LKR)
- Server-side search and pagination for the catalog
- Admin accounts with roles and 2FA
- Error monitoring and structured logs

See [docs/ROADMAP.md](docs/ROADMAP.md) for the full plan.

## License

MIT. See [LICENSE](LICENSE).
