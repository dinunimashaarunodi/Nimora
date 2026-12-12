import userModel from "../models/userModel.js"
import productModel from "../models/productModel.js"
import { MAX_QUANTITY_PER_LINE } from "../config/shop.js"
import { ValidationError, handleError, requireObjectId, requireString, requireInt } from "../utils/validate.js"

const findUser = async (userId) => {
    const user = await userModel.findById(userId)
    if (!user) throw new ValidationError("User not found", 404)
    return user
}

// The product must exist and offer this size before it can go in a cart.
// This also guarantees cart keys are only real product IDs and sizes.
const checkProductSize = async (itemId, size) => {
    const product = await productModel.findById(itemId)
    if (!product) throw new ValidationError("Product not found", 404)
    if (!product.sizes.includes(size)) {
        throw new ValidationError(`Size ${size} is not available for this product`)
    }
}

// POST /api/cart/add
const addToCart = async (req, res) => {
    try {
        const itemId = requireObjectId(req.body?.itemId, "Product")
        const size = requireString(req.body?.size, "Size", { max: 10 })

        const user = await findUser(req.userId)
        await checkProductSize(itemId, size)

        const cartData = structuredClone(user.cartData || {})
        const current = cartData[itemId]?.[size] || 0
        if (current >= MAX_QUANTITY_PER_LINE) {
            throw new ValidationError(`You can add at most ${MAX_QUANTITY_PER_LINE} of one item`)
        }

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
            await checkProductSize(itemId, size)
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

export { addToCart, updateCart, getUserCart }
