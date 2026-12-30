// Product reviews from customers who received the product.
// Reviews appear straight away; the admin can hide or delete any of them.

import mongoose from "mongoose"
import reviewModel from "../models/reviewModel.js"
import productModel from "../models/productModel.js"
import orderModel from "../models/orderModel.js"
import userModel from "../models/userModel.js"
import { ValidationError, handleError, requireObjectId, requireInt } from "../utils/validate.js"

const LIST_LIMIT = 100
const MAX_COMMENT = 1000

// "Dinu Nimasha" -> "Dinu N." (a little privacy for reviewers)
const publicName = (fullName = "") => {
    const parts = String(fullName).trim().split(/\s+/).filter(Boolean)
    if (parts.length === 0) return "Customer"
    return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`
}

const hasReceived = (userId, productId) =>
    orderModel.exists({ userId, status: "Delivered", "items.productId": productId })

// Saves the average and count on the product, so product lists can show
// stars without loading every review.
export const refreshProductRating = async (productId) => {
    const [row] = await reviewModel.aggregate([
        { $match: { productId, hidden: false } },
        { $group: { _id: null, average: { $avg: "$rating" }, count: { $sum: 1 } } }
    ])
    await productModel.updateOne(
        { _id: productId },
        { ratingAverage: row ? Math.round(row.average * 10) / 10 : 0, ratingCount: row?.count || 0 }
    )
}

const productIdFrom = (req) => requireObjectId(req.body?.productId ?? req.query?.productId, "Product")

// GET /api/review/list?productId=…  (public)
const listReviews = async (req, res) => {
    try {
        const productId = productIdFrom(req)
        const [reviews, breakdownRows] = await Promise.all([
            reviewModel.find({ productId, hidden: false }).sort({ createdAt: -1 }).limit(LIST_LIMIT)
                .select("name rating comment createdAt updatedAt").lean(),
            reviewModel.aggregate([
                { $match: { productId, hidden: false } },
                { $group: { _id: "$rating", count: { $sum: 1 } } }
            ])
        ])
        const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
        let total = 0
        let count = 0
        for (const row of breakdownRows) {
            breakdown[row._id] = row.count
            total += row._id * row.count
            count += row.count
        }
        res.json({
            success: true,
            reviews,
            summary: { count, average: count ? Math.round((total / count) * 10) / 10 : 0, breakdown }
        })
    } catch (error) {
        handleError(res, error)
    }
}

// GET /api/review/mine?productId=…  (logged in; POST { productId } still accepted)
// Can this customer review it, and their existing review if any.
const myReview = async (req, res) => {
    try {
        const productId = productIdFrom(req)
        const [received, review] = await Promise.all([
            hasReceived(req.userId, productId),
            reviewModel.findOne({ productId, userId: req.userId }).select("rating comment hidden").lean()
        ])
        res.set("Cache-Control", "private, no-store")
        res.json({ success: true, canReview: Boolean(received), review })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/review/save  { productId, rating, comment }  (logged in, received the product)
const saveReview = async (req, res) => {
    try {
        const productId = productIdFrom(req)
        const rating = requireInt(req.body?.rating, "Rating", { min: 1, max: 5 })
        const rawComment = req.body?.comment ?? ""
        if (typeof rawComment !== "string") throw new ValidationError("Comment is invalid")
        const comment = rawComment.trim()
        if (comment.length > MAX_COMMENT) throw new ValidationError(`Your review can be at most ${MAX_COMMENT} characters`)

        if (!(await productModel.exists({ _id: productId }))) {
            throw new ValidationError("This product is no longer available", 404)
        }
        if (!(await hasReceived(req.userId, productId))) {
            throw new ValidationError("You can review this product after your order with it has been delivered.", 403)
        }
        const user = await userModel.findById(req.userId).select("name")
        if (!user) throw new ValidationError("Not Authorized. Please login again.", 401)

        const existing = await reviewModel.findOne({ productId, userId: req.userId })
        if (existing) {
            existing.set({ rating, comment, name: publicName(user.name) })
            await existing.save()
        } else {
            await reviewModel.create({ productId, userId: req.userId, name: publicName(user.name), rating, comment })
        }
        await refreshProductRating(productId)
        res.json({ success: true, message: existing ? "Your review has been updated" : "Thank you for your review!" })
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({ success: false, message: "You've already reviewed this product. Refresh the page to edit it." })
        }
        handleError(res, error)
    }
}

// POST /api/review/delete  { productId }  (logged in: their own review)
const deleteMyReview = async (req, res) => {
    try {
        const productId = productIdFrom(req)
        const removed = await reviewModel.findOneAndDelete({ productId, userId: req.userId })
        if (!removed) throw new ValidationError("Review not found", 404)
        await refreshProductRating(productId)
        res.json({ success: true, message: "Your review has been deleted" })
    } catch (error) {
        handleError(res, error)
    }
}

// ---------- Admin ----------

// GET /api/review/all  (admin) newest first, with product names
const allReviews = async (req, res) => {
    try {
        const reviews = await reviewModel.find({}).sort({ createdAt: -1 }).limit(1000).lean()
        const ids = [...new Set(reviews.map((r) => r.productId))]
        const products = await productModel.find({ _id: mongoose.trusted({ $in: ids }) }).select("name image").lean()
        const byId = new Map(products.map((p) => [String(p._id), p]))
        res.json({
            success: true,
            reviews: reviews.map((r) => ({
                ...r,
                productName: byId.get(r.productId)?.name || "(deleted product)",
                productImage: byId.get(r.productId)?.image?.[0] || ""
            }))
        })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/review/hide  { id, hidden }  (admin)
const hideReview = async (req, res) => {
    try {
        const id = requireObjectId(req.body?.id, "Review")
        if (typeof req.body?.hidden !== "boolean") throw new ValidationError("hidden must be true or false")
        const review = await reviewModel.findByIdAndUpdate(id, { hidden: req.body.hidden })
        if (!review) throw new ValidationError("Review not found", 404)
        await refreshProductRating(review.productId)
        res.json({ success: true, message: req.body.hidden ? "Review hidden from the store" : "Review shown again" })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/review/remove  { id }  (admin)
const removeReview = async (req, res) => {
    try {
        const id = requireObjectId(req.body?.id, "Review")
        const review = await reviewModel.findByIdAndDelete(id)
        if (!review) throw new ValidationError("Review not found", 404)
        await refreshProductRating(review.productId)
        res.json({ success: true, message: "Review deleted" })
    } catch (error) {
        handleError(res, error)
    }
}

export { listReviews, myReview, saveReview, deleteMyReview, allReviews, hideReview, removeReview }
