// Readable order numbers: NIM-1001, NIM-1002… (easy to say on the phone).
import counterModel from "../models/counterModel.js"

const PREFIX = "NIM-"
const START = 1000 // the first order is NIM-1001

export const nextOrderNumber = async () => {
    const counter = await counterModel.findOneAndUpdate(
        { _id: "order" },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: "after" }
    )
    return `${PREFIX}${START + counter.seq}`
}

// What to show for an order: its number, or for orders made before numbers
// existed, the last 8 characters of its ID (as before).
export const displayOrderNumber = (order) => {
    if (order?.orderNumber) return order.orderNumber
    const id = order?._id ?? order
    return id ? `#${String(id).slice(-8).toUpperCase()}` : ""
}
