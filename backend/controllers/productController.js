import fs from "fs"
import { v2 as cloudinary } from "cloudinary"
import productModel from "../models/productModel.js"
import reviewModel from "../models/reviewModel.js"
import { deleteUnusedImages } from "../utils/productImages.js"
import { CATEGORIES, SUB_CATEGORIES, SIZES, MAX_PRODUCT_PRICE, MAX_STOCK } from "../config/shop.js"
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
    // Keep the standard S → XXL order and drop duplicates
    return SIZES.filter((size) => sizes.includes(size))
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

// Validates every field the add and edit forms share.
const parseProductFields = (body) => {
    const sizes = parseSizes(body.sizes)
    return {
        name: requireString(body.name, "Product name", { max: 200 }),
        description: requireString(body.description, "Description", { max: 5000 }),
        price: parsePrice(body.price),
        category: requireOneOf(body.category, "Category", CATEGORIES),
        subCategory: requireOneOf(body.subCategory, "Sub category", SUB_CATEGORIES),
        sizes,
        stock: parseStock(body.stock, sizes),
        bestseller: body.bestseller === "true"
    }
}

const IMAGE_SLOTS = ["image1", "image2", "image3", "image4"]

const uploadImage = async (file) => {
    const result = await cloudinary.uploader.upload(file.path, { resource_type: "image" })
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

        const update = { ...fields, image: images }
        // Older admin versions don't send stock: keep what is saved
        if (fields.stock === undefined) delete update.stock

        await productModel.findByIdAndUpdate(id, update)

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
const listProducts = async (req, res) => {
    try {
        const products = await productModel.find({})
        res.json({ success: true, products })
    } catch (error) {
        handleError(res, error)
    }
}

// POST /api/product/single
const singleProduct = async (req, res) => {
    try {
        const productId = requireObjectId(req.body?.productId, "Product")
        const product = await productModel.findById(productId)
        if (!product) {
            throw new ValidationError("Product not found", 404)
        }
        res.json({ success: true, product })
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

export { addProduct, updateProduct, listProducts, singleProduct, removeProduct }
