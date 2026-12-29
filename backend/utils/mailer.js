// Sends email through Brevo's HTTPS API (https://www.brevo.com).
//
// Why an HTTPS API and not SMTP: Render's free plan blocks outbound SMTP
// ports (25, 465, 587), so nodemailer/Gmail SMTP would time out there.
//
// Email is optional. Without BREVO_API_KEY and MAIL_FROM the shop works
// normally and every email is skipped (logged, never thrown), so a missing
// key or a Brevo outage can never break checkout or sign-up.

import mongoose from "mongoose"
import emailModel from "../models/emailModel.js"

const BREVO_URL = "https://api.brevo.com/v3/smtp/email"
const TIMEOUT_MS = 10_000

export const emailEnabled = () => Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM)

// "dinu…@gmail.com" style, so logs don't hold customers' full addresses
const maskEmail = (email = "") => {
    const [user, domain] = String(email).split("@")
    return domain ? `${user.slice(0, 2)}…@${domain}` : "(no address)"
}

// The store's public address, for links in emails (no trailing "/").
// STORE_URL if set, otherwise the first ALLOWED_ORIGINS entry.
export const storeUrl = () =>
    (process.env.STORE_URL || (process.env.ALLOWED_ORIGINS || "").split(",")[0] || "")
        .trim()
        .replace(/\/+$/, "")

// Where shop notifications (new order, cancellation, contact message) go.
export const ownerEmail = () => (process.env.ORDER_NOTIFY_EMAIL || "").trim()

// One attempt through Brevo. Returns { ok, permanent, error }. Never throws.
// permanent = retrying can't help (e.g. the address is invalid).
const deliver = async ({ to, toName, subject, text, html, replyTo }) => {
    try {
        const response = await fetch(BREVO_URL, {
            method: "POST",
            headers: {
                "api-key": process.env.BREVO_API_KEY,
                "content-type": "application/json",
                accept: "application/json"
            },
            body: JSON.stringify({
                sender: { name: process.env.MAIL_FROM_NAME || "Nimora", email: process.env.MAIL_FROM },
                to: [toName ? { email: to, name: toName } : { email: to }],
                subject,
                textContent: text,
                htmlContent: html,
                ...(replyTo ? { replyTo: { email: replyTo } } : {})
            }),
            signal: AbortSignal.timeout(TIMEOUT_MS)
        })
        if (response.ok) return { ok: true }
        const detail = (await response.text()).slice(0, 300)
        // 400 = Brevo refused this message (bad address…); 401/403/429/5xx can recover
        return { ok: false, permanent: response.status === 400, error: `HTTP ${response.status} ${detail}` }
    } catch (error) {
        return { ok: false, permanent: false, error: error.message }
    }
}

// Sends now and waits. Returns true if Brevo accepted the email, false
// otherwise. Never throws. Not saved in the outbox: prefer
// sendEmailInBackground, which retries.
export const sendEmail = async (message) => {
    if (!message?.to) return false
    if (!emailEnabled()) {
        console.log(`[email skipped: BREVO_API_KEY/MAIL_FROM not set] "${message.subject}" to ${maskEmail(message.to)}`)
        return false
    }
    const result = await deliver(message)
    if (!result.ok) console.error(`Email "${message.subject}" to ${maskEmail(message.to)} failed: ${result.error}`)
    return result.ok
}

// ---------- Outbox: saved, sent, retried ----------

// Wait before each retry: 1 min, 5 min, 30 min, 2 h, 6 h. Then give up.
const RETRY_MINUTES = [1, 5, 30, 120, 360]
const MAX_ATTEMPTS = RETRY_MINUTES.length + 1
const LOCK_MS = 2 * 60 * 1000

// Emails anyone can trigger without buying anything are limited per day,
// so bots can't use up Brevo's free 300 emails/day and stop order and
// password emails. 0 = no limit.
const DAILY_LIMITS = {
    verify: () => Number(process.env.VERIFY_EMAILS_PER_DAY ?? 100),
    contact: () => Number(process.env.CONTACT_EMAILS_PER_DAY ?? 50)
}

