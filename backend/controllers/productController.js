import fs from "fs"
import mongoose from "mongoose"
import { v2 as cloudinary } from "cloudinary"
import productModel from "../models/productModel.js"
import { isAdminRequest } from "../middleware/adminAuth.js"
import reviewModel from "../models/reviewModel.js"
import { deleteUnusedImages } from "../utils/productImages.js"
import { cachedProductList, publicProduct } from "../utils/productCache.js"
import { CATALOG, CATEGORIES, SIZES, ONE_SIZE, MAX_PRODUCT_PRICE, MAX_STOCK } from "../config/shop.js"
import {
    ValidationError, handleError, requireString, requireObjectId, requireOneOf, roundMoney
} from "../utils/validate.js"

const parseSizes = (raw) => {
    let sizes
    try {
        sizes = JSON.parse(raw)
    } catch {
        throw new ValidationError("Sizes are invalid")
    }
    if (!Array.isArray(sizes) || sizes.length === 0) {
        throw new ValidationError("Select at least one size")
    }
    sizes.forEach((size) => requireOneOf(size, "Size", SIZES))
    // Keep the standard S → XL order and drop duplicates
    const clean = SIZES.filter((size) => sizes.includes(size))
    if (clean.includes(ONE_SIZE) && clean.length > 1) {
        throw new ValidationError(`"${ONE_SIZE}" can't be combined with other sizes`)
    }
    return clean
}

const parsePrice = (raw) => {
    const price = Number(raw)
    if (typeof raw !== "string" || raw.trim() === "" || !Number.isFinite(price) || price <= 0 || price > MAX_PRODUCT_PRICE) {
        throw new ValidationError(`Price must be a number above 0 and at most ${MAX_PRODUCT_PRICE}`)
    }
    return roundMoney(price)
}

// Stock arrives as JSON, e.g. {"S":4,"M":0}. Every chosen size needs a
// number. Missing entirely = stock not tracked (sent by older admin versions).
const parseStock = (raw, sizes) => {
    if (raw === undefined || raw === "") return undefined
    let stock
    try {
        stock = JSON.parse(raw)
    } catch {
        throw new ValidationError("Stock is invalid")
    }
    if (stock === null || typeof stock !== "object" || Array.isArray(stock)) {
        throw new ValidationError("Stock is invalid")
    }
    const clean = {}
    for (const size of sizes) {
        const count = stock[size]
        if (!Number.isInteger(count) || count < 0 || count > MAX_STOCK) {
            throw new ValidationError(`Enter the stock for size ${size} (a whole number from 0 to ${MAX_STOCK})`)
        }
        clean[size] = count
    }
    return clean
}

// The stock the admin form showed when it was opened (edit only), e.g.
// {"S":4,"M":0}. Missing or unreadable = unknown (older admin versions).
const parseStockBase = (raw) => {
    if (typeof raw !== "string" || raw === "") return null
    try {
        const base = JSON.parse(raw)
        return base && typeof base === "object" && !Array.isArray(base) ? base : null
    } catch {
        return null
    }
}

// Turns the stock typed in the edit form into a database update that keeps
// sales made while the form was open: for a size the product already tracks,
// only the change the admin made (typed - shown) is applied, as an atomic $inc.
// New sizes, or edits without a starting value, are set as typed. Sizes no
// longer offered are removed. `lowered` lists sizes that went down, which the
// caller stops at 0.
const buildStockUpdate = (product, sizes, typed, base) => {
    const saved = product.stock instanceof Map ? Object.fromEntries(product.stock) : (product.stock || {})
    const $set = {}
    const $inc = {}
    const $unset = {}
    const lowered = []
    for (const size of sizes) {
        const shown = base?.[size]
        if (Number.isInteger(shown) && Object.hasOwn(saved, size)) {
            const change = typed[size] - shown
            if (change !== 0) $inc[`stock.${size}`] = change
            if (change < 0) lowered.push(size)
        } else {
            $set[`stock.${size}`] = typed[size]
        }
    }
    for (const size of Object.keys(saved)) {
        if (!sizes.includes(size)) $unset[`stock.${size}`] = 1
    }
    return { $set, $inc, $unset, lowered }
}

// Validates every field the add and edit forms share.
const parseProductFields = (body) => {
    const sizes = parseSizes(body.sizes)
    const category = requireOneOf(body.category, "Category", CATEGORIES)
    return {
        name: requireString(body.name, "Product name", { max: 200 }),
        description: requireString(body.description, "Description", { max: 5000 }),
        price: parsePrice(body.price),
        category,
        subCategory: requireOneOf(body.subCategory, "Sub category", CATALOG[category]),
        sizes,
        stock: parseStock(body.stock, sizes),
        bestseller: body.bestseller === "true",
        // Older admin versions don't send it: undefined = leave as it is
        hidden: body.hidden === undefined ? undefined : body.hidden === "true"
    }
}

const IMAGE_SLOTS = ["image1", "image2", "image3", "image4"]

// Photos straight from a phone camera can be 4000+ pixels and several MB.
// Cloudinary stores at most 2000 × 2000 (same shape), which is plenty for
// zooming in; pages then ask for smaller copies (see productImage in the
// store and admin).
const UPLOAD_LIMIT = { width: 2000, height: 2000, crop: "limit" }

const uploadImage = async (file) => {
    const result = await cloudinary.uploader.upload(file.path, { resource_type: "image", transformation: [UPLOAD_LIMIT] })
    return result.secure_url
}

