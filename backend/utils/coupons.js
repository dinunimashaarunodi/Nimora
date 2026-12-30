// Discount code rules, used when checking a code at checkout and when the
// order is placed. Discounts apply to the items subtotal only, never to the
// delivery fee.

import mongoose from "mongoose"
import couponModel from "../models/couponModel.js"
import orderModel from "../models/orderModel.js"
import { ValidationError, roundMoney } from "./validate.js"

export const MAX_PERCENT = 90

export const normalizeCode = (raw) => {
    if (typeof raw !== "string") throw new ValidationError("Please enter a discount code")
    const code = raw.trim().toUpperCase()
    if (!/^[A-Z0-9-]{3,20}$/.test(code)) throw new ValidationError("This discount code doesn't exist")
    return code
}

const money = (n) => `Rs. ${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}`

// "10% off (up to Rs. 1,000)" / "Rs. 500 off"
export const describeCoupon = (coupon) =>
    coupon.type === "percent"
        ? `${coupon.value}% off${coupon.maxDiscount > 0 ? ` (up to ${money(coupon.maxDiscount)})` : ""}`
        : `${money(coupon.value)} off`

// How much the code takes off this subtotal (never more than the subtotal)
export const discountFor = (coupon, subtotal) => {
    let amount = coupon.type === "percent" ? (subtotal * coupon.value) / 100 : coupon.value
    if (coupon.type === "percent" && coupon.maxDiscount > 0) amount = Math.min(amount, coupon.maxDiscount)
    return roundMoney(Math.min(amount, subtotal))
}

// Finds the code and checks every rule for this customer and subtotal.
// Returns { coupon, amount }, or throws a message the customer can act on.
// session: when called inside the checkout transaction.
export const checkCoupon = async (rawCode, userId, subtotal, session) => {
    const code = normalizeCode(rawCode)
    const coupon = await couponModel.findOne({ code }, null, { session })
    if (!coupon || !coupon.active) throw new ValidationError("This discount code doesn't exist")
    if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
        throw new ValidationError("This discount code has expired")
    }
    if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
        throw new ValidationError("This discount code has already been fully used")
    }
    if (subtotal < coupon.minOrder) {
        throw new ValidationError(`This code needs an order of at least ${money(coupon.minOrder)} (before delivery)`)
    }
    if (coupon.perCustomerLimit > 0) {
        const used = await orderModel.countDocuments({
            userId,
            "discount.code": code,
            status: mongoose.trusted({ $ne: "Cancelled" })
        }, { session })
        if (used >= coupon.perCustomerLimit) {
            throw new ValidationError(
                coupon.perCustomerLimit === 1
                    ? "You've already used this discount code"
                    : `You've already used this discount code ${coupon.perCustomerLimit} times`
            )
        }
    }
    return { coupon, amount: discountFor(coupon, subtotal) }
}

// Counts one use, atomically, so a limited code can't be over-used by two
// orders at the same moment. Throws if it ran out in the meantime.
export const claimCouponUse = async (coupon, session) => {
    const filter = { _id: coupon._id, active: true }
    if (coupon.usageLimit > 0) filter.usedCount = mongoose.trusted({ $lt: coupon.usageLimit })
    const result = await couponModel.updateOne(filter, { $inc: { usedCount: 1 } }, { session })
    if (result.modifiedCount !== 1) {
        throw new ValidationError("This discount code has just run out. Please remove it and try again.", 409)
    }
}

// Gives a use back (order cancelled, or the order couldn't be saved)
export const releaseCouponUse = async (code, session) => {
    if (!code) return
    await couponModel.updateOne({ code, usedCount: mongoose.trusted({ $gt: 0 }) }, { $inc: { usedCount: -1 } }, { session })
}
