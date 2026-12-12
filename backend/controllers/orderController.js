import mongoose from "mongoose"
import orderModel from "../models/orderModel.js"
import userModel from "../models/userModel.js"
import productModel from "../models/productModel.js"
import { DELIVERY_FEE, ORDER_STATUSES, MAX_QUANTITY_PER_LINE, MAX_ORDER_LINES } from "../config/shop.js"
import {
    ValidationError, handleError, requireString, requireEmail, requireObjectId,
    requireInt, requireOneOf, requireObject, roundMoney
} from "../utils/validate.js"

const parseAddress = (raw) => {
    const address = requireObject(raw, "Delivery address")
    const phone = requireString(address.phone, "Phone", { max: 20 })
    if (!/^\+?[\d\s()-]{7,20}$/.test(phone)) {
        throw new ValidationError("Please enter a valid phone number")
    }
    return {
        firstName: requireString(address.firstName, "First name", { max: 60 }),
        lastName: requireString(address.lastName, "Last name", { max: 60 }),
        email: requireEmail(address.email),
        street: requireString(address.street, "Street", { max: 200 }),
        city: requireString(address.city, "City", { max: 100 }),
        state: requireString(address.state, "State", { max: 100 }),
        zipcode: requireString(address.zipcode, "Zipcode", { max: 20 }),
        country: requireString(address.country, "Country", { max: 100 }),
        phone
    }
}

// The client only says WHAT it wants: product, size and quantity.
const parseRequestedItems = (raw) => {
    if (!Array.isArray(raw) || raw.length === 0) {
        throw new ValidationError("Cart is empty")
    }
    if (raw.length > MAX_ORDER_LINES) {
        throw new ValidationError(`An order can have at most ${MAX_ORDER_LINES} different items`)
    }
    return raw.map((line) => {
        requireObject(line, "Order item")
        return {
            productId: requireObjectId(line.productId, "Product"),
            size: requireString(line.size, "Size", { max: 10 }),
            quantity: requireInt(line.quantity, "Quantity", { min: 1, max: MAX_QUANTITY_PER_LINE })
        }
    })
}

// POST /api/order/place  (Cash on Delivery)
// Prices and the total are always calculated here from the database.
const placeOrder = async (req, res) => {
    try {
        const userId = req.userId
        const requested = parseRequestedItems(req.body?.items)
        const address = parseAddress(req.body?.address)

        const productIds = [...new Set(requested.map((line) => line.productId))]
        const products = await productModel.find({ _id: mongoose.trusted({ $in: productIds }) })
        const productsById = new Map(products.map((product) => [String(product._id), product]))

        let subtotal = 0
        const items = requested.map((line) => {
            const product = productsById.get(line.productId)
            if (!product) {
                throw new ValidationError("An item in your cart is no longer available. Please review your cart.")
            }
            if (!product.sizes.includes(line.size)) {
                throw new ValidationError(`Size ${line.size} is not available for ${product.name}`)
            }
            subtotal += product.price * line.quantity
            return {
                productId: line.productId,
                name: product.name,
                price: product.price,
                image: product.image.slice(0, 1),
                size: line.size,
                quantity: line.quantity
            }
        })

        const amount = roundMoney(subtotal + DELIVERY_FEE)

        await orderModel.create({
            userId,
            items,
            address,
            amount,
            paymentMethod: "COD",
            payment: false,
            date: Date.now()
        })

        await userModel.findByIdAndUpdate(userId, { cartData: {} })

        res.json({ success: true, message: "Order placed", amount })

    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/order/userorders
const userOrders = async (req, res) => {
    try {
        const orders = await orderModel.find({ userId: req.userId }).sort({ date: -1 })
        res.json({ success: true, orders })
    } catch (error) {
        handleError(res, error)
    }
}

// GET /api/order/list  (admin)
const allOrders = async (req, res) => {
    try {
        const orders = await orderModel.find({}).sort({ date: -1 })
        res.json({ success: true, orders })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/order/status  (admin)
const updateStatus = async (req, res) => {
    try {
        const orderId = requireObjectId(req.body?.orderId, "Order")
        const status = requireOneOf(req.body?.status, "Status", ORDER_STATUSES)

        const order = await orderModel.findByIdAndUpdate(orderId, { status })
        if (!order) {
            throw new ValidationError("Order not found", 404)
        }
        res.json({ success: true, message: "Status updated" })
    } catch (error) {
        handleError(res, error)
    }
}

export { placeOrder, userOrders, allOrders, updateStatus }
