import mongoose from "mongoose"

// Messages sent through the store's Contact page.
const messageSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, default: "" },
    message: { type: String, required: true },
    read: { type: Boolean, default: false }
}, { timestamps: true })

messageSchema.index({ createdAt: -1 })

const messageModel = mongoose.models.message || mongoose.model("message", messageSchema)

export default messageModel
