// A logged-in customer's own account: name, saved addresses, wishlist.
// (Password changes are in userController, next to login and reset.)

import mongoose from "mongoose"
import userModel from "../models/userModel.js"
import productModel from "../models/productModel.js"
import { ValidationError, handleError, requireString, requireObjectId } from "../utils/validate.js"
import { parseAddress, sameAddress } from "../utils/address.js"

export const MAX_ADDRESSES = 5
const MAX_WISHLIST = 100

const loadUser = async (userId, fields) => {
    const user = await userModel.findById(userId).select(fields)
    if (!user) throw new ValidationError("Not Authorized. Please login again.", 401)
    return user
}

// POST /api/user/profile  { name }
const updateProfile = async (req, res) => {
    try {
        const name = requireString(req.body?.name, "Name", { max: 100 })
        const user = await loadUser(req.userId, "name")
        user.name = name
        await user.save()
        res.json({ success: true, message: "Profile saved", name })
    } catch (error) {
        handleError(res, error)
    }
}

// ---------- Saved addresses ----------

// GET /api/user/addresses
const listAddresses = async (req, res) => {
    try {
        const user = await loadUser(req.userId, "addresses")
        res.json({ success: true, addresses: user.addresses })
    } catch (error) {
        handleError(res, error)
    }
}

// Adds an address unless the same one is already saved. Returns false when
// the list is full. Used by the address book and by checkout.
export const rememberAddress = async (userId, address) => {
    const user = await userModel.findById(userId).select("addresses")
    if (!user) return false
    if (user.addresses.some((saved) => sameAddress(saved, address))) return true
    if (user.addresses.length >= MAX_ADDRESSES) return false
    user.addresses.push(address)
    await user.save()
    return true
}

// POST /api/user/addresses/save  { address, id? }  (id = edit that one)
const saveAddress = async (req, res) => {
    try {
        const address = parseAddress(req.body?.address)
        const id = req.body?.id ? requireObjectId(req.body.id, "Address") : null
        const user = await loadUser(req.userId, "addresses")

        if (id) {
            const existing = user.addresses.id(id)
            if (!existing) throw new ValidationError("Address not found", 404)
            existing.set(address)
        } else {
            if (user.addresses.some((saved) => sameAddress(saved, address))) {
                return res.json({ success: true, message: "This address is already saved", addresses: user.addresses })
            }
            if (user.addresses.length >= MAX_ADDRESSES) {
                throw new ValidationError(`You can save up to ${MAX_ADDRESSES} addresses. Please delete one first.`)
            }
            user.addresses.push(address)
        }
        await user.save()
        res.json({ success: true, message: "Address saved", addresses: user.addresses })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/user/addresses/remove  { id }
const removeAddress = async (req, res) => {
    try {
        const id = requireObjectId(req.body?.id, "Address")
        const user = await loadUser(req.userId, "addresses")
        const existing = user.addresses.id(id)
        if (!existing) throw new ValidationError("Address not found", 404)
        existing.deleteOne()
        await user.save()
        res.json({ success: true, message: "Address deleted", addresses: user.addresses })
    } catch (error) {
        handleError(res, error)
    }
}

// ---------- Wishlist ----------

// GET /api/user/wishlist  -> product IDs, newest first (deleted products left out)
const getWishlist = async (req, res) => {
    try {
        const user = await loadUser(req.userId, "wishlist")
        const existing = await productModel
            .find({ _id: mongoose.trusted({ $in: user.wishlist }) })
            .select("_id")
            .lean()
        const ids = new Set(existing.map((p) => String(p._id)))
        const wishlist = user.wishlist.filter((id) => ids.has(id))
        if (wishlist.length !== user.wishlist.length) {
            user.wishlist = wishlist
            await user.save()
        }
        res.json({ success: true, wishlist })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/user/wishlist/toggle  { productId }  -> adds or removes it
const toggleWishlist = async (req, res) => {
    try {
        const productId = requireObjectId(req.body?.productId, "Product")
        const user = await loadUser(req.userId, "wishlist")
        let saved
        if (user.wishlist.includes(productId)) {
            user.wishlist = user.wishlist.filter((id) => id !== productId)
            saved = false
        } else {
            if (!(await productModel.exists({ _id: productId }))) {
                throw new ValidationError("This product is no longer available", 404)
            }
            if (user.wishlist.length >= MAX_WISHLIST) {
                throw new ValidationError(`Your wishlist is full (${MAX_WISHLIST} items). Please remove some first.`)
            }
            user.wishlist = [productId, ...user.wishlist]
            saved = true
        }
        await user.save()
        res.json({
            success: true,
            saved,
            message: saved ? "Saved to your wishlist" : "Removed from your wishlist",
            wishlist: user.wishlist
        })
    } catch (error) {
        handleError(res, error)
    }
}

export { updateProfile, listAddresses, saveAddress, removeAddress, getWishlist, toggleWishlist }
