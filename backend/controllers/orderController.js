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
import { sendEmailInBackground, ownerEmail } from "../utils/mailer.js"
import { parseAddress } from "../utils/address.js"
import { nextOrderNumber } from "../utils/orderNumber.js"
import { rememberAddress } from "./accountController.js"
import { checkCoupon, claimCouponUse, releaseCouponUse, describeCoupon } from "../utils/coupons.js"
import {
    orderPlacedTemplate, orderStatusTemplate, NOTIFY_STATUSES,
    newOrderOwnerTemplate, customerCancelledOwnerTemplate
} from "../utils/emailTemplates.js"

// Order emails never delay or fail the request (see utils/mailer.js).
const emailCustomer = (order, template) =>
    sendEmailInBackground({ kind: "order", to: order.address?.email, toName: order.address?.firstName, ...template })

const emailOwner = (template) => {
    if (ownerEmail()) sendEmailInBackground({ kind: "owner", to: ownerEmail(), ...template })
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

// Looks up current prices and stock for the requested lines.
// Returns the order lines (snapshots) and the items subtotal.
const priceItems = async (requested) => {
    const productIds = [...new Set(requested.map((line) => line.productId))]
    const products = await productModel.find({ _id: mongoose.trusted({ $in: productIds }) })
    const productsById = new Map(products.map((product) => [String(product._id), product]))

    let subtotal = 0
    const items = requested.map((line) => {
        const product = productsById.get(line.productId)
        if (!product || product.hidden) {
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
    return { items, subtotal: roundMoney(subtotal) }
}

// The checkout id the store sends (see frontend PlaceOrder). Optional, so
// older store versions keep working without the retry protection.
const requestIdFrom = (body) => {
    const raw = body?.requestId
    if (raw === undefined || raw === null || raw === "") return undefined
    if (typeof raw !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(raw)) {
        throw new ValidationError("Checkout id is invalid. Please refresh the page and try again.")
    }
    return raw
}

// The answer for an order that already exists for this checkout id
const alreadyPlaced = (res, order) =>
    res.json({ success: true, message: "Order placed", amount: order.amount, orderId: order._id, alreadyPlaced: true })

// The optional discount code sent with checkout. Empty = none.
const couponCodeFrom = (body) => {
    const raw = body?.couponCode
    return typeof raw === "string" && raw.trim() !== "" ? raw : null
}

// POST /api/order/check-coupon  { items, couponCode }  (logged in)
// Shows the discount at checkout before the order is placed. The order
// itself checks everything again.
const checkCouponForCart = async (req, res) => {
    try {
        const { subtotal } = await priceItems(parseRequestedItems(req.body?.items))
        const { coupon, amount } = await checkCoupon(req.body?.couponCode, req.userId, subtotal)
        res.json({
            success: true,
            code: coupon.code,
            description: describeCoupon(coupon),
            subtotal,
            discount: amount,
            deliveryFee: DELIVERY_FEE,
            total: roundMoney(subtotal - amount + DELIVERY_FEE)
        })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/order/place  (Cash on Delivery)
// Prices, discount and the total are always calculated here from the
// database, and stock (and a discount-code use) is taken before the order
// is saved.
const placeOrder = async (req, res) => {
    try {
        const userId = req.userId
        const requestId = requestIdFrom(req.body)
        if (requestId) {
            const existing = await orderModel.findOne({ userId, requestId })
            if (existing) return alreadyPlaced(res, existing)
        }
        const requested = parseRequestedItems(req.body?.items)
        const address = parseAddress(req.body?.address)
        const { items, subtotal } = await priceItems(requested)

        let discount
        const couponCode = couponCodeFrom(req.body)
        if (couponCode) {
            const { coupon, amount: discountAmount } = await checkCoupon(couponCode, userId, subtotal)
            discount = { code: coupon.code, type: coupon.type, value: coupon.value, amount: discountAmount }
            await claimCouponUse(coupon)
        }
        const amount = roundMoney(subtotal - (discount?.amount || 0) + DELIVERY_FEE)

        let order
        try {
            await reserveStock(items)
        } catch (error) {
            await releaseCouponUse(discount?.code)
            throw error
        }
        try {
            const orderNumber = await nextOrderNumber()
            order = await orderModel.create({
                orderNumber,
                userId,
                items,
                address,
                subtotal,
                discount,
                amount,
                deliveryFee: DELIVERY_FEE,
                paymentMethod: "COD",
                payment: false,
                date: Date.now(),
                requestId,
                statusHistory: [{ status: "Order Placed", at: new Date(), by: "customer" }]
            })
        } catch (error) {
            await releaseStock(items)
            await releaseCouponUse(discount?.code)
            // Two copies of the same checkout arrived together: the other one
            // saved the order first, so answer with that one.
            if (error?.code === 11000 && requestId) {
                const existing = await orderModel.findOne({ userId, requestId })
                if (existing) return alreadyPlaced(res, existing)
            }
            throw error
        }

        await userModel.findByIdAndUpdate(userId, { cartData: {} })

        // "Save this address for next time" at checkout. Never fails the order.
        if (req.body?.saveAddress === true) {
            await rememberAddress(userId, address).catch((error) => console.error("Could not save address:", error.message))
        }

        emailCustomer(order, orderPlacedTemplate(order))
        emailOwner(newOrderOwnerTemplate(order))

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
    const order = await orderModel.findOneAndUpdate(filter, {
        $set: { status: "Cancelled", cancelledAt: Date.now(), cancelledBy },
        $push: { statusHistory: { status: "Cancelled", at: new Date(), by: cancelledBy } }
    })
    if (order) {
        await releaseStock(order.items)
        await releaseCouponUse(order.discount?.code)
    }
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
        emailCustomer(order, orderStatusTemplate(order, "Cancelled", "customer"))
        emailOwner(customerCancelledOwnerTemplate(order))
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

// POST /api/order/status  { orderId, status, allowBackward? }  (admin)
// Steps go forward: Order Placed → Packing → Shipped → Out for delivery →
// Delivered. Going back (e.g. a wrong click) needs allowBackward: true, which
// the admin page sends only after asking. "Cancelled" is final: it returns
// the stock and can't be changed afterwards.
// Cash on delivery: the order counts as paid once Delivered (and not paid
// again if it is moved back from Delivered).
const STEPS = ORDER_STATUSES.filter((s) => s !== "Cancelled")

const updateStatus = async (req, res) => {
    try {
        const orderId = requireObjectId(req.body?.orderId, "Order")
        const status = requireOneOf(req.body?.status, "Status", ORDER_STATUSES)
        const allowBackward = req.body?.allowBackward === true

        // Which current statuses may change to this one (never Cancelled, and
        // never the same status, so the history doesn't repeat a step)
        const from = status === "Cancelled" || allowBackward
            ? STEPS.filter((s) => s !== status)
            : STEPS.slice(0, STEPS.indexOf(status))
        const changeable = { _id: orderId, status: mongoose.trusted({ $in: from }) }

        const order = status === "Cancelled"
            ? await cancelMatchingOrder(changeable, "admin")
            : await orderModel.findOneAndUpdate(changeable, {
                $set: { status },
                $push: { statusHistory: { status, at: new Date(), by: "admin" } }
            })

        if (!order) {
            const exists = await orderModel.findById(orderId)
            if (!exists) throw new ValidationError("Order not found", 404)
            if (exists.status === "Cancelled") throw new ValidationError("Cancelled orders can't be changed", 409)
            if (exists.status === status) return res.json({ success: true, message: "Status updated" })
            // It is further along already: moving back needs confirming
            return res.status(409).json({
                success: false,
                needsConfirm: true,
                message: `This order is already "${exists.status}". Moving it back to "${status}" needs confirming.`
            })
        }

        if (status !== "Cancelled" && order.paymentMethod === "COD") {
            const paid = status === "Delivered"
            await orderModel.updateOne({ _id: orderId }, paid
                ? { $set: { payment: true, paidAt: new Date() } }
                : { $set: { payment: false }, $unset: { paidAt: 1 } })
        }

        // order is the version from before the update. A correction backwards
        // sends no email (the customer already heard about the later step).
        const movedBack = status !== "Cancelled" && STEPS.indexOf(status) < STEPS.indexOf(order.status)
        if (NOTIFY_STATUSES.includes(status) && !movedBack) {
            emailCustomer(order, orderStatusTemplate(order, status, "admin"))
        }
        res.json({ success: true, message: "Status updated" })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/order/tracking  { orderId, courier, trackingNumber }  (admin)
// Empty values clear them. Shown to the customer on their order page and
// in the "Shipped" email.
const optionalText = (value, field, max) => {
    if (value === undefined || value === null || value === "") return ""
    if (typeof value !== "string") throw new ValidationError(`${field} is invalid`)
    const text = value.trim()
    if (text.length > max) throw new ValidationError(`${field} must be at most ${max} characters`)
    return text
}
const updateTracking = async (req, res) => {
    try {
        const orderId = requireObjectId(req.body?.orderId, "Order")
        const courier = optionalText(req.body?.courier, "Courier", 60)
        const trackingNumber = optionalText(req.body?.trackingNumber, "Tracking number", 60)
        const update = {}
        const unset = {}
        if (courier) update.courier = courier; else unset.courier = 1
        if (trackingNumber) update.trackingNumber = trackingNumber; else unset.trackingNumber = 1
        const changes = {}
        if (Object.keys(update).length) changes.$set = update
        if (Object.keys(unset).length) changes.$unset = unset
        const order = await orderModel.findOneAndUpdate({ _id: orderId }, changes)
        if (!order) throw new ValidationError("Order not found", 404)
        res.json({ success: true, message: "Tracking details saved" })
    } catch (error) {
        handleError(res, error)
    }
}

export { checkCouponForCart, placeOrder, userOrders, orderDetail, cancelOrder, allOrders, updateStatus, updateTracking }
