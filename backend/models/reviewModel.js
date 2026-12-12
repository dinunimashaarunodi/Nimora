import mongoose from "mongoose"

// A product review. Only customers with a Delivered order containing the
// product can write one; one review per customer per product (they can edit it).
const reviewSchema = new mongoose.Schema({
    productId: { type: String, required: true },
    userId: { type: String, required: true },
    name: { type: String, required: true },     // shown publicly, e.g. "Dinu N."
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "" },
    hidden: { type: Boolean, default: false }   // hidden by the admin
}, { timestamps: true })

reviewSchema.index({ productId: 1, userId: 1 }, { unique: true })
reviewSchema.index({ productId: 1, hidden: 1, createdAt: -1 })

const reviewModel = mongoose.models.review || mongoose.model("review", reviewSchema)

export default reviewModel
