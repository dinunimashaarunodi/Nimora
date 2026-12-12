import mongoose from "mongoose"
import { ORDER_STATUSES } from "../config/shop.js"

// A snapshot of the product at the time of purchase, so later edits to the
// product do not change past orders. Built by the server, never by the client.
const orderItemSchema = new mongoose.Schema({
    productId: { type: String, required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    image: { type: [String], default: [] },
    size: { type: String, required: true },
    quantity: { type: Number, required: true },
    // true if stock was taken for this line, so cancelling knows to return it
    stockDeducted: { type: Boolean, default: false }
}, { _id: false })

const addressSchema = new mongoose.Schema({
    firstName: String,
    lastName: String,
    email: String,
    street: String,
    city: String,
    state: String,
    zipcode: String,
    country: String,
    phone: String
}, { _id: false })

const orderSchema = new mongoose.Schema({
    userId: { type: String, required: true, index: true },
    items: { type: [orderItemSchema], required: true },
    amount: { type: Number, required: true },
    deliveryFee: { type: Number, default: 0 },
    address: { type: addressSchema, required: true },
    status: { type: String, required: true, enum: ORDER_STATUSES, default: "Order Placed" },
    paymentMethod: { type: String, required: true },
    payment: { type: Boolean, required: true, default: false },
    date: { type: Number, required: true },
    cancelledAt: { type: Number },
    cancelledBy: { type: String, enum: ["customer", "admin"] }
})

const orderModel = mongoose.models.order || mongoose.model("order", orderSchema)

export default orderModel
