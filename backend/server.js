import express from "express"
import cors from "cors"
import helmet from "helmet"
import multer from "multer"
import rateLimit, { ipKeyGenerator } from "express-rate-limit"
import "dotenv/config"
import mongoose from "mongoose"

import connectDB from "./config/db.js"
import connectCloudinary from "./config/cloudinary.js"
import userRouter from "./routes/userRoute.js"
import productRouter from "./routes/productRoute.js"
import cartRouter from "./routes/cartRoute.js"
import orderRouter from "./routes/orderRoute.js"
import { newsletterRouter, contactRouter } from "./routes/inboxRoute.js"
import couponRouter from "./routes/couponRoute.js"
import reviewRouter from "./routes/reviewRoute.js"
import { emailEnabled, storeUrl, startEmailWorker } from "./utils/mailer.js"
import { productPreview, sitemap } from "./controllers/seoController.js"
import { ValidationError } from "./utils/validate.js"
import { MAX_IMAGE_BYTES } from "./middleware/multer.js"
import { DELIVERY_FEE, MAX_QUANTITY_PER_LINE, CATALOG, SIZES, ONE_SIZE, ONE_SIZE_CATEGORIES, DISTRICTS, COUNTRY } from "./config/shop.js"

const requiredEnv = ["MONGODB_URI", "JWT_SECRET", "ADMIN_EMAIL", "ADMIN_PASSWORD", "CLOUDINARY_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_SECRET_KEY"]
const missingEnv = requiredEnv.filter((key) => !process.env[key])
if (missingEnv.length > 0) {
    console.error(`Missing required environment variables: ${missingEnv.join(", ")}`)
    process.exit(1)
}

// App config
const app = express()
const port = process.env.PORT || 4000

// How many reverse proxies (nginx) sit in front of this app. Needed so req.ip
// is the real visitor and rate limits apply per visitor, not to everyone at
// once. Default 1 = nginx, as in the README. Set TRUST_PROXY=0 if the app is
// exposed directly to the internet with no proxy.
const parseTrustProxy = (value = "1") => {
    if (/^\d+$/.test(value)) return Number(value)
    if (value === "true") return true
    if (value === "false") return false
    return value // e.g. "loopback" or a list of IPs
}
app.set("trust proxy", parseTrustProxy(process.env.TRUST_PROXY))

await connectDB()
await connectCloudinary()

// Allowed origins for CORS (frontend + admin), comma-separated in env.
// If none are set, refuse all cross-origin requests rather than allow all.
// A trailing "/" is removed, because browsers send the origin without one.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean)
if (allowedOrigins.length === 0) {
    console.warn("ALLOWED_ORIGINS is empty: the store and admin websites will not be able to call this API.")
}

// Middlewares
app.use(helmet())
app.use(express.json({ limit: "100kb" }))
app.use(cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : false,
    credentials: true
}))

// Generous, because mobile networks often put many customers behind one
// internet address (see the per-account limits below).
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 1000,
    standardHeaders: true,
    legacyHeaders: false
})
app.use("/api", apiLimiter)

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many attempts, please try again later." }
})
// Customer login. Counted per account, not only per internet address, so
// customers sharing a mobile network address don't block each other, while
// guessing one account's password stays slow from any number of addresses.
// Only failed logins count.
const tooManyLogins = { success: false, message: "Too many failed logins. Please wait 15 minutes, or reset your password." }
const emailKey = (req) =>
    typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase().slice(0, 254) : ""
const loginPerAccountLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `account:${emailKey(req)}`,
    standardHeaders: true,
    legacyHeaders: false,
    message: tooManyLogins
})
const loginPerAddressLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `ip:${ipKeyGenerator(req.ip)}`,
    standardHeaders: true,
    legacyHeaders: false,
    message: tooManyLogins
})
app.post("/api/user/login", loginPerAddressLimiter, loginPerAccountLimiter)

// Sign-ups: each one sends a confirmation email, so keep bots from making
// many (the outbox also caps those emails per day, VERIFY_EMAILS_PER_DAY).
const signupLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many new accounts from this connection. Please try again in an hour." }
})
app.post("/api/user/register", signupLimiter)

// The only admin: strict, per internet address
app.use("/api/user/admin", authLimiter)
app.use("/api/user/reset-password", authLimiter)
app.use("/api/user/verify-email", authLimiter)
app.use("/api/user/change-password", authLimiter)

