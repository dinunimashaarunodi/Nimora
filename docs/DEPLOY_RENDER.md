# Deploying the backend on Render (no AWS needed)

The backend API moves from AWS EC2 to **Render**. The store and admin stay on **Vercel**. The database stays on **MongoDB Atlas** and images stay on **Cloudinary**.

```
Customers ──► Store (Vercel) ──┐
                               ├──► Backend API (Render) ──► MongoDB Atlas
Owner ─────► Admin (Vercel) ───┘                        └──► Cloudinary
```

**Why Render:** it deploys straight from GitHub, gives HTTPS automatically (this fixes S11), and has a free plan.

**Free plan limits — read this:**
- **It sleeps.** If nobody visits for 15 minutes, the API goes to sleep. The next visitor waits about **1 minute** while it wakes up. After that it's fast again.
- **750 free hours a month**, enough for one service running all month.
- **No server terminal on the free plan.** Admin scripts like `clear-products` run from your own computer instead (step 7).
- **For a real shop**, move to a paid Render plan once you have regular customers. Paid plans never sleep; check Render's pricing page for the cost. You change plans in the dashboard, with no code changes.

You need logins for: **GitHub**, **MongoDB Atlas**, **Cloudinary** and **Vercel**. You do **not** need AWS.

**Cost: Rs. 0 with this setup.**
- **Render web service:** free. `render.yaml` sets `plan: free`; without that line, a Blueprint defaults to a paid plan.
- **Card prompt:** Render's site says no card is needed. Some accounts are still asked for one as an identity check. Render's support says that check is a small temporary charge (about $1) that is reversed. Adding a card does **not** move you to a paid plan. Before clicking **Apply** in step 4, check that the service shows the **Free** plan.
- **MongoDB Atlas M0, Cloudinary free plan, Vercel Hobby:** all free. Note: Vercel's free Hobby plan is meant for personal, non-commercial use. It's fine for building and testing; check Vercel's terms (or move to Vercel Pro) before taking real customer orders.

---

## Step 1 — Put the latest code on GitHub

Render and Vercel deploy from the `main` branch on GitHub. The newest work is on the `Nimasha` branch, so it must be merged into `main` and pushed. (Claude can do this when you say so.)

## Step 2 — MongoDB Atlas: create a new, empty database

**Decision (2026-12-12): start with a new database.** The old one couldn't be found under a "Nimora" name. The old live sites could never reach the backend (HTTP was blocked), so it most likely holds no real customers or orders, only the starter products being replaced. A new database also means the old AWS server can't touch the shop's data, and there are no old products to clear.

Atlas is the online service that stores the shop's data: products, customers, orders, carts. Sign in at **cloud.mongodb.com**.

**2a. Create the project and the free database**
1. Top-left project menu → **New Project** → name it `Nimora` → **Create Project**.
2. **Create** a cluster:
   - Plan: **M0 (Free)**
   - Provider: **AWS**
   - Region: **Mumbai (ap-south-1)**, the closest to Sri Lanka (this is what Nimora uses). Singapore (ap-southeast-1) also works. The Render backend runs in Singapore, Render's nearest region to both.
   - Name: `nimora`
   - Click **Create Deployment**.

**2b. Allow Render to connect**

Render's free plan has no fixed IP address, so Atlas must accept connections from any IP. The database is still protected by its username and password.

1. **Network Access** → **Add IP Address** → **Allow access from anywhere** (`0.0.0.0/0`) → Confirm.
2. **Database Access** → **Add New Database User** (Atlas may show this as a pop-up right after creating the cluster):
   - Username: `nimora-render`
   - Password: click **Autogenerate Secure Password**, then **copy it somewhere safe**
   - Role: **Read and write to any database**
   - Click **Add User**.
3. **Database** → **Connect** → **Drivers** → copy the connection string. It looks like:
   `mongodb+srv://nimora-render:<db_password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`
4. Make it your **MONGODB_URI**:
   - Replace `<db_password>` with the password from 2.
   - **Delete everything after `.mongodb.net`**, including the `/` and the `?…` part. The app adds the database name itself.
   - Result: `mongodb+srv://nimora-render:YourPassword@cluster0.xxxxx.mongodb.net`


## Step 3 — Cloudinary keys

Cloudinary → **Dashboard**: copy the **Cloud name**, **API Key** and **API Secret**.

## Step 4 — Create the backend on Render