// POST /api/product/add
const addProduct = async (req, res) => {
    const uploaded = Object.values(req.files || {}).flat()

    try {
        const fields = parseProductFields(req.body || {})

        // Keep image1 → image4 order
        const images = IMAGE_SLOTS.map((key) => req.files?.[key]?.[0]).filter(Boolean)
        if (images.length === 0) {
            throw new ValidationError("At least one product image is required")
        }

        const imagesUrl = await Promise.all(images.map(uploadImage))

        await productModel.create({
            ...fields,
            hidden: fields.hidden === true,
            image: imagesUrl,
            date: Date.now()
        })

        res.json({ success: true, message: "Product added" })

    } catch (error) {
        handleError(res, error)
    } finally {
        // Always remove temp files, whether the upload worked or not
        uploaded.forEach((file) => fs.unlink(file.path, () => {}))
    }
}

// POST /api/product/update
// Same fields as add, plus the product id. Images are optional: a new file in
// slot imageN replaces the Nth image (or adds it); other images stay.
const updateProduct = async (req, res) => {
    const uploaded = Object.values(req.files || {}).flat()

    try {
        const body = req.body || {}
        const id = requireObjectId(body.id, "Product")
        const fields = parseProductFields(body)

        const product = await productModel.findById(id)
        if (!product) throw new ValidationError("Product not found", 404)

        const images = [...product.image]
        const replaced = []
        for (const [index, key] of IMAGE_SLOTS.entries()) {
            const file = req.files?.[key]?.[0]
            if (!file) continue
            const url = await uploadImage(file)
            const slot = Math.min(index, images.length)
            if (images[slot]) replaced.push(images[slot])
            images[slot] = url
        }

        const { stock: newStock, ...otherFields } = fields
        if (otherFields.hidden === undefined) delete otherFields.hidden
        const update = { $set: { ...otherFields, image: images } }
        let lowered = []
        if (newStock !== undefined) {
            const stockUpdate = buildStockUpdate(product, fields.sizes, newStock, parseStockBase(body.stockBase))
            Object.assign(update.$set, stockUpdate.$set)
            if (Object.keys(stockUpdate.$inc).length) update.$inc = stockUpdate.$inc
            if (Object.keys(stockUpdate.$unset).length) update.$unset = stockUpdate.$unset
            lowered = stockUpdate.lowered
        }
        // (Older admin versions don't send stock: what is saved is kept.)

        await productModel.updateOne({ _id: id }, update)
        // Lowering stock while items were selling could go below 0: stop at 0.
        for (const size of lowered) {
            await productModel.updateOne(
                { _id: id, [`stock.${size}`]: mongoose.trusted({ $lt: 0 }) },
                { $set: { [`stock.${size}`]: 0 } }
            )
        }

        if (replaced.length > 0) {
            try {
                await deleteUnusedImages(replaced)
            } catch (error) {
                console.error("Could not delete replaced images from Cloudinary:", error)
            }
        }

        res.json({ success: true, message: "Product updated" })

    } catch (error) {
        handleError(res, error)
    } finally {
        uploaded.forEach((file) => fs.unlink(file.path, () => {}))
    }
}

// GET /api/product/list
// The store gets only products shown in the store; the admin gets all.
const listProducts = async (req, res) => {
    try {
        if (isAdminRequest(req)) {
            // Admin: every product, hidden ones and exact stock included, never cached
            res.set("Cache-Control", "private, no-store")
            const products = await productModel.find({}).sort({ date: -1 })
            return res.json({ success: true, products })
        }
        const products = await cachedProductList(async () =>
            (await productModel.find({ hidden: mongoose.trusted({ $ne: true }) }).sort({ date: -1 }).lean()).map(publicProduct)
        )
        // Browsers check back each time (cheap: unchanged lists get a 304)
        res.set("Cache-Control", "no-cache")
        res.vary("token")
        res.json({ success: true, products })
    } catch (error) {
        handleError(res, error)
    }
}

// GET /api/product/single/:productId  (POST { productId } still accepted)
const singleProduct = async (req, res) => {
    try {
        const productId = requireObjectId(req.params?.productId ?? req.body?.productId, "Product")
        const product = await productModel.findById(productId)
        const admin = isAdminRequest(req)
        if (!product || (product.hidden && !admin)) {
            throw new ValidationError("Product not found", 404)
        }
        // Same rules as the product list: the admin's copy (exact stock) is
        // never stored; the public one is checked again each time (cheap 304s)
        res.set("Cache-Control", admin ? "private, no-store" : "no-cache")
        res.vary("token")
        res.json({ success: true, product: admin ? product : publicProduct(product) })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/product/remove
const removeProduct = async (req, res) => {
    try {
        const id = requireObjectId(req.body?.id, "Product")
        const product = await productModel.findByIdAndDelete(id)
        if (!product) {
            throw new ValidationError("Product not found", 404)
        }

        // The product is gone either way; a Cloudinary failure only leaves
        // unused images behind, so log it instead of failing the request.
        try {
            await deleteUnusedImages(product.image)
        } catch (error) {
            console.error("Could not delete product images from Cloudinary:", error)
        }

        await reviewModel.deleteMany({ productId: id })

        res.json({ success: true, message: "Product removed" })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/product/visibility  { id, hidden }  (admin)
// Hide a product from the store without deleting it (its reviews, stock and
// past orders stay), or show it again.
const setVisibility = async (req, res) => {
    try {
        const id = requireObjectId(req.body?.id, "Product")
        if (typeof req.body?.hidden !== "boolean") throw new ValidationError("hidden must be true or false")
        const product = await productModel.findByIdAndUpdate(id, { hidden: req.body.hidden })
        if (!product) throw new ValidationError("Product not found", 404)
        res.json({ success: true, message: req.body.hidden ? "Hidden from the store" : "Shown in the store" })
    } catch (error) {
        handleError(res, error)
    }
}

export { addProduct, updateProduct, listProducts, singleProduct, removeProduct, setVisibility }