// Endpoints that send an email: a few per visitor, so nobody can use the
// shop to flood an inbox (each account is also limited to one a minute).
const emailLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many requests, please try again in an hour." }
})
app.use("/api/user/forgot-password", emailLimiter)
app.use("/api/user/resend-verification", emailLimiter)

// Public forms (contact, newsletter): limits spam from one visitor.
const formLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many messages, please try again later." }
})
app.post("/api/contact", formLimiter)
app.post("/api/newsletter/subscribe", formLimiter)

// Trying discount codes: enough for real shoppers, too few to guess codes
const couponLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many tries. Please wait a few minutes." }
})
app.use("/api/order/check-coupon", couponLimiter)

// Writing reviews
const reviewLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false })
app.post("/api/review/save", reviewLimiter)

// API endpoints
app.get("/", (req, res) => {
    res.send("API Working")
})

// For an uptime monitor (docs/DEPLOY_RENDER.md): 200 only when the server
// AND the database answer, otherwise 503 so the monitor emails you.
// Render's own health check stays on "/" so a database hiccup doesn't make
// Render restart the server.
app.get("/api/health", async (req, res) => {
    res.set("Cache-Control", "no-store")
    try {
        if (mongoose.connection.readyState !== 1) throw new Error("not connected")
        await Promise.race([
            mongoose.connection.db.admin().ping(),
            new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 5000))
        ])
        res.json({ success: true, status: "ok", database: "ok" })
    } catch {
        res.status(503).json({ success: false, status: "down", database: "not answering" })
    }
})

// Public shop settings, so the store shows the same fee and limits the
// server charges and enforces.
app.get("/api/config", (req, res) => {
    res.json({
        success: true,
        currency: "LKR",
        deliveryFee: DELIVERY_FEE,
        maxQuantityPerLine: MAX_QUANTITY_PER_LINE,
        catalog: CATALOG,
        sizes: SIZES,
        oneSize: ONE_SIZE,
        oneSizeCategories: ONE_SIZE_CATEGORIES,
        districts: DISTRICTS,
        country: COUNTRY
    })
})

// One-time check that TRUST_PROXY is right for the host (docs/DEPLOY_RENDER.md,
// step 6). Only exists while SHOW_CLIENT_IP=true; remove that variable after.
if (process.env.SHOW_CLIENT_IP === "true") {
    app.get("/api/client-ip", (req, res) => {
        res.json({ ip: req.ip, ips: req.ips, forwardedFor: req.headers["x-forwarded-for"] || null })
    })
}

// For search engines and link previews (see controllers/seoController.js).
// Light rate limit: crawlers are polite, and the store's Vercel config
// forwards these.
const seoLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false })
app.get("/sitemap.xml", seoLimiter, sitemap)
app.get("/share/product/:id", seoLimiter, productPreview)

app.use("/api/user", userRouter)
app.use("/api/product", productRouter)
app.use("/api/cart", cartRouter)
app.use("/api/order", orderRouter)
app.use("/api/newsletter", newsletterRouter)
app.use("/api/contact", contactRouter)
app.use("/api/coupon", couponRouter)
app.use("/api/review", reviewRouter)

// 404 handler
app.use((req, res) => {
    res.status(404).json({ success: false, message: "Not found" })
})

// Central error handler
app.use((err, req, res, next) => {
    if (err instanceof ValidationError) {
        return res.status(err.status).json({ success: false, message: err.message })
    }
    if (err instanceof multer.MulterError) {
        const message = err.code === "LIMIT_FILE_SIZE"
            ? `Each image must be ${MAX_IMAGE_BYTES / (1024 * 1024)} MB or smaller`
            : "Invalid image upload"
        return res.status(400).json({ success: false, message })
    }

    const status = err.status || err.statusCode || 500
    if (status >= 500) console.error(err)
    res.status(status).json({
        success: false,
        message: status < 500 ? "Invalid request" : "Something went wrong"
    })
})

if (!emailEnabled()) {
    console.warn("Email is off (BREVO_API_KEY / MAIL_FROM not set): order, password-reset and confirmation emails are skipped.")
} else if (!storeUrl()) {
    console.warn("STORE_URL is not set: links in emails will be broken.")
}

// Sends saved emails that are waiting for a retry (utils/mailer.js)
startEmailWorker()

app.listen(port, () => console.log(`Server started on PORT: ${port}`))
