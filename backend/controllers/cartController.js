import mongoose from "mongoose"
import userModel from "../models/userModel.js"
import productModel from "../models/productModel.js"
import { MAX_QUANTITY_PER_LINE, MAX_ORDER_LINES } from "../config/shop.js"
import { ValidationError, handleError, requireObjectId, requireString, requireInt, requireObject } from "../utils/validate.js"
import { stockFor, notEnoughStockMessage } from "../utils/stock.js"
import { runTransaction } from "../utils/transaction.js"

const OBJECT_ID = /^[a-f\d]{24}$/i
// Sizes become part of a database path (cartData.<product>.<size>), so only
// plain letters, digits and spaces are allowed: "M", "XL", "One size".
const SIZE_KEY = /^[A-Za-z0-9][A-Za-z0-9 ]{0,9}$/

const requireCartSize = (value) => {
    const size = requireString(value, "Size", { max: 10 })
    if (!SIZE_KEY.test(size)) throw new ValidationError("Size is invalid")
    return size
}

const cartPath = (itemId, size) => `cartData.${itemId}.${size}`

const findUser = async (userId, session) => {
    const user = await userModel.findById(userId, null, { session })
    if (!user) throw new ValidationError("User not found", 404)
    return user
}

// The product must exist and offer this size before it can go in a cart.
// This also guarantees cart keys are only real product IDs and sizes.
const findProductWithSize = async (itemId, size) => {
    const product = await productModel.findById(itemId)
    if (!product || product.hidden) throw new ValidationError("This product is no longer available", 404)
    if (!product.sizes.includes(size)) {
        throw new ValidationError(`Size ${size} is not available for this product`)
    }
    return product
}

const checkStock = (product, size, wanted) => {
    const available = stockFor(product, size)
    if (wanted > available) {
        throw new ValidationError(notEnoughStockMessage(product.name, size, available), 409)
    }
}

// Cart changes touch only their own line, in one atomic update (R27), so two
// quick taps or two open tabs can't overwrite each other.

// POST /api/cart/add
const addToCart = async (req, res) => {
    try {
        const itemId = requireObjectId(req.body?.itemId, "Product")
        const size = requireCartSize(req.body?.size)
        const product = await findProductWithSize(itemId, size)
        checkStock(product, size, 1)

        // Add one, but only while the line is below both the per-item limit
        // and the stock. A missing line counts as 0.
        const limit = Math.min(MAX_QUANTITY_PER_LINE, stockFor(product, size))
        const path = cartPath(itemId, size)
        const result = await userModel.updateOne(
            { _id: req.userId, [path]: mongoose.trusted({ $not: { $gte: limit } }) },
            { $inc: { [path]: 1 } }
        )
        if (result.matchedCount !== 1) {
            // Find out why, for a message the customer can act on
            const user = await findUser(req.userId)
            const current = user.cartData?.[itemId]?.[size] || 0
            if (current >= MAX_QUANTITY_PER_LINE) {
                throw new ValidationError(`You can add at most ${MAX_QUANTITY_PER_LINE} of one item`)
            }
            checkStock(product, size, current + 1)
            throw new ValidationError("Your cart just changed. Please try again.", 409)
        }
        res.json({ success: true, message: "Added to cart" })

    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/cart/update
// quantity 0 removes the line.
const updateCart = async (req, res) => {
    try {
        const itemId = requireObjectId(req.body?.itemId, "Product")
        const size = requireCartSize(req.body?.size)
        const quantity = requireInt(req.body?.quantity, "Quantity", { min: 0, max: MAX_QUANTITY_PER_LINE })
        const path = cartPath(itemId, size)

        let result
        if (quantity === 0) {
            // Removing is always allowed, even if the product has since been deleted
            result = await userModel.updateOne({ _id: req.userId }, { $unset: { [path]: 1 } })
            // Drop the product's entry once its last size is gone
            await userModel.updateOne(
                { _id: req.userId, [`cartData.${itemId}`]: {} },
                { $unset: { [`cartData.${itemId}`]: 1 } }
            )
        } else {
            const product = await findProductWithSize(itemId, size)
            checkStock(product, size, quantity)
            result = await userModel.updateOne({ _id: req.userId }, { $set: { [path]: quantity } })
        }
        if (result.matchedCount !== 1) throw new ValidationError("User not found", 404)
        res.json({ success: true, message: "Cart updated" })

    } catch (error) {
        handleError(res, error)
    }
}

// GET /api/cart/get  (POST still accepted from older store versions)
const getUserCart = async (req, res) => {
    try {
        const user = await findUser(req.userId)
        res.set("Cache-Control", "private, no-store")
        res.json({ success: true, cartData: user.cartData || {} })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/cart/merge
// Called right after login with the cart the visitor built as a guest.
// Quantities are added to the saved cart, capped by the per-item limit and
// stock. Lines for deleted products or sizes are quietly dropped.
// Runs as a transaction, so a cart change made at the same moment is never
// lost: MongoDB runs it again on top of that change instead.
const mergeCart = async (req, res) => {
    try {
        const guestCart = requireObject(req.body?.cartData, "Cart")
        const itemIds = Object.keys(guestCart)
        if (itemIds.length > MAX_ORDER_LINES) {
            throw new ValidationError("Too many items in cart")
        }

        const validIds = itemIds.filter((id) => OBJECT_ID.test(id))
        const products = await productModel.find({ _id: mongoose.trusted({ $in: validIds }) })
        const productsById = new Map(products.map((product) => [String(product._id), product]))

        let cartData
        await runTransaction(async (session) => {
            const user = await findUser(req.userId, session)
            cartData = structuredClone(user.cartData || {})

            for (const itemId of validIds) {
                const product = productsById.get(itemId)
                const sizes = guestCart[itemId]
                if (!product || product.hidden || sizes === null || typeof sizes !== "object") continue

                for (const [size, quantity] of Object.entries(sizes)) {
                    if (!product.sizes.includes(size) || !SIZE_KEY.test(size) || !Number.isInteger(quantity) || quantity < 1) continue
                    const current = cartData[itemId]?.[size] || 0
                    const merged = Math.min(current + quantity, MAX_QUANTITY_PER_LINE, stockFor(product, size))
                    if (merged > 0) {
                        cartData[itemId] = { ...cartData[itemId], [size]: merged }
                    }
                }
            }

            await userModel.updateOne({ _id: req.userId }, { $set: { cartData } }, { session })
        })
        res.json({ success: true, cartData })

    } catch (error) {
        handleError(res, error)
    }
}

export { addToCart, updateCart, getUserCart, mergeCart }
