import mongoose from "mongoose"
import { invalidateProductList } from "../utils/productCache.js"

const productSchema = new mongoose.Schema({
    name: { type: String, required: true },
    description: { type: String, required: true },
    price: { type: Number, required: true },
    image: { type: Array, required: true },
    category: { type: String, required: true },
    subCategory: { type: String, required: true },
    sizes: { type: Array, required: true },
    // How many are in stock for each size, e.g. { S: 4, M: 0, L: 12 }.
    // A product saved without any stock entries is "not tracked" (unlimited);
    // see utils/stock.js.
    stock: { type: Map, of: Number, default: undefined },
    bestseller: { type: Boolean, default: false },
    // Hidden by the admin: not shown or sold in the store, but kept with its
    // reviews and stock. Products saved before this existed are shown.
    hidden: { type: Boolean, default: false },
    // Kept up to date from visible reviews (controllers/reviewController.js)
    ratingAverage: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    date: { type: Number, required: true }
})

// Newest first (store, sitemap) and browsing by category
productSchema.index({ date: -1 })
productSchema.index({ category: 1, subCategory: 1, date: -1 })

// Any change to products clears the store's cached product list
productSchema.post(["save", "deleteOne"], { document: true, query: false }, invalidateProductList)
productSchema.post(
    ["updateOne", "updateMany", "findOneAndUpdate", "findOneAndReplace", "replaceOne", "findOneAndDelete", "deleteOne", "deleteMany"],
    { document: false, query: true },
    invalidateProductList
)
productSchema.post("insertMany", invalidateProductList)
productSchema.post("bulkWrite", invalidateProductList)

const productModel = mongoose.models.product || mongoose.model("product", productSchema)

export default productModel
