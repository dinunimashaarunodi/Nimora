import mongoose from "mongoose"
import userModel from "../models/userModel.js"
import productModel from "../models/productModel.js"
import { MAX_QUANTITY_PER_LINE, MAX_ORDER_LINES } from "../config/shop.js"
import { ValidationError, handleError, requireObjectId, requireString, requireInt, requireObject } from "../utils/validate.js"
import { stockFor, notEnoughStockMessage } from "../utils/stock.js"

const OBJECT_ID = /^[a-f\d]{24}$/i

const findUser = async (userId) => {
    const user = await userModel.findById(userId)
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

// POST /api/cart/add
const addToCart = async (req, res) => {
    try {
        const itemId = requireObjectId(req.body?.itemId, "Product")
        const size = requireString(req.body?.size, "Size", { max: 10 })

        const user = await findUser(req.userId)
        const product = await findProductWithSize(itemId, size)

        const cartData = structuredClone(user.cartData || {})
        const current = cartData[itemId]?.[size] || 0
        if (current >= MAX_QUANTITY_PER_LINE) {
            throw new ValidationError(`You can add at most ${MAX_QUANTITY_PER_LINE} of one item`)
        }
        checkStock(product, size, current + 1)

        cartData[itemId] = { ...cartData[itemId], [size]: current + 1 }

        await userModel.findByIdAndUpdate(req.userId, { cartData })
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
        const size = requireString(req.body?.size, "Size", { max: 10 })
        const quantity = requireInt(req.body?.quantity, "Quantity", { min: 0, max: MAX_QUANTITY_PER_LINE })

        const user = await findUser(req.userId)
        const cartData = structuredClone(user.cartData || {})

        if (quantity === 0) {
            // Removing is always allowed, even if the product has since been deleted
            if (cartData[itemId] && Object.hasOwn(cartData[itemId], size)) {
                delete cartData[itemId][size]
                if (Object.keys(cartData[itemId]).length === 0) delete cartData[itemId]
            }
        } else {
            const product = await findProductWithSize(itemId, size)
            checkStock(product, size, quantity)
            cartData[itemId] = { ...cartData[itemId], [size]: quantity }
        }

        await userModel.findByIdAndUpdate(req.userId, { cartData })
        res.json({ success: true, message: "Cart updated" })

    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/cart/get
const getUserCart = async (req, res) => {
    try {
        const user = await findUser(req.userId)
        res.json({ success: true, cartData: user.cartData || {} })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/cart/merge
// Called right after login with the cart the visitor built as a guest.
// Quantities are added to the saved cart, capped by the per-item limit and
// stock. Lines for deleted products or sizes are quietly dropped.
const mergeCart = async (req, res) => {
    try {
        const guestCart = requireObject(req.body?.cartData, "Cart")
        const itemIds = Object.keys(guestCart)
        if (itemIds.length > MAX_ORDER_LINES) {
            throw new ValidationError("Too many items in cart")
        }

        const user = await findUser(req.userId)
        const cartData = structuredClone(user.cartData || {})

        const validIds = itemIds.filter((id) => OBJECT_ID.test(id))
        const products = await productModel.find({ _id: mongoose.trusted({ $in: validIds }) })
        const productsById = new Map(products.map((product) => [String(product._id), product]))

        for (const itemId of validIds) {
            const product = productsById.get(itemId)
            const sizes = guestCart[itemId]
            if (!product || product.hidden || sizes === null || typeof sizes !== "object") continue

            for (const [size, quantity] of Object.entries(sizes)) {
                if (!product.sizes.includes(size) || !Number.isInteger(quantity) || quantity < 1) continue
                const current = cartData[itemId]?.[size] || 0
                const merged = Math.min(current + quantity, MAX_QUANTITY_PER_LINE, stockFor(product, size))
                if (merged > 0) {
                    cartData[itemId] = { ...cartData[itemId], [size]: merged }
                }
            }
        }

        await userModel.findByIdAndUpdate(req.userId, { cartData })
        res.json({ success: true, cartData })

    } catch (error) {
        handleError(res, error)
    }
}

export { addToCart, updateCart, getUserCart, mergeCart }
