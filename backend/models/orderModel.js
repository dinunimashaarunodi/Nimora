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

// The discount code used, as it was at the time of the order
const orderDiscountSchema = new mongoose.Schema({
    code: String,
    type: { type: String, enum: ["percent", "fixed"] },
    value: Number,
    amount: Number          // rupees taken off the items
}, { _id: false })

// One entry per status change, so the customer and admin can see when the
// order was placed, packed, shipped and delivered.
const statusEventSchema = new mongoose.Schema({
    status: { type: String, required: true, enum: ORDER_STATUSES },
    at: { type: Date, required: true },
    by: { type: String, enum: ["customer", "admin"] }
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
    // NIM-1001, NIM-1002… (orders from before have none: see utils/orderNumber.js)
    orderNumber: { type: String },
    userId: { type: String, required: true, index: true },
    items: { type: [orderItemSchema], required: true },
    amount: { type: Number, required: true },        // what the customer pays
    subtotal: { type: Number },                       // items, before discount
    discount: { type: orderDiscountSchema, default: undefined },
    deliveryFee: { type: Number, default: 0 },
    address: { type: addressSchema, required: true },
    status: { type: String, required: true, enum: ORDER_STATUSES, default: "Order Placed" },
    paymentMethod: { type: String, required: true },
    payment: { type: Boolean, required: true, default: false },
    date: { type: Number, required: true },
    cancelledAt: { type: Number },
    cancelledBy: { type: String, enum: ["customer", "admin"] },
    paidAt: { type: Date },   // cash on delivery: when it was marked Delivered
    statusHistory: { type: [statusEventSchema], default: [] },
    // Set by the admin when the parcel is handed to a courier
    courier: { type: String },
    trackingNumber: { type: String },
    // Sent by the store once per checkout, so a retried request (connection
    // dropped after the order was saved) returns this order instead of
    // creating a second one. Unique per customer.
    requestId: { type: String }
})

// Admin order list and dashboard (newest first, by status), and a
// customer's own orders, newest first.
orderSchema.index({ orderNumber: 1 }, { unique: true, partialFilterExpression: { orderNumber: { $type: "string" } } })
orderSchema.index({ date: -1 })
orderSchema.index({ status: 1, date: -1 })
orderSchema.index({ userId: 1, date: -1 })

orderSchema.index(
    { userId: 1, requestId: 1 },
    { unique: true, partialFilterExpression: { requestId: { $type: "string" } } }
)

const orderModel = mongoose.models.order || mongoose.model("order", orderSchema)

export default orderModel
