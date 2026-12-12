import express from "express"
import adminAuth from "../middleware/adminAuth.js"
import {
    subscribe, listSubscribers, removeSubscriber,
    sendMessage, listMessages, markMessage, removeMessage
} from "../controllers/inboxController.js"

// Mounted at /api/newsletter
export const newsletterRouter = express.Router()
newsletterRouter.post("/subscribe", subscribe)
newsletterRouter.get("/list", adminAuth, listSubscribers)
newsletterRouter.post("/remove", adminAuth, removeSubscriber)

// Mounted at /api/contact
export const contactRouter = express.Router()
contactRouter.post("/", sendMessage)
contactRouter.get("/list", adminAuth, listMessages)
contactRouter.post("/read", adminAuth, markMessage)
contactRouter.post("/remove", adminAuth, removeMessage)