1. Go to **render.com** → **Sign up with GitHub**. Allow Render to see the `Nimora` repository.
2. **New** → **Blueprint** → select the `Nimora` repo. Render finds `render.yaml` and shows a service called **nimora-backend**.
3. Fill in the values it asks for:

   | Name | Value |
   |---|---|
   | `MONGODB_URI` | From step 2.4 |
   | `ADMIN_EMAIL` | The email you'll use to log in to the admin dashboard |
   | `ADMIN_PASSWORD` | A **new, strong** password, at least 12 characters, not used anywhere else |
   | `CLOUDINARY_NAME` | ctkjlhis |
   | `CLOUDINARY_API_KEY` | 455141765855911 |
   | `CLOUDINARY_SECRET_KEY` | P8f7mRQu07DX0zVX6s7QkEizkEw |
   | `ALLOWED_ORIGINS` | Your two Vercel website addresses, comma-separated, **no `/` at the end**. Example: `https://nimora.vercel.app,https://nimora-admin.vercel.app` |

   `JWT_SECRET`, `TRUST_PROXY` and `NODE_VERSION` are filled in automatically.
4. Click **Apply**. Wait until the service shows **Live** (a few minutes).
5. Copy the service address at the top, e.g. `https://nimora-backend.onrender.com`. Open it in a browser: it should say **API Working**.

> Because `JWT_SECRET` is new, everyone (customers and admin) is logged out once and needs to log in again. That's expected.

### Step 4 (other way) — If the Blueprint asks for card details

The Blueprint may show **"Payment Information Required"** even though `render.yaml` uses the free plan. Creating the service by hand sometimes avoids this prompt:

1. Click **Cancel** on the card window.
2. **New** → **Web Service** → choose the `Nimora` repo.
3. Fill in:

   | Field | Value |
   |---|---|
   | Name | `nimora-backend` |
   | Branch | `main` |
   | Region | **Singapore** |
   | Root Directory | `backend` |
   | Runtime / Language | Node |
   | Build Command | `npm ci` |
   | Start Command | `npm start` |
   | Instance Type | **Free** |

4. **Environment Variables:** add each one from the step 4 table, plus these:

   | Name | Value |
   |---|---|
   | `NODE_VERSION` | `22` |
   | `TRUST_PROXY` | `1` |
   | `JWT_SECRET` | A long random string. Make one on your computer with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`, copy the output, and keep it private. |

5. **Advanced** → **Health Check Path**: `/`
6. Click **Deploy Web Service**.

If Render still asks for a card, you have two choices:
- **Add the card.** Render places a temporary $1 hold to verify it, then reverses it. The service stays on the **Free** plan, and you're only charged if you choose a paid plan yourself. Set "Country or region" to **Sri Lanka**, and make sure your bank card is enabled for international online payments.
- **Don't add a card.** Ask Claude to prepare a card-free alternative. This needs some changes to the backend.

## Step 5 — Point the store and admin at the new backend

Do this in **both** Vercel projects (store and admin):

1. **Settings** → **Git**: check the **Production Branch** is `main`.
2. **Settings** → **Environment Variables** → `VITE_BACKEND_URL` → set it to the Render address from step 4.5, **no `/` at the end** → Save.
3. **Deployments** → newest deployment → **⋯** → **Redeploy**. This is required: the address is built into the site when it is deployed.

## Step 6 — Check the visitor-IP setting (2 minutes)

This makes sure login rate limits count each visitor separately (security item S2).

1. Render → nimora-backend → **Environment** → **Add Environment Variable**: `SHOW_CLIENT_IP` = `true` → Save. Render redeploys.
2. Open `https://<your-render-address>/api/client-ip`.
3. In another tab, search Google for **what is my ip**.
4. If the `"ip"` on the first page **matches** your IP: done. **Delete `SHOW_CLIENT_IP`** in Render.
5. If it **doesn't match**: copy what the page shows and send it to Claude. `TRUST_PROXY` needs a different value. (Google may show a long IPv6 address while the page shows IPv4, or the other way round; if unsure, send both.)

## Step 7 — Remove the old products (from your computer)

> **Skip this step** if you created a new database in step 2. It is already empty. Keep it for later, when you want to clear a catalog.

The free plan has no server terminal, so run the cleanup from this computer:

