// Removes EVERY product from the store, so a fresh catalog can be added
// through the admin dashboard.
//
//   node scripts/clearProducts.js          -> dry run: only shows what would be deleted
//   node scripts/clearProducts.js --yes    -> really deletes
//
// What it does (with --yes):
//   1. Saves all products to backups/products-<date>.json first
//   2. Deletes the product images from Cloudinary (except images that past
//      orders still show in the order history)
//   3. Deletes all products
//   4. Empties every customer's saved cart (the carts only pointed at the
//      deleted products)
// Orders are NOT touched: they keep their own copy of name, price and image.
//
// Run it from the backend folder, on the machine whose .env has the real
// MONGODB_URI and CLOUDINARY_* values (the EC2 server).

import "dotenv/config"
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import mongoose from "mongoose"
import connectDB from "../config/db.js"
import connectCloudinary from "../config/cloudinary.js"
import productModel from "../models/productModel.js"
import userModel from "../models/userModel.js"
import { deleteUnusedImages } from "../utils/productImages.js"

const reallyDelete = process.argv.includes("--yes")

const missing = ["MONGODB_URI", "CLOUDINARY_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_SECRET_KEY"]
    .filter((key) => !process.env[key])
if (missing.length > 0) {
    console.error(`Missing in .env: ${missing.join(", ")}`)
    process.exit(1)
}

await connectDB()
await connectCloudinary()

const products = await productModel.find({}).lean()
const imageUrls = products.flatMap((product) => product.image || [])
const cartCount = await userModel.countDocuments({ cartData: mongoose.trusted({ $ne: {} }) })

console.log(`Database: ${mongoose.connection.host}/${mongoose.connection.name}`)
console.log(`Products: ${products.length}`)
console.log(`Product images: ${imageUrls.length}`)
console.log(`Customers with items in their cart: ${cartCount}`)

if (!reallyDelete) {
    console.log("\nDry run: nothing was deleted. Run again with --yes to delete.")
    await mongoose.disconnect()
    process.exit(0)
}

if (products.length > 0) {
    const backupDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "backups")
    fs.mkdirSync(backupDir, { recursive: true })
    const backupFile = path.join(backupDir, `products-${new Date().toISOString().replace(/[:.]/g, "-")}.json`)
    fs.writeFileSync(backupFile, JSON.stringify(products, null, 2))
    console.log(`\nBackup saved: ${backupFile}`)
}

const deletedImages = await deleteUnusedImages(imageUrls)
console.log(`Deleted ${deletedImages} images from Cloudinary (${imageUrls.length - deletedImages} kept for order history or not on Cloudinary)`)

const { deletedCount } = await productModel.deleteMany({})
console.log(`Deleted ${deletedCount} products`)

const { modifiedCount } = await userModel.updateMany({}, { cartData: {} })
console.log(`Emptied ${modifiedCount} carts`)

await mongoose.disconnect()
console.log("\nDone. Add the new products from the admin dashboard.")
