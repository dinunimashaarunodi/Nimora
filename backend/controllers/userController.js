import crypto from "crypto"
import mongoose from "mongoose"
import bcrypt from "bcryptjs"
import jwt from "jsonwebtoken"
import userModel from "../models/userModel.js"
import { ValidationError, handleError, requireString, requireEmail, requirePassword } from "../utils/validate.js"
import { sendEmailInBackground, storeUrl } from "../utils/mailer.js"
import { verifyEmailTemplate, passwordResetTemplate, passwordChangedTemplate } from "../utils/emailTemplates.js"

// v = the account's token version. Changing or resetting the password
// raises it, which ends every login made before (see middleware/auth.js).
const createToken = (user) => {
    return jwt.sign({ id: String(user._id), v: user.tokenVersion || 0 }, process.env.JWT_SECRET, { expiresIn: "7d" })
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

// ---------- One-time links (email confirmation, password reset) ----------

const VERIFY_LINK_HOURS = 24
const RESET_LINK_MINUTES = 30
// At most one email of each kind per account per minute, so nobody can
// flood someone's inbox through the forms.
const RESEND_GAP_MS = 60 * 1000

const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex")

// The secret goes in the emailed link; only its hash is stored.
const newLinkSecret = () => {
    const secret = crypto.randomBytes(32).toString("hex")
    return { secret, hash: sha256(secret) }
}

const requireLinkSecret = (value) => {
    if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value)) {
        throw new ValidationError("This link is invalid or has expired")
    }
    return value
}

const sentRecently = (date) => date && Date.now() - new Date(date).getTime() < RESEND_GAP_MS

const sendVerificationEmail = async (user) => {
    const { secret, hash } = newLinkSecret()
    user.emailVerifyTokenHash = hash
    user.emailVerifyExpires = new Date(Date.now() + VERIFY_LINK_HOURS * 60 * 60 * 1000)
    user.emailVerifySentAt = new Date()
    await user.save()
    const link = `${storeUrl()}/verify-email?token=${secret}`
    sendEmailInBackground({ kind: "verify", to: user.email, toName: user.name, ...verifyEmailTemplate(user.name, link) })
}

// ---------- Endpoints ----------

// POST /api/user/register
const registerUser = async (req, res) => {
    try {
        const body = req.body || {}
        // The sign-up form has a hidden "website" field people never fill in
        if (typeof body.website === "string" && body.website.trim() !== "") {
            throw new ValidationError("Sign-up failed. Please try again.")
        }
        const name = requireString(body.name, "Name", { max: 100 })
        const email = requireEmail(body.email)
        const password = requirePassword(body.password, { min: 8 })

        if (await findUserByEmail(email)) {
            throw new ValidationError("User already exists", 409)
        }

        const hashedPassword = await bcrypt.hash(password, 10)
        const user = await userModel.create({ name, email, password: hashedPassword })

        // A failed email must not fail the sign-up: the customer can ask for a
        // new link later.
        try {
            await sendVerificationEmail(user)
        } catch (error) {
            console.error("Could not prepare the verification email:", error.message)
        }

        res.json({ success: true, token: createToken(user) })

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

        res.json({ success: true, token: createToken(user) })

    } catch (error) {
        handleError(res, error)
    }
}

