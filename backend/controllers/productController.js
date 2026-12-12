import fs from "fs"
import { v2 as cloudinary } from "cloudinary"
import productModel from "../models/productModel.js"
import { deleteUnusedImages } from "../utils/productImages.js"
import { CATEGORIES, SUB_CATEGORIES, SIZES, MAX_PRODUCT_PRICE } from "../config/shop.js"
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

// POST /api/product/add
const addProduct = async (req, res) => {
    const uploaded = Object.values(req.files || {}).flat()

    try {
        const body = req.body || {}
        const name = requireString(body.name, "Product name", { max: 200 })
        const description = requireString(body.description, "Description", { max: 5000 })
        const price = parsePrice(body.price)
        const category = requireOneOf(body.category, "Category", CATEGORIES)
        const subCategory = requireOneOf(body.subCategory, "Sub category", SUB_CATEGORIES)
        const sizes = parseSizes(body.sizes)

        // Keep image1 → image4 order
        const images = ["image1", "image2", "image3", "image4"]
            .map((key) => req.files?.[key]?.[0])
            .filter(Boolean)

        if (images.length === 0) {
            throw new ValidationError("At least one product image is required")
        }

        const imagesUrl = await Promise.all(
            images.map(async (item) => {
                const result = await cloudinary.uploader.upload(item.path, { resource_type: "image" })
                return result.secure_url
            })
        )

        await productModel.create({
            name,
            description,
            price,
            category,
            subCategory,
            sizes,
            bestseller: body.bestseller === "true",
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

        res.json({ success: true, message: "Product removed" })
    } catch (error) {
        handleError(res, error)
    }
}

export { addProduct, listProducts, singleProduct, removeProduct }
