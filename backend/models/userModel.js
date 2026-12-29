import mongoose from "mongoose"

// A saved delivery address (same fields as an order address)
const savedAddressSchema = new mongoose.Schema({
    firstName: String,
    lastName: String,
    email: String,
    street: String,
    city: String,
    state: String,
    zipcode: String,
    country: String,
    phone: String
})

const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    cartData: { type: Object, default: {} },
    addresses: { type: [savedAddressSchema], default: [] },
    // Product IDs the customer saved, newest first
    wishlist: { type: [String], default: [] },

    // Email confirmation. Accounts made before this existed start unconfirmed.
    emailVerified: { type: Boolean, default: false },
    // Only a SHA-256 hash of each emailed link's secret is stored, so a
    // database leak doesn't hand out working links.
    emailVerifyTokenHash: { type: String, index: { sparse: true } },
    emailVerifyExpires: Date,
    emailVerifySentAt: Date,

    resetTokenHash: { type: String, index: { sparse: true } },
    resetTokenExpires: Date,
    resetSentAt: Date,

    // Raised on every password change/reset; logins carrying an older
    // version stop working (middleware/auth.js).
    tokenVersion: { type: Number, default: 0 },
    passwordChangedAt: Date
}, { minimize: false, timestamps: true })

// Dashboard: new customers in the last 30 days
userSchema.index({ createdAt: -1 })

const userModel = mongoose.models.user || mongoose.model("user", userSchema)

export default userModel