1. Open `backend/.env` (it's empty now) and add:
   ```
   MONGODB_URI=<same value as in Render>
   CLOUDINARY_NAME=<...>
   CLOUDINARY_API_KEY=<...>
   CLOUDINARY_SECRET_KEY=<...>
   ```
   `.env` is never committed to git, so these stay on your computer.
2. In a terminal:
   ```
   cd backend
   npm install
   npm run clear-products            # shows what will be deleted; nothing is deleted yet
   npm run clear-products -- --yes   # really deletes
   ```

## Step 8 — Test the live shop

1. Log in to the admin dashboard → add one product with a rupee price.
2. On the store: sign up → add the product to the cart → the cart shows Rs. 350 delivery → place the order.
3. Admin → Orders: the order is there with the right total → change its status.
4. Store → My Orders: the new status shows.

## Step 9 — Cut off the old AWS backend (important)

The old EC2 server (`18.140.156.60`) is still running **the old code, with the price bug** (S1).

- **If you created a new database in step 2:** the old server only knows the *old* database, so it can't read or change the new shop's data. Nothing to do in Atlas. Just make sure the store and admin point at Render (step 5).
- **If you reused the old database:** cut the old server off. Atlas → **Database Access** → find the **old** database user (any user that is *not* `nimora-render`) → **Delete** (or **Edit → change password**). Do this **after** step 8 works.

When you get back into AWS:
- **Terminate** the EC2 instance.
- **Release the Elastic IP.** AWS charges for an Elastic IP that is kept but not used.
- Check **Billing** for anything else still running.

---

## Turn on emails (Brevo, free)

The shop sends these emails once this is set up:
- to customers: email confirmation at sign-up, password reset, order received, and order Shipped / Out for delivery / Delivered / Cancelled
- to you: new order, order cancelled by the customer, and new Contact-page message

Until then the shop works normally, but **"Forgot password" can't work without emails**.

**Why Brevo:** Render's free plan blocks normal email sending (SMTP), so Gmail can't be used directly. Brevo sends through a web API, which works on the free plan. It's free for 300 emails a day, and you don't need your own domain.

1. Sign up at **brevo.com** (free plan). Use your shop Gmail.
2. **Add your sender:** profile menu (top right) → **Senders, Domains & Dedicated IPs** → **Senders** → **Add a sender**. Name `Nimora`, email: your shop Gmail. Brevo emails you a code or link; confirm it.
3. **Create an API key:** profile menu → **SMTP & API** → **API Keys** tab → **Generate a new API key** → name it `render` → copy it (it's shown only once). Keep it private, like a password: don't paste it in chat or in the code.
4. **Render** → your service → **Environment** → add:

   | Key | Value |
   |---|---|
   | `BREVO_API_KEY` | the key from step 3 |
   | `MAIL_FROM` | the sender email from step 2 |
   | `MAIL_FROM_NAME` | `Nimora` |
   | `STORE_URL` | `https://nimora-two.vercel.app` |
   | `ORDER_NOTIFY_EMAIL` | the email where *you* want new-order alerts |

   **Save Changes**. Render restarts the backend.
5. **Test:** on the store, use **Forgot your password?** with your own customer account. The email should arrive within a minute. Check **Spam** too, and if it's there, mark it "Not spam".

**What to expect without a domain:** Brevo shows a Brevo address as the technical sender, because Gmail addresses can't be "signed" by other services. The name shows as **Nimora**, and replies still go to your Gmail. Some emails may land in spam. Buying a domain later (e.g. `nimora.lk`) and adding it in Brevo fixes this; only `MAIL_FROM` changes.

**If no emails arrive:**
- In Render → **Logs**, look for lines starting with `Email "…" failed`. `HTTP 401` means a wrong API key.
- Brevo may block API calls from new IP addresses for security, and Render's free plan changes IP. In Brevo → **Security** → **Authorised IPs**, turn off the IP blocking, or approve the IP Brevo emails you about.
- New Brevo accounts are sometimes reviewed before sending is allowed. Check your Brevo inbox and dashboard for a message about it.

## Uptime alert (free)

Get an email when the shop is down, e.g. the backend fails or the database stops answering.

1. Sign up at **uptimerobot.com** with your Gmail. The free plan allows business use and checks every 5 minutes.
2. Click **New monitor**:
   - **Type:** HTTP(s)
   - **URL:** `https://nimora-5c23.onrender.com/api/health`
   - **Name:** Nimora backend
   - **Interval:** 5 minutes
   - **Alert:** your email
3. Click **Create monitor**. Optionally add a second one for the store, `https://nimora-two.vercel.app`.

`/api/health` answers OK only when the backend **and** the database work. If either fails, you get an email, and another when it's back.

**Side effect:** a check every 5 minutes keeps Render's free server awake, so customers don't wait a minute for the first page. Render's free plan gives 750 hours a month, enough for one server running all month (about 744 hours). If you ever add a second free Render service, the hours run out; then lower the checks or move to a paid plan.

## Getting back into AWS (for later)

- **Forgot password:** on the AWS sign-in page, choose **Root user**, enter the account email, and use **Forgot password?**
- **Lost MFA device / phone:** on the MFA step, choose **Troubleshoot MFA** (or "Sign in using alternative factors"). AWS verifies you by email and phone.
- **Still stuck:** AWS has an account-and-billing support form that works without signing in. Search "AWS account support contact form".

## Updating the backend later

Every push to `main` on GitHub redeploys the backend on Render automatically, and Vercel redeploys the store and admin. Nothing to do on a server.

**If the backend's address ever changes** (a new Render service or your own domain):
1. Update `VITE_BACKEND_URL` in both Vercel projects.
2. Update `connect-src` in `frontend/vercel.json` and `admin/vercel.json`. Their security rules only allow calls to the address written there, so without this the sites can't reach the new backend.
3. Update the UptimeRobot monitor.
