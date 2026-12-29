// Newsletter sign-ups and Contact-page messages: saved from the store,
// read and managed in the admin dashboard.

import subscriberModel from "../models/subscriberModel.js"
import messageModel from "../models/messageModel.js"
import { ValidationError, handleError, requireString, requireEmail, requireObjectId } from "../utils/validate.js"
import { sendEmailInBackground, ownerEmail } from "../utils/mailer.js"
import { contactMessageOwnerTemplate } from "../utils/emailTemplates.js"

// How many the admin lists show (newest first).
const LIST_LIMIT = 1000

// Forms include a hidden "website" field that people never see or fill in.
// Spam bots usually fill every field; their submissions are quietly dropped.
const isBot = (body) => typeof body?.website === "string" && body.website.trim() !== ""

// ---------- Newsletter ----------

// POST /api/newsletter/subscribe  { email }
// Same answer whether or not the email was already on the list.
const subscribe = async (req, res) => {
    try {
        const email = requireEmail(req.body?.email)
        if (!isBot(req.body)) {
            await subscriberModel.updateOne({ email }, { $setOnInsert: { email } }, { upsert: true })
        }
        res.json({ success: true, message: "Thank you for subscribing! We'll let you know about new arrivals." })
    } catch (error) {
        if (error?.code === 11000) {
            return res.json({ success: true, message: "Thank you for subscribing! We'll let you know about new arrivals." })
        }
        handleError(res, error)
    }
}

// GET /api/newsletter/list  (admin)
const listSubscribers = async (req, res) => {
    try {
        const [subscribers, total] = await Promise.all([
            subscriberModel.find({}).sort({ createdAt: -1 }).limit(LIST_LIMIT).select("email createdAt"),
            subscriberModel.countDocuments()
        ])
        res.json({ success: true, subscribers, total })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/newsletter/remove  { id }  (admin)
const removeSubscriber = async (req, res) => {
    try {
        const id = requireObjectId(req.body?.id, "Subscriber")
        const removed = await subscriberModel.findByIdAndDelete(id)
        if (!removed) throw new ValidationError("Subscriber not found", 404)
        res.json({ success: true, message: "Subscriber removed" })
    } catch (error) {
        handleError(res, error)
    }
}

// ---------- Contact messages ----------

// POST /api/contact  { name, email, phone?, message }
const sendMessage = async (req, res) => {
    try {
        const body = req.body || {}
        const name = requireString(body.name, "Name", { max: 100 })
        const email = requireEmail(body.email)
        const message = requireString(body.message, "Message", { max: 3000 })
        if (message.length < 5) throw new ValidationError("Please write a little more in your message")

        let phone = ""
        if (body.phone !== undefined && body.phone !== null && String(body.phone).trim() !== "") {
            phone = requireString(body.phone, "Phone", { max: 20 })
            if (!/^\+?[\d\s()-]{7,20}$/.test(phone)) throw new ValidationError("Please enter a valid phone number")
        }

        if (!isBot(body)) {
            const saved = await messageModel.create({ name, email, phone, message })
            if (ownerEmail()) {
                sendEmailInBackground({ kind: "contact", to: ownerEmail(), replyTo: email, ...contactMessageOwnerTemplate(saved) })
            }
        }
        res.json({ success: true, message: "Thank you! We've received your message and will reply soon." })
    } catch (error) {
        handleError(res, error)
    }
}

// GET /api/contact/list  (admin)
const listMessages = async (req, res) => {
    try {
        const [messages, unread] = await Promise.all([
            messageModel.find({}).sort({ createdAt: -1 }).limit(LIST_LIMIT),
            messageModel.countDocuments({ read: false })
        ])
        res.json({ success: true, messages, unread })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/contact/read  { id, read }  (admin)
const markMessage = async (req, res) => {
    try {
        const id = requireObjectId(req.body?.id, "Message")
        if (typeof req.body?.read !== "boolean") throw new ValidationError("read must be true or false")
        const updated = await messageModel.findByIdAndUpdate(id, { read: req.body.read })
        if (!updated) throw new ValidationError("Message not found", 404)
        res.json({ success: true })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/contact/remove  { id }  (admin)
const removeMessage = async (req, res) => {
    try {
        const id = requireObjectId(req.body?.id, "Message")
        const removed = await messageModel.findByIdAndDelete(id)
        if (!removed) throw new ValidationError("Message not found", 404)
        res.json({ success: true, message: "Message deleted" })
    } catch (error) {
        handleError(res, error)
    }
}

export { subscribe, listSubscribers, removeSubscriber, sendMessage, listMessages, markMessage, removeMessage }
