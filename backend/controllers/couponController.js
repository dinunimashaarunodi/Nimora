// Discount codes: created and managed in the admin (all routes admin-only).

import couponModel from "../models/couponModel.js"
import orderModel from "../models/orderModel.js"
import { ValidationError, handleError, requireObjectId, roundMoney } from "../utils/validate.js"
import { normalizeCode, MAX_PERCENT, describeCoupon } from "../utils/coupons.js"
import { MAX_PRODUCT_PRICE } from "../config/shop.js"

const number = (value, field, { min = 0, max = MAX_PRODUCT_PRICE, whole = false } = {}) => {
    if (value === undefined || value === null || value === "") return 0
    const n = Number(value)
    if (!Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n))) {
        throw new ValidationError(`${field} must be ${whole ? "a whole number" : "a number"} from ${min} to ${max.toLocaleString("en-US")}`)
    }
    return whole ? n : roundMoney(n)
}

const parseCoupon = (body = {}) => {
    const code = (() => {
        if (typeof body.code !== "string" || !/^[A-Za-z0-9-]{3,20}$/.test(body.code.trim())) {
            throw new ValidationError("Code must be 3–20 letters, numbers or dashes (e.g. NEWYEAR10)")
        }
        return normalizeCode(body.code)
    })()
    if (!["percent", "fixed"].includes(body.type)) throw new ValidationError("Choose % off or a fixed amount off")
    const value = body.type === "percent"
        ? number(body.value, "Percentage", { min: 1, max: MAX_PERCENT, whole: true })
        : number(body.value, "Amount off", { min: 1 })

    let expiresAt = null
    if (body.expiresAt) {
        // A date like "2026-12-31" means: valid until the end of that day in Sri Lanka
        const match = /^(\d{4}-\d{2}-\d{2})$/.exec(String(body.expiresAt))
        if (!match) throw new ValidationError("Expiry date is invalid")
        expiresAt = new Date(`${match[1]}T23:59:59.999+05:30`)
        if (Number.isNaN(expiresAt.getTime())) throw new ValidationError("Expiry date is invalid")
    }

    return {
        code,
        type: body.type,
        value,
        minOrder: number(body.minOrder, "Minimum order"),
        maxDiscount: body.type === "percent" ? number(body.maxDiscount, "Maximum discount") : 0,
        expiresAt,
        usageLimit: number(body.usageLimit, "Total uses", { max: 1_000_000, whole: true }),
        perCustomerLimit: number(body.perCustomerLimit, "Uses per customer", { max: 1000, whole: true }),
        active: body.active === undefined ? true : body.active === true,
        note: typeof body.note === "string" ? body.note.trim().slice(0, 200) : ""
    }
}

// GET /api/coupon/list
const listCoupons = async (req, res) => {
    try {
        const coupons = await couponModel.find({}).sort({ createdAt: -1 }).lean()
        // Rupees given away per code (orders not cancelled)
        const totals = await orderModel.aggregate([
            { $match: { "discount.code": { $exists: true }, status: { $ne: "Cancelled" } } },
            { $group: { _id: "$discount.code", given: { $sum: "$discount.amount" }, sales: { $sum: "$amount" } } }
        ])
        const byCode = new Map(totals.map((t) => [t._id, t]))
        res.json({
            success: true,
            coupons: coupons.map((c) => ({
                ...c,
                description: describeCoupon(c),
                expired: Boolean(c.expiresAt && new Date(c.expiresAt).getTime() < Date.now()),
                discountGiven: roundMoney(byCode.get(c.code)?.given || 0),
                salesWithCode: roundMoney(byCode.get(c.code)?.sales || 0)
            }))
        })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/coupon/save  { id?, code, type, value, minOrder, maxDiscount, expiresAt, usageLimit, perCustomerLimit, active, note }
const saveCoupon = async (req, res) => {
    try {
        const fields = parseCoupon(req.body)
        if (req.body?.id) {
            const id = requireObjectId(req.body.id, "Discount code")
            const coupon = await couponModel.findById(id)
            if (!coupon) throw new ValidationError("Discount code not found", 404)
            if (coupon.code !== fields.code && coupon.usedCount > 0) {
                throw new ValidationError("This code has already been used, so its name can't change. Create a new code instead.")
            }
            coupon.set(fields)
            await coupon.save()
            return res.json({ success: true, message: "Discount code saved" })
        }
        await couponModel.create(fields)
        res.json({ success: true, message: `Discount code ${fields.code} created` })
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({ success: false, message: "A discount code with this name already exists" })
        }
        handleError(res, error)
    }
}

// POST /api/coupon/toggle  { id, active }
const toggleCoupon = async (req, res) => {
    try {
        const id = requireObjectId(req.body?.id, "Discount code")
        if (typeof req.body?.active !== "boolean") throw new ValidationError("active must be true or false")
        const coupon = await couponModel.findByIdAndUpdate(id, { active: req.body.active })
        if (!coupon) throw new ValidationError("Discount code not found", 404)
        res.json({ success: true, message: req.body.active ? "Code turned on" : "Code turned off" })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/coupon/remove  { id }   (past orders keep their copy of the discount)
const removeCoupon = async (req, res) => {
    try {
        const id = requireObjectId(req.body?.id, "Discount code")
        const removed = await couponModel.findByIdAndDelete(id)
        if (!removed) throw new ValidationError("Discount code not found", 404)
        res.json({ success: true, message: "Discount code deleted" })
    } catch (error) {
        handleError(res, error)
    }
}

export { listCoupons, saveCoupon, toggleCoupon, removeCoupon }
