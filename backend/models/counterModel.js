import mongoose from "mongoose"

// Running numbers, e.g. { _id: "order", seq: 12 } for order numbers NIM-1012.
// Increased atomically (utils/orderNumber.js), so two orders never share one.
const counterSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 }
}, { versionKey: false })

const counterModel = mongoose.models.counter || mongoose.model("counter", counterSchema)

export default counterModel
