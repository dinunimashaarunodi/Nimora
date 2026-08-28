# Nimora — E-commerce Platform

Three apps in this repo:

- `backend/` — Express + MongoDB REST API (auth, products, cart, orders)
- `frontend/` — customer-facing store (React + Vite + Tailwind)
- `admin/` — admin dashboard for managing products and orders (React + Vite + Tailwind)

## Local development

Each app needs its own `.env` (copy from the matching `.env.sample`).

```
backend/   -> cp .env.sample .env   then fill in real values
frontend/  -> cp .env.sample .env   (defaults already point at localhost:4000)
admin/     -> cp .env.sample .env   (defaults already point at localhost:4000)
```

Backend `.env` needs:
- `MONGODB_URI` — a MongoDB Atlas connection string (see below)
- `JWT_SECRET` — any long random string
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — credentials for logging into the admin dashboard
- `CLOUDINARY_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_SECRET_KEY` — for product image uploads
- `ALLOWED_ORIGINS` — comma-separated frontend origins allowed to call the API

Run each app:

```
cd backend && npm install && npm run server   # http://localhost:4000
cd frontend && npm install && npm run dev     # http://localhost:5173
cd admin && npm install && npm run dev        # http://localhost:5174 (or next free port)
```

### Seeding the starter catalog

Once `backend/.env` has real `MONGODB_URI` and `CLOUDINARY_*` values, run:

```
cd backend && npm run seed
```

This uploads the 52 starter product images to Cloudinary and creates the matching products in MongoDB. It's a one-time operation — it skips itself if products already exist. After this, the admin dashboard can be used to add/remove products going forward.

## Setting up the required accounts

### 1. MongoDB Atlas (free tier)
1. Create an account at mongodb.com/cloud/atlas and create a free (M0) cluster.
2. Under **Database Access**, create a database user with a password.
3. Under **Network Access**, add `0.0.0.0/0` (allow access from anywhere) so Render can connect.
4. Under **Connect > Drivers**, copy the connection string — it looks like `mongodb+srv://<user>:<password>@<cluster>.mongodb.net`. Use it as `MONGODB_URI` (the app appends the database name itself).

### 2. Cloudinary (free tier)
1. Create an account at cloudinary.com.
2. The dashboard home page shows your **Cloud name**, **API Key**, and **API Secret** — use those directly.

### 3. Generate a JWT secret
Run locally: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` and use the output as `JWT_SECRET`.

## Deployment

### Backend → Render
1. Push this repo to GitHub.
2. In Render, choose **New > Blueprint** and point it at the repo — it will pick up `render.yaml` at the root automatically and configure the `backend/` service.
   (Alternatively: **New > Web Service**, root directory `backend`, build command `npm install`, start command `npm start`.)
3. Fill in the environment variables listed above in the Render dashboard (they're marked `sync: false` in the blueprint, so Render will prompt for them).
4. Once deployed, note the service URL, e.g. `https://nimora-backend.onrender.com`.

### Frontend & Admin → Vercel
1. In Vercel, **Add New > Project**, import the repo.
2. For the storefront: set **Root Directory** to `frontend`. Framework preset: Vite. Add environment variable `VITE_BACKEND_URL` = your Render backend URL.
3. Repeat as a second Vercel project for the admin dashboard: **Root Directory** `admin`, same `VITE_BACKEND_URL`.
4. Both apps include a `vercel.json` with an SPA rewrite rule so client-side routing (React Router) works on refresh/deep links.

### After deploying
1. Go back to the Render dashboard and set `ALLOWED_ORIGINS` to your two Vercel URLs (comma-separated), e.g.
   `https://nimora.vercel.app,https://nimora-admin.vercel.app` — then redeploy the backend so CORS allows them.
2. Run the seed script once (locally, pointed at the production `MONGODB_URI`/`CLOUDINARY_*`) to populate the live catalog, or add products by hand through the deployed admin dashboard.

## Notes on current scope

- Checkout only supports **Cash on Delivery**. Stripe/Razorpay packages are installed in the backend but not wired up — hook them into `backend/controllers/orderController.js` and `frontend/src/pages/PlaceOrder.jsx` when ready to accept online payments.
- There is no password-reset flow yet ("Forgot your password?" on the login page is a placeholder).
