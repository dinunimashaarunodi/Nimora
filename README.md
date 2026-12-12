# Nimora — E-commerce Platform

Three apps in this repo:

- `backend/` — Express + MongoDB REST API (auth, products, cart, orders)
- `frontend/` — customer-facing store (React + Vite + Tailwind)
- `admin/` — admin dashboard for managing products and orders (React + Vite + Tailwind)

Project progress is tracked in [`docs/`](docs/): [roadmap](docs/ROADMAP.md), [changelog](docs/CHANGELOG.md) and [security audit](docs/SECURITY_AUDIT.md).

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
- `ALLOWED_ORIGINS` — comma-separated frontend origins allowed to call the API. If empty, all cross-origin requests are refused.
- `TRUST_PROXY` — number of reverse proxies in front of the API (default `1` for nginx). Needed so rate limits apply per visitor. Use `0` if there is no proxy.
- *Optional, for emails:* `BREVO_API_KEY`, `MAIL_FROM`, `MAIL_FROM_NAME`, `STORE_URL`, `ORDER_NOTIFY_EMAIL`. Without them the shop runs normally and skips emails. Setup: [docs/DEPLOY_RENDER.md](docs/DEPLOY_RENDER.md#turn-on-emails-brevo-free).

Run each app:

```
cd backend && npm install && npm run server   # http://localhost:4000
cd frontend && npm install && npm run dev     # http://localhost:5173
cd admin && npm install && npm run dev        # http://localhost:5174 (or next free port)
```

Tests (backend): `cd backend && npm test`. They start a temporary MongoDB (downloaded once, a few hundred MB) and never touch the real database. GitHub runs them, plus builds and audits of all three apps, on every push (`.github/workflows/ci.yml`).

### Products

Products are added and removed through the admin dashboard. (The old starter catalog and its seed script were removed on 2026-12-12.)

To remove **every** product at once (for example, to start a new catalog), run this on the machine whose `backend/.env` has the real `MONGODB_URI` and `CLOUDINARY_*` values:

```
cd backend
npm run clear-products            # dry run: shows what would be deleted
npm run clear-products -- --yes   # really deletes
```

This saves a backup to `backend/backups/`, then deletes the product images from Cloudinary (except images that past orders still show), deletes all products, and empties customers' saved carts. Orders are not touched.

## Setting up the required accounts

### 1. MongoDB Atlas (free tier)
1. Create an account at mongodb.com/cloud/atlas and create a free (M0) cluster.
2. Under **Database Access**, create a database user with a password.
3. Under **Network Access**, add the public IP of wherever the backend runs (e.g. your EC2 instance's Elastic IP), or `0.0.0.0/0` if you'd rather not maintain an IP allowlist.
4. Under **Connect > Drivers**, copy the connection string — it looks like `mongodb+srv://<user>:<password>@<cluster>.mongodb.net`. Use it as `MONGODB_URI` (the app appends the database name itself).

### 2. Cloudinary (free tier)
1. Create an account at cloudinary.com.
2. The dashboard home page shows your **Cloud name**, **API Key**, and **API Secret** — use those directly.

### 3. Generate a JWT secret
Run locally: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` and use the output as `JWT_SECRET`.

## Deployment

### Backend → Render (current)

The backend is deployed on Render using the Blueprint in [`render.yaml`](render.yaml). It has automatic HTTPS and redeploys on every push to `main`. Follow the step-by-step guide: **[docs/DEPLOY_RENDER.md](docs/DEPLOY_RENDER.md)**.

### Backend → AWS EC2 (previous setup, kept for reference)
1. Launch a free-tier-eligible EC2 instance (Ubuntu 22.04, t2.micro/t3.micro). Allocate an Elastic IP and associate it with the instance so the address stays fixed across restarts.
2. Security group: allow inbound SSH (22, restricted to your IP), HTTP (80), and HTTPS (443).
3. SSH in, install Node.js and git, then:
   ```
   git clone <this repo>
   cd Nimora/backend
   npm install
   ```
4. Create `backend/.env` on the instance with the real production values (see the env var list above).
5. Run it under PM2 so it survives disconnects/reboots:
   ```
   sudo npm i -g pm2
   pm2 start server.js --name nimora-backend
   pm2 startup   # run the command it prints
   pm2 save
   ```
6. Install nginx as a reverse proxy from port 80 to the app's port (whatever `PORT` resolves to, e.g. 5000):
   ```
   sudo apt install -y nginx
   ```
   `/etc/nginx/sites-available/default`:
   ```nginx
   server {
       listen 80 default_server;
       listen [::]:80 default_server;
       server_name <elastic-ip-or-domain>;

       location / {
           proxy_pass http://localhost:5000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```
   Then `sudo nginx -t && sudo systemctl reload nginx`.
7. **(Required)** Point a domain at the Elastic IP and use Certbot for a free TLS cert, so the API is served over HTTPS. Passwords and login tokens are sent to the API, and the HTTPS sites on Vercel can't call an HTTP API anyway (browsers block it as mixed content):
   ```
   sudo apt install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d api.yourdomain.com
   ```
8. Add the instance's Elastic IP to MongoDB Atlas Network Access (see above).

### Frontend & Admin → Vercel
1. In Vercel, **Add New > Project**, import the repo.
2. For the storefront: set **Root Directory** to `frontend`. Framework preset: Vite. Add environment variable `VITE_BACKEND_URL` = your backend's public URL (Elastic IP or domain).
3. Repeat as a second Vercel project for the admin dashboard: **Root Directory** `admin`, same `VITE_BACKEND_URL`.
4. Both apps include a `vercel.json` with an SPA rewrite rule so client-side routing (React Router) works on refresh/deep links.

### After deploying
1. On the EC2 instance, set `ALLOWED_ORIGINS` in `backend/.env` to your two Vercel URLs (comma-separated), e.g.
   `https://nimora.vercel.app,https://nimora-admin.vercel.app` — then `pm2 restart nimora-backend` so CORS allows them.
2. Add products through the deployed admin dashboard.

## Notes on current scope

- Checkout only supports **Cash on Delivery**. Stripe/Razorpay packages are installed in the backend but not wired up — hook them into `backend/controllers/orderController.js` and `frontend/src/pages/PlaceOrder.jsx` when ready to accept online payments.
- There is no password-reset flow yet ("Forgot your password?" on the login page is a placeholder).
