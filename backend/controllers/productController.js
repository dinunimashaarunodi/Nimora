import fs from "fs"
import { v2 as cloudinary } from "cloudinary"
import productModel from "../models/productModel.js"

// POST /api/product/add
const addProduct = async (req, res) => {
    try {
        const { name, description, price, category, subCategory, sizes, bestseller } = req.body

        const image1 = req.files?.image1?.[0]
        const image2 = req.files?.image2?.[0]
        const image3 = req.files?.image3?.[0]
        const image4 = req.files?.image4?.[0]

        const images = [image1, image2, image3, image4].filter((item) => item !== undefined)

        if (images.length === 0) {
            return res.status(400).json({ success: false, message: "At least one product image is required" })
        }

        const imagesUrl = await Promise.all(
            images.map(async (item) => {
                const result = await cloudinary.uploader.upload(item.path, { resource_type: "image" })
                fs.unlink(item.path, () => {})
                return result.secure_url
            })
        )

        const product = new productModel({
            name,
            description,
            price: Number(price),
            category,
            subCategory,
            sizes: JSON.parse(sizes),
            bestseller: bestseller === "true",
            image: imagesUrl,
            date: Date.now()
        })

        await product.save()
        res.json({ success: true, message: "Product added" })

    } catch (error) {
        console.log(error)
        res.status(500).json({ success: false, message: "Something went wrong" })
    }
}

// GET /api/product/list
const listProducts = async (req, res) => {
    try {
        const products = await productModel.find({})
        res.json({ success: true, products })
    } catch (error) {
        console.log(error)
        res.status(500).json({ success: false, message: "Something went wrong" })
    }
}

// POST /api/product/single
const singleProduct = async (req, res) => {
    try {
        const { productId } = req.body
        const product = await productModel.findById(productId)
        if (!product) {
            return res.status(404).json({ success: false, message: "Product not found" })
        }
        res.json({ success: true, product })
    } catch (error) {
        console.log(error)
        res.status(500).json({ success: false, message: "Something went wrong" })
    }
}

// POST /api/product/remove
const removeProduct = async (req, res) => {
    try {
        await productModel.findByIdAndDelete(req.body.id)
        res.json({ success: true, message: "Product removed" })
    } catch (error) {
        console.log(error)
        res.status(500).json({ success: false, message: "Something went wrong" })
    }
}

export { addProduct, listProducts, singleProduct, removeProduct }
