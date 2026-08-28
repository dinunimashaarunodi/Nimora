// One-time script to seed the database with the starter catalog and upload
// its images to Cloudinary. Run with: node seed.js
// Requires MONGODB_URI and CLOUDINARY_* to be set in backend/.env.
// Safe to run once; it skips seeding if products already exist.

import "dotenv/config"
import mongoose from "mongoose"
import path from "path"
import { fileURLToPath } from "url"
import { v2 as cloudinary } from "cloudinary"
import productModel from "./models/productModel.js"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const assetsDir = path.join(__dirname, "..", "frontend", "src", "assets")

const description = "A lightweight, usually knitted, pullover shirt, close-fitting and with a round neckline and short sleeves, worn as an undershirt or outer garment."

const products = [
    { name: "Women Round Neck Cotton Top", price: 100, images: ["p_img1.png"], category: "Women", subCategory: "Topwear", sizes: ["S", "M", "L"], bestseller: true },
    { name: "Men Round Neck Pure Cotton T-shirt", price: 200, images: ["p_img2_1.png", "p_img2_2.png", "p_img2_3.png", "p_img2_4.png"], category: "Men", subCategory: "Topwear", sizes: ["M", "L", "XL"], bestseller: true },
    { name: "Girls Round Neck Cotton Top", price: 220, images: ["p_img3.png"], category: "Kids", subCategory: "Topwear", sizes: ["S", "L", "XL"], bestseller: true },
    { name: "Men Round Neck Pure Cotton T-shirt", price: 110, images: ["p_img4.png"], category: "Men", subCategory: "Topwear", sizes: ["S", "M", "XXL"], bestseller: true },
    { name: "Women Round Neck Cotton Top", price: 130, images: ["p_img5.png"], category: "Women", subCategory: "Topwear", sizes: ["M", "L", "XL"], bestseller: true },
    { name: "Girls Round Neck Cotton Top", price: 140, images: ["p_img6.png"], category: "Kids", subCategory: "Topwear", sizes: ["S", "L", "XL"], bestseller: true },
    { name: "Men Tapered Fit Flat-Front Trousers", price: 190, images: ["p_img7.png"], category: "Men", subCategory: "Bottomwear", sizes: ["S", "L", "XL"], bestseller: false },
    { name: "Men Round Neck Pure Cotton T-shirt", price: 140, images: ["p_img8.png"], category: "Men", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Girls Round Neck Cotton Top", price: 100, images: ["p_img9.png"], category: "Kids", subCategory: "Topwear", sizes: ["M", "L", "XL"], bestseller: false },
    { name: "Men Tapered Fit Flat-Front Trousers", price: 110, images: ["p_img10.png"], category: "Men", subCategory: "Bottomwear", sizes: ["S", "L", "XL"], bestseller: false },
    { name: "Men Round Neck Pure Cotton T-shirt", price: 120, images: ["p_img11.png"], category: "Men", subCategory: "Topwear", sizes: ["S", "M", "L"], bestseller: false },
    { name: "Men Round Neck Pure Cotton T-shirt", price: 150, images: ["p_img12.png"], category: "Men", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Women Round Neck Cotton Top", price: 130, images: ["p_img13.png"], category: "Women", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Boy Round Neck Pure Cotton T-shirt", price: 160, images: ["p_img14.png"], category: "Kids", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Men Tapered Fit Flat-Front Trousers", price: 140, images: ["p_img15.png"], category: "Men", subCategory: "Bottomwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Girls Round Neck Cotton Top", price: 170, images: ["p_img16.png"], category: "Kids", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Men Tapered Fit Flat-Front Trousers", price: 150, images: ["p_img17.png"], category: "Men", subCategory: "Bottomwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Boy Round Neck Pure Cotton T-shirt", price: 180, images: ["p_img18.png"], category: "Kids", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Boy Round Neck Pure Cotton T-shirt", price: 160, images: ["p_img19.png"], category: "Kids", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Women Palazzo Pants with Waist Belt", price: 190, images: ["p_img20.png"], category: "Women", subCategory: "Bottomwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Women Zip-Front Relaxed Fit Jacket", price: 170, images: ["p_img21.png"], category: "Women", subCategory: "Winterwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Women Palazzo Pants with Waist Belt", price: 200, images: ["p_img22.png"], category: "Women", subCategory: "Bottomwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Boy Round Neck Pure Cotton T-shirt", price: 180, images: ["p_img23.png"], category: "Kids", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Boy Round Neck Pure Cotton T-shirt", price: 210, images: ["p_img24.png"], category: "Kids", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Girls Round Neck Cotton Top", price: 190, images: ["p_img25.png"], category: "Kids", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Women Zip-Front Relaxed Fit Jacket", price: 220, images: ["p_img26.png"], category: "Women", subCategory: "Winterwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Girls Round Neck Cotton Top", price: 200, images: ["p_img27.png"], category: "Kids", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Men Slim Fit Relaxed Denim Jacket", price: 230, images: ["p_img28.png"], category: "Men", subCategory: "Winterwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Women Round Neck Cotton Top", price: 210, images: ["p_img29.png"], category: "Women", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Girls Round Neck Cotton Top", price: 240, images: ["p_img30.png"], category: "Kids", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Men Round Neck Pure Cotton T-shirt", price: 220, images: ["p_img31.png"], category: "Men", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Men Round Neck Pure Cotton T-shirt", price: 250, images: ["p_img32.png"], category: "Men", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Girls Round Neck Cotton Top", price: 230, images: ["p_img33.png"], category: "Kids", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Women Round Neck Cotton Top", price: 260, images: ["p_img34.png"], category: "Women", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Women Zip-Front Relaxed Fit Jacket", price: 240, images: ["p_img35.png"], category: "Women", subCategory: "Winterwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Women Zip-Front Relaxed Fit Jacket", price: 270, images: ["p_img36.png"], category: "Women", subCategory: "Winterwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Women Round Neck Cotton Top", price: 250, images: ["p_img37.png"], category: "Women", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Men Round Neck Pure Cotton T-shirt", price: 280, images: ["p_img38.png"], category: "Men", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Men Printed Plain Cotton Shirt", price: 260, images: ["p_img39.png"], category: "Men", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Men Slim Fit Relaxed Denim Jacket", price: 290, images: ["p_img40.png"], category: "Men", subCategory: "Winterwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Men Round Neck Pure Cotton T-shirt", price: 270, images: ["p_img41.png"], category: "Men", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Boy Round Neck Pure Cotton T-shirt", price: 300, images: ["p_img42.png"], category: "Kids", subCategory: "Topwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Kid Tapered Slim Fit Trouser", price: 280, images: ["p_img43.png"], category: "Kids", subCategory: "Bottomwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Women Zip-Front Relaxed Fit Jacket", price: 310, images: ["p_img44.png"], category: "Women", subCategory: "Winterwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Men Slim Fit Relaxed Denim Jacket", price: 290, images: ["p_img45.png"], category: "Men", subCategory: "Winterwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Men Slim Fit Relaxed Denim Jacket", price: 320, images: ["p_img46.png"], category: "Men", subCategory: "Winterwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Kid Tapered Slim Fit Trouser", price: 300, images: ["p_img47.png"], category: "Kids", subCategory: "Bottomwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Men Slim Fit Relaxed Denim Jacket", price: 330, images: ["p_img48.png"], category: "Men", subCategory: "Winterwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Kid Tapered Slim Fit Trouser", price: 310, images: ["p_img49.png"], category: "Kids", subCategory: "Bottomwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Kid Tapered Slim Fit Trouser", price: 340, images: ["p_img50.png"], category: "Kids", subCategory: "Bottomwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Women Zip-Front Relaxed Fit Jacket", price: 320, images: ["p_img51.png"], category: "Women", subCategory: "Winterwear", sizes: ["S", "M", "L", "XL"], bestseller: false },
    { name: "Men Slim Fit Relaxed Denim Jacket", price: 350, images: ["p_img52.png"], category: "Men", subCategory: "Winterwear", sizes: ["S", "M", "L", "XL"], bestseller: false }
]

const run = async () => {
    await mongoose.connect(`${process.env.MONGODB_URI}/e-commerce`)
    console.log("Database connected")

    const existingCount = await productModel.countDocuments()
    if (existingCount > 0) {
        console.log(`Database already has ${existingCount} products. Skipping seed. Delete them first if you want to reseed.`)
        await mongoose.disconnect()
        return
    }

    cloudinary.config({
        cloud_name: process.env.CLOUDINARY_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_SECRET_KEY
    })

    let count = 0
    for (const p of products) {
        const imageUrls = await Promise.all(
            p.images.map(async (filename) => {
                const filePath = path.join(assetsDir, filename)
                const result = await cloudinary.uploader.upload(filePath, { resource_type: "image" })
                return result.secure_url
            })
        )

        await productModel.create({
            name: p.name,
            description,
            price: p.price,
            image: imageUrls,
            category: p.category,
            subCategory: p.subCategory,
            sizes: p.sizes,
            bestseller: p.bestseller,
            date: Date.now()
        })

        count++
        console.log(`Seeded ${count}/${products.length}: ${p.name}`)
    }

    console.log(`Done. Seeded ${count} products.`)
    await mongoose.disconnect()
}

run().catch((err) => {
    console.error(err)
    process.exit(1)
})
