import crypto from "crypto"
import bcrypt from "bcryptjs"
import jwt from "jsonwebtoken"
import userModel from "../models/userModel.js"
import { ValidationError, handleError, requireString, requireEmail, requirePassword } from "../utils/validate.js"

const createToken = (id) => {
    return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" })
}

// Case-insensitive match, so accounts created before emails were lowercased
// can still log in, and "A@x.com" can't register next to "a@x.com".
const CASE_INSENSITIVE = { locale: "en", strength: 2 }
const findUserByEmail = (email) => userModel.findOne({ email }).collation(CASE_INSENSITIVE)

// Compares two strings in constant time (no early exit on first difference).
const safeEqual = (a, b) => {
    const hashA = crypto.createHash("sha256").update(String(a)).digest()
    const hashB = crypto.createHash("sha256").update(String(b)).digest()
    return crypto.timingSafeEqual(hashA, hashB)
}

// POST /api/user/register
const registerUser = async (req, res) => {
    try {
        const body = req.body || {}
        const name = requireString(body.name, "Name", { max: 100 })
        const email = requireEmail(body.email)
        const password = requirePassword(body.password, { min: 8 })

        if (await findUserByEmail(email)) {
            throw new ValidationError("User already exists", 409)
        }

        const hashedPassword = await bcrypt.hash(password, 10)
        const user = await userModel.create({ name, email, password: hashedPassword })

        res.json({ success: true, token: createToken(user._id) })

    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({ success: false, message: "User already exists" })
        }
        handleError(res, error)
    }
}

// POST /api/user/login
const loginUser = async (req, res) => {
    try {
        const body = req.body || {}
        const email = requireEmail(body.email)
        const password = requirePassword(body.password)

        const user = await findUserByEmail(email)
        if (!user || !(await bcrypt.compare(password, user.password))) {
            throw new ValidationError("Invalid credentials", 401)
        }

        res.json({ success: true, token: createToken(user._id) })

    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/user/admin
const adminLogin = async (req, res) => {
    try {
        const { email, password } = req.body || {}

        // Check both, always, so the response time doesn't reveal which one was wrong
        const emailOk = typeof email === "string" && safeEqual(email.trim().toLowerCase(), process.env.ADMIN_EMAIL.trim().toLowerCase())
        const passwordOk = typeof password === "string" && safeEqual(password, process.env.ADMIN_PASSWORD)
        if (!emailOk || !passwordOk) {
            throw new ValidationError("Invalid credentials", 401)
        }

        const token = jwt.sign({ role: "admin" }, process.env.JWT_SECRET, { expiresIn: "1d" })
        res.json({ success: true, token })

    } catch (error) {
        handleError(res, error)
    }
}

export { registerUser, loginUser, adminLogin }
