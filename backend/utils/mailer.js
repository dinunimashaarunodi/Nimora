// Sends email through Brevo's HTTPS API (https://www.brevo.com).
//
// Why an HTTPS API and not SMTP: Render's free plan blocks outbound SMTP
// ports (25, 465, 587), so nodemailer/Gmail SMTP would time out there.
//
// Email is optional. Without BREVO_API_KEY and MAIL_FROM the shop works
// normally and every email is skipped (logged, never thrown), so a missing
// key or a Brevo outage can never break checkout or sign-up.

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

// Returns true if Brevo accepted the email, false otherwise. Never throws.
export const sendEmail = async ({ to, toName, subject, text, html, replyTo }) => {
    if (!to) return false
    if (!emailEnabled()) {
        console.log(`[email skipped: BREVO_API_KEY/MAIL_FROM not set] "${subject}" to ${maskEmail(to)}`)
        return false
    }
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
        if (!response.ok) {
            const detail = (await response.text()).slice(0, 300)
            console.error(`Email "${subject}" to ${maskEmail(to)} failed: HTTP ${response.status} ${detail}`)
            return false
        }
        return true
    } catch (error) {
        console.error(`Email "${subject}" to ${maskEmail(to)} failed: ${error.message}`)
        return false
    }
}

// For emails that must not delay the response (order placed, status change…).
export const sendEmailInBackground = (message) => {
    sendEmail(message).catch(() => {})
}
