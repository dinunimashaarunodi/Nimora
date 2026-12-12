import express from "express"
import cors from "cors"
import helmet from "helmet"
import multer from "multer"
import rateLimit from "express-rate-limit"
import "dotenv/config"

import connectDB from "./config/db.js"
import connectCloudinary from "./config/cloudinary.js"
import userRouter from "./routes/userRoute.js"
import productRouter from "./routes/productRoute.js"
import cartRouter from "./routes/cartRoute.js"
import orderRouter from "./routes/orderRoute.js"
import { ValidationError } from "./utils/validate.js"
import { MAX_IMAGE_BYTES } from "./middleware/multer.js"
import { DELIVERY_FEE, MAX_QUANTITY_PER_LINE } from "./config/shop.js"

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

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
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
app.use("/api/user/login", authLimiter)
app.use("/api/user/register", authLimiter)
app.use("/api/user/admin", authLimiter)

// API endpoints
app.get("/", (req, res) => {
    res.send("API Working")
})

// Public shop settings, so the store shows the same fee and limits the
// server charges and enforces.
app.get("/api/config", (req, res) => {
    res.json({
        success: true,
        currency: "LKR",
        deliveryFee: DELIVERY_FEE,
        maxQuantityPerLine: MAX_QUANTITY_PER_LINE
    })
})

// One-time check that TRUST_PROXY is right for the host (docs/DEPLOY_RENDER.md,
// step 6). Only exists while SHOW_CLIENT_IP=true; remove that variable after.
if (process.env.SHOW_CLIENT_IP === "true") {
    app.get("/api/client-ip", (req, res) => {
        res.json({ ip: req.ip, ips: req.ips, forwardedFor: req.headers["x-forwarded-for"] || null })
    })
}

app.use("/api/user", userRouter)
app.use("/api/product", productRouter)
app.use("/api/cart", cartRouter)
app.use("/api/order", orderRouter)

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

app.listen(port, () => console.log(`Server started on PORT: ${port}`))