// Start of today in Sri Lanka (UTC+5:30)
const startOfTodaySL = () => {
    const offset = 5.5 * 60 * 60 * 1000
    const local = new Date(Date.now() + offset)
    local.setUTCHours(0, 0, 0, 0)
    return new Date(local.getTime() - offset)
}

const overDailyLimit = async (kind) => {
    const limit = DAILY_LIMITS[kind]?.()
    if (!limit) return false
    const today = await emailModel.countDocuments({ kind, createdAt: mongoose.trusted({ $gte: startOfTodaySL() }) })
    return today >= limit
}

// One attempt for a saved email; records the result.
const attempt = async (email) => {
    const result = await deliver(email)
    const attempts = (email.attempts || 0) + 1
    if (result.ok) {
        await emailModel.updateOne({ _id: email._id }, {
            $set: { status: "sent", sentAt: new Date(), attempts },
            $unset: { lockedUntil: 1, nextAttemptAt: 1, lastError: 1 }
        })
        return
    }
    const giveUp = result.permanent || attempts >= MAX_ATTEMPTS
    console.error(`Email "${email.subject}" to ${maskEmail(email.to)} failed (try ${attempts}${giveUp ? ", giving up" : ", will retry"}): ${result.error}`)
    await emailModel.updateOne({ _id: email._id }, giveUp
        ? { $set: { status: "failed", failedAt: new Date(), attempts, lastError: result.error }, $unset: { lockedUntil: 1, nextAttemptAt: 1 } }
        : {
            $set: {
                status: "pending",
                attempts,
                lastError: result.error,
                nextAttemptAt: new Date(Date.now() + RETRY_MINUTES[attempts - 1] * 60 * 1000)
            },
            $unset: { lockedUntil: 1 }
        })
}

// Saves the email and tries it once. Never throws.
export const queueEmail = async ({ kind = "other", ...message }) => {
    if (!message.to) return
    if (!emailEnabled()) {
        console.log(`[email skipped: BREVO_API_KEY/MAIL_FROM not set] "${message.subject}" to ${maskEmail(message.to)}`)
        return
    }
    let email
    try {
        if (await overDailyLimit(kind)) {
            console.warn(`[email skipped: daily limit for "${kind}" emails reached] "${message.subject}" to ${maskEmail(message.to)}`)
            return
        }
        email = await emailModel.create({ ...message, kind, status: "sending", lockedUntil: new Date(Date.now() + LOCK_MS) })
    } catch (error) {
        // The database is unavailable: still try to send, just without retries
        console.error("Could not save email to the outbox:", error.message)
        await sendEmail(message)
        return
    }
    try {
        await attempt(email)
    } catch (error) {
        console.error("Email outbox error:", error.message)
    }
}

// For emails that must not delay the response (order placed, status change…).
// kind: "verify", "reset", "order", "owner", "contact"… (see DAILY_LIMITS)
export const sendEmailInBackground = (message) => {
    queueEmail(message).catch(() => {})
}

// Sends emails whose retry time has come. Returns how many were tried.
export const processOutbox = async ({ max = 20 } = {}) => {
    if (!emailEnabled()) return 0
    const now = new Date()
    // An attempt that never finished (server stopped mid-send): try again
    await emailModel.updateMany(
        { status: "sending", lockedUntil: mongoose.trusted({ $lt: now }) },
        { $set: { status: "pending", nextAttemptAt: now }, $unset: { lockedUntil: 1 } }
    )
    let tried = 0
    while (tried < max) {
        const email = await emailModel.findOneAndUpdate(
            { status: "pending", nextAttemptAt: mongoose.trusted({ $lte: new Date() }) },
            { $set: { status: "sending", lockedUntil: new Date(Date.now() + LOCK_MS) } },
            { sort: { nextAttemptAt: 1 }, returnDocument: "after" }
        )
        if (!email) break
        await attempt(email)
        tried++
    }
    return tried
}

// Checks the outbox every minute while the server runs (and once at start).
// On Render's free plan the server sleeps when idle; waiting emails go out
// as soon as it wakes.
export const startEmailWorker = (everyMs = 60 * 1000) => {
    const tick = () => processOutbox().catch((error) => console.error("Email outbox error:", error.message))
    tick()
    const timer = setInterval(tick, everyMs)
    timer.unref()
    return timer
}