// GET /api/user/me  (logged in)
const getProfile = async (req, res) => {
    try {
        const user = await userModel.findById(req.userId).select("name email emailVerified")
        if (!user) throw new ValidationError("Not Authorized. Please login again.", 401)
        res.json({ success: true, user: { name: user.name, email: user.email, emailVerified: user.emailVerified } })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/user/verify-email  { token }
const verifyEmail = async (req, res) => {
    try {
        const hash = sha256(requireLinkSecret(req.body?.token))
        const user = await userModel.findOneAndUpdate(
            { emailVerifyTokenHash: hash, emailVerifyExpires: mongoose.trusted({ $gt: new Date() }) },
            { emailVerified: true, $unset: { emailVerifyTokenHash: 1, emailVerifyExpires: 1 } }
        )
        if (!user) {
            throw new ValidationError("This link is invalid or has expired. Log in and ask for a new one on the My Orders page.")
        }
        res.json({ success: true, message: "Thank you! Your email is confirmed." })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/user/resend-verification  (logged in)
const resendVerification = async (req, res) => {
    try {
        const user = await userModel.findById(req.userId)
        if (!user) throw new ValidationError("Not Authorized. Please login again.", 401)
        if (user.emailVerified) {
            return res.json({ success: true, message: "Your email is already confirmed." })
        }
        if (sentRecently(user.emailVerifySentAt)) {
            throw new ValidationError("We just sent a link. Please wait a minute before asking again.", 429)
        }
        await sendVerificationEmail(user)
        res.json({ success: true, message: `We've sent a new link to ${user.email}. Check your inbox and spam folder.` })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/user/forgot-password  { email }
// Always gives the same answer, so it can't be used to find out who has an account.
const forgotPassword = async (req, res) => {
    try {
        const email = requireEmail(req.body?.email)
        const user = await findUserByEmail(email)

        if (user && !sentRecently(user.resetSentAt)) {
            const { secret, hash } = newLinkSecret()
            user.resetTokenHash = hash
            user.resetTokenExpires = new Date(Date.now() + RESET_LINK_MINUTES * 60 * 1000)
            user.resetSentAt = new Date()
            await user.save()
            const link = `${storeUrl()}/reset-password?token=${secret}`
            sendEmailInBackground({ kind: "reset", to: user.email, toName: user.name, ...passwordResetTemplate(user.name, link, RESET_LINK_MINUTES) })
        }

        res.json({
            success: true,
            message: "If an account exists for this email, we've sent a link to reset the password. Check your inbox and spam folder."
        })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/user/reset-password  { token, password }
const resetPassword = async (req, res) => {
    try {
        const hash = sha256(requireLinkSecret(req.body?.token))
        const password = requirePassword(req.body?.password, { min: 8 })

        const user = await userModel.findOne({
            resetTokenHash: hash,
            resetTokenExpires: mongoose.trusted({ $gt: new Date() })
        })
        if (!user) {
            throw new ValidationError("This link is invalid or has expired. Please ask for a new one.")
        }

        user.password = await bcrypt.hash(password, 10)
        user.resetTokenHash = undefined
        user.resetTokenExpires = undefined
        // Logs out every existing session; the token issued below is the new version.
        user.tokenVersion = (user.tokenVersion || 0) + 1
        user.passwordChangedAt = new Date()
        // The link was opened from their inbox, so the email is theirs.
        user.emailVerified = true
        user.emailVerifyTokenHash = undefined
        user.emailVerifyExpires = undefined
        await user.save()

        sendEmailInBackground({ kind: "account", to: user.email, toName: user.name, ...passwordChangedTemplate(user.name) })

        res.json({ success: true, message: "Your password has been changed.", token: createToken(user) })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/user/change-password  { currentPassword, newPassword }  (logged in)
// Logs out other devices; this one gets a fresh token.
const changePassword = async (req, res) => {
    try {
        const currentPassword = requirePassword(req.body?.currentPassword)
        const newPassword = requirePassword(req.body?.newPassword, { min: 8 })
        const user = await userModel.findById(req.userId)
        if (!user) throw new ValidationError("Not Authorized. Please login again.", 401)
        if (!(await bcrypt.compare(currentPassword, user.password))) {
            throw new ValidationError("Your current password is not correct", 400)
        }
        if (currentPassword === newPassword) {
            throw new ValidationError("The new password must be different from the current one")
        }
        user.password = await bcrypt.hash(newPassword, 10)
        user.tokenVersion = (user.tokenVersion || 0) + 1
        user.passwordChangedAt = new Date()
        await user.save()
        sendEmailInBackground({ kind: "account", to: user.email, toName: user.name, ...passwordChangedTemplate(user.name) })
        res.json({ success: true, message: "Your password has been changed.", token: createToken(user) })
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

export {
    registerUser, loginUser, adminLogin, getProfile,
    verifyEmail, resendVerification, forgotPassword, resetPassword, changePassword
}
