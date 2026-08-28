import express from "express"
import cors from "cors"
import helmet from "helmet"
import rateLimit from "express-rate-limit"
import "dotenv/config"

import connectDB from "./config/db.js"
import connectCloudinary from "./config/cloudinary.js"
import userRouter from "./routes/userRoute.js"
import productRouter from "./routes/productRoute.js"
import cartRouter from "./routes/cartRoute.js"
import orderRouter from "./routes/orderRoute.js"

const requiredEnv = ["MONGODB_URI", "JWT_SECRET", "ADMIN_EMAIL", "ADMIN_PASSWORD", "CLOUDINARY_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_SECRET_KEY"]
const missingEnv = requiredEnv.filter((key) => !process.env[key])
if (missingEnv.length > 0) {
    console.error(`Missing required environment variables: ${missingEnv.join(", ")}`)
    process.exit(1)
}

// App config
const app = express()
const port = process.env.PORT || 4000

await connectDB()
await connectCloudinary()

// Allowed origins for CORS (frontend + admin), comma-separated in env
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "").split(",").map((o) => o.trim()).filter(Boolean)

// Middlewares
app.use(helmet())
app.use(express.json())
app.use(cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : true,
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
    console.error(err)
    res.status(err.status || 500).json({ success: false, message: "Something went wrong" })
})

app.listen(port, () => console.log(`Server started on PORT: ${port}`))
