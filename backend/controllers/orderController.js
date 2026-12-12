import mongoose from "mongoose"
import orderModel from "../models/orderModel.js"
import userModel from "../models/userModel.js"
import productModel from "../models/productModel.js"
import { DELIVERY_FEE, ORDER_STATUSES, MAX_QUANTITY_PER_LINE, MAX_ORDER_LINES } from "../config/shop.js"
import {
    ValidationError, handleError, requireString, requireEmail, requireObjectId,
    requireInt, requireOneOf, requireObject, roundMoney
} from "../utils/validate.js"
import { isStockTracked, stockFor, notEnoughStockMessage, reserveStock, releaseStock } from "../utils/stock.js"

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
// Lines for the same product and size are combined.
const parseRequestedItems = (raw) => {
    if (!Array.isArray(raw) || raw.length === 0) {
        throw new ValidationError("Cart is empty")
    }
    if (raw.length > MAX_ORDER_LINES) {
        throw new ValidationError(`An order can have at most ${MAX_ORDER_LINES} different items`)
    }
    const combined = new Map()
    for (const line of raw) {
        requireObject(line, "Order item")
        const productId = requireObjectId(line.productId, "Product")
        const size = requireString(line.size, "Size", { max: 10 })
        const quantity = requireInt(line.quantity, "Quantity", { min: 1, max: MAX_QUANTITY_PER_LINE })
        const key = `${productId}|${size}`
        const total = (combined.get(key)?.quantity || 0) + quantity
        if (total > MAX_QUANTITY_PER_LINE) {
            throw new ValidationError(`Quantity must be a whole number from 1 to ${MAX_QUANTITY_PER_LINE}`)
        }
        combined.set(key, { productId, size, quantity: total })
    }
    return [...combined.values()]
}

// POST /api/order/place  (Cash on Delivery)
// Prices and the total are always calculated here from the database, and
// stock is taken before the order is saved.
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
            const available = stockFor(product, line.size)
            if (line.quantity > available) {
                throw new ValidationError(`${notEnoughStockMessage(product.name, line.size, available)}. Please update your cart.`, 409)
            }
            subtotal += product.price * line.quantity
            return {
                productId: line.productId,
                name: product.name,
                price: product.price,
                image: product.image.slice(0, 1),
                size: line.size,
                quantity: line.quantity,
                stockDeducted: isStockTracked(product)
            }
        })

        const amount = roundMoney(subtotal + DELIVERY_FEE)

        await reserveStock(items)
        let order
        try {
            order = await orderModel.create({
                userId,
                items,
                address,
                amount,
                deliveryFee: DELIVERY_FEE,
                paymentMethod: "COD",
                payment: false,
                date: Date.now()
            })
        } catch (error) {
            await releaseStock(items)
            throw error
        }

        await userModel.findByIdAndUpdate(userId, { cartData: {} })

        res.json({ success: true, message: "Order placed", amount, orderId: order._id })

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

// POST /api/order/detail  (a customer's own order only)
const orderDetail = async (req, res) => {
    try {
        const orderId = requireObjectId(req.body?.orderId, "Order")
        const order = await orderModel.findOne({ _id: orderId, userId: req.userId })
        if (!order) throw new ValidationError("Order not found", 404)
        res.json({ success: true, order })
    } catch (error) {
        handleError(res, error)
    }
}

// Marks the order Cancelled (only once) and returns its stock.
// Returns null if no order matched the filter.
const cancelMatchingOrder = async (filter, cancelledBy) => {
    const order = await orderModel.findOneAndUpdate(
        filter,
        { status: "Cancelled", cancelledAt: Date.now(), cancelledBy }
    )
    if (order) await releaseStock(order.items)
    return order
}

// POST /api/order/cancel  (customer, only while the order is still "Order Placed")
const cancelOrder = async (req, res) => {
    try {
        const orderId = requireObjectId(req.body?.orderId, "Order")
        const order = await cancelMatchingOrder(
            { _id: orderId, userId: req.userId, status: "Order Placed" },
            "customer"
        )
        if (!order) {
            const exists = await orderModel.findOne({ _id: orderId, userId: req.userId })
            if (!exists) throw new ValidationError("Order not found", 404)
            throw new ValidationError(
                exists.status === "Cancelled"
                    ? "This order is already cancelled"
                    : "This order is already being prepared and can't be cancelled online. Please contact us.",
                409
            )
        }
        res.json({ success: true, message: "Order cancelled" })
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
// "Cancelled" is final: it returns the stock and can't be changed afterwards.
const updateStatus = async (req, res) => {
    try {
        const orderId = requireObjectId(req.body?.orderId, "Order")
        const status = requireOneOf(req.body?.status, "Status", ORDER_STATUSES)
        const notCancelled = { _id: orderId, status: mongoose.trusted({ $ne: "Cancelled" }) }

        const order = status === "Cancelled"
            ? await cancelMatchingOrder(notCancelled, "admin")
            : await orderModel.findOneAndUpdate(notCancelled, { status })

        if (!order) {
            const exists = await orderModel.findById(orderId)
            if (!exists) throw new ValidationError("Order not found", 404)
            throw new ValidationError("Cancelled orders can't be changed", 409)
        }
        res.json({ success: true, message: "Status updated" })
    } catch (error) {
        handleError(res, error)
    }
}

export { placeOrder, userOrders, orderDetail, cancelOrder, allOrders, updateStatus }
