import mongoose from "mongoose"

// A discount code, created in the admin. It takes money off the items only:
// the delivery fee is always charged in full.
const couponSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true },   // stored in CAPITALS
    type: { type: String, required: true, enum: ["percent", "fixed"] },
    value: { type: Number, required: true },                 // 10 = 10% or Rs. 10
    minOrder: { type: Number, default: 0 },                  // items subtotal needed
    maxDiscount: { type: Number, default: 0 },               // cap for % codes; 0 = no cap
    expiresAt: { type: Date, default: null },                // null = never
    usageLimit: { type: Number, default: 0 },                // total uses; 0 = unlimited
    perCustomerLimit: { type: Number, default: 1 },          // 0 = unlimited
    usedCount: { type: Number, default: 0 },                 // orders using it (cancelled ones give it back)
    active: { type: Boolean, default: true },
    note: { type: String, default: "" }                      // for the admin only
}, { timestamps: true })

const couponModel = mongoose.models.coupon || mongoose.model("coupon", couponSchema)

export default couponModel
