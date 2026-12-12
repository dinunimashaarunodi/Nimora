import mongoose from "mongoose"
import { v2 as cloudinary } from "cloudinary"
import orderModel from "../models/orderModel.js"

// https://res.cloudinary.com/<cloud>/image/upload/v1712345678/folder/name.png
//   -> "folder/name"
// Returns null for anything that isn't an image in this Cloudinary account.
export const publicIdFromUrl = (url) => {
    try {
        const { hostname, pathname } = new URL(url)
        if (hostname !== "res.cloudinary.com") return null
        const prefix = `/${process.env.CLOUDINARY_NAME}/image/upload/`
        if (!pathname.startsWith(prefix)) return null
        const rest = pathname.slice(prefix.length).replace(/^v\d+\//, "")
        const publicId = decodeURIComponent(rest.replace(/\.[a-z0-9]+$/i, ""))
        return publicId || null
    } catch {
        return null
    }
}

// Deletes product images from Cloudinary, except images that an existing
// order still shows in the order history. Returns how many were deleted.
export const deleteUnusedImages = async (urls) => {
    const unique = [...new Set(urls)]
    if (unique.length === 0) return 0

    const orders = await orderModel.find(
        { "items.image": mongoose.trusted({ $in: unique }) },
        { "items.image": 1 }
    )
    const usedByOrders = new Set(orders.flatMap((order) => order.items.flatMap((item) => item.image || [])))

    const publicIds = unique
        .filter((url) => !usedByOrders.has(url))
        .map(publicIdFromUrl)
        .filter(Boolean)

    // The Cloudinary API accepts at most 100 IDs per call
    for (let i = 0; i < publicIds.length; i += 100) {
        await cloudinary.api.delete_resources(publicIds.slice(i, i + 100), { resource_type: "image" })
    }
    return publicIds.length
}
