import mongoose from "mongoose"

// The email outbox (utils/mailer.js). Every email is saved here first, so a
// failed send or a server restart doesn't lose it: it is retried later.
// Sent and given-up emails are deleted automatically after 30 days, so the
// shop doesn't keep copies of customers' emails for long.
const KEEP_SECONDS = 30 * 24 * 60 * 60

const emailSchema = new mongoose.Schema({
    to: { type: String, required: true },
    toName: String,
    subject: { type: String, required: true },
    text: String,
    html: String,
    replyTo: String,
    // What it is, for daily limits and the dashboard: verify, reset, order, owner, contact…
    kind: { type: String, default: "other" },
    status: { type: String, enum: ["sending", "pending", "sent", "failed"], default: "sending" },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: Date,
    lockedUntil: Date,      // while one send attempt is running
    lastError: String,
    sentAt: Date,
    failedAt: Date
}, { timestamps: true })

emailSchema.index({ status: 1, nextAttemptAt: 1 })
emailSchema.index({ kind: 1, createdAt: -1 })
emailSchema.index({ sentAt: 1 }, { expireAfterSeconds: KEEP_SECONDS })
emailSchema.index({ failedAt: 1 }, { expireAfterSeconds: KEEP_SECONDS })

const emailModel = mongoose.models.email || mongoose.model("email", emailSchema)

export default emailModel
