import mongoose from "mongoose"

// Newsletter sign-ups from the store. Emails are stored lowercased.
const subscriberSchema = new mongoose.Schema({
    email: { type: String, required: true, unique: true }
}, { timestamps: true })

const subscriberModel = mongoose.models.subscriber || mongoose.model("subscriber", subscriberSchema)

export default subscriberModel
