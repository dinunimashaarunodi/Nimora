// Pages for search engines and link previews. The store is a single-page app,
// so crawlers that don't run JavaScript (WhatsApp, Facebook, Telegram…) see
// no product details. The store's Vercel config sends those crawlers here:
//
//   /sitemap.xml          -> list of pages for Google
//   /product/:id (bots)   -> /share/product/:id, a tiny page with preview tags
//
// Both are public and read-only.

import mongoose from "mongoose"
import productModel from "../models/productModel.js"
import { storeUrl } from "../utils/mailer.js"
import { publicIdFromUrl } from "../utils/productImages.js"

const OBJECT_ID = /^[a-f0-9]{24}$/i
const SHOP = "Nimora"
const DEFAULT_DESCRIPTION = "Shop women's clothing and accessories from Nimora, Sri Lanka: tops, dresses, sarees, bags and jewellery. Cash on delivery."

const escapeXml = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c])

const shorten = (text, max) => {
    const clean = String(text || "").replace(/\s+/g, " ").trim()
    return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean
}

// A 1200×630 JPEG of a Cloudinary product photo, padded on white, which is
// the size link previews use. Other URLs are returned unchanged.
const previewImage = (url) =>
    url && publicIdFromUrl(url)
        ? url.replace("/image/upload/", "/image/upload/c_pad,w_1200,h_630,b_white,f_jpg,q_auto/")
        : url

const pageHtml = ({ title, description, image, url, price }) => `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8">
<title>${escapeXml(title)}</title>
<meta name="description" content="${escapeXml(description)}">
<link rel="canonical" href="${escapeXml(url)}">
<meta property="og:site_name" content="${SHOP}">
<meta property="og:type" content="${price ? "product" : "website"}">
<meta property="og:title" content="${escapeXml(title)}">
<meta property="og:description" content="${escapeXml(description)}">
<meta property="og:url" content="${escapeXml(url)}">
${image ? `<meta property="og:image" content="${escapeXml(image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">` : ""}
${price ? `<meta property="product:price:amount" content="${price}">
<meta property="product:price:currency" content="LKR">` : ""}
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${escapeXml(url)}">
</head><body>
<p><a href="${escapeXml(url)}">${escapeXml(title)}</a></p>
</body></html>`

// GET /share/product/:id
const productPreview = async (req, res) => {
    const store = storeUrl()
    const id = String(req.params.id || "")
    const product = OBJECT_ID.test(id)
        ? await productModel.findOne({ _id: id, hidden: mongoose.trusted({ $ne: true }) }).select("name description price image").lean().catch(() => null)
        : null

    res.set("Cache-Control", "public, max-age=3600")
    res.type("html")
    if (!product) {
        return res.status(404).send(pageHtml({
            title: SHOP,
            description: DEFAULT_DESCRIPTION,
            image: store ? `${store}/og-image.jpg` : "",
            url: `${store}/collection`
        }))
    }
    const price = Number(product.price).toLocaleString("en-US", { maximumFractionDigits: 2 })
    res.send(pageHtml({
        title: `${product.name} – Rs. ${price} | ${SHOP}`,
        description: shorten(product.description, 200) || DEFAULT_DESCRIPTION,
        image: previewImage(product.image?.[0]),
        url: `${store}/product/${product._id}`,
        price: product.price
    }))
}

// GET /sitemap.xml
const sitemap = async (req, res, next) => {
    try {
        const store = storeUrl()
        const products = await productModel.find({ hidden: mongoose.trusted({ $ne: true }) }).select("_id date").sort({ date: -1 }).limit(45000).lean()
        const pages = ["/", "/collection", "/about", "/contact"].map((path) => `  <url><loc>${escapeXml(store + path)}</loc></url>`)
        const productPages = products.map((p) => {
            const lastmod = p.date ? `<lastmod>${new Date(p.date).toISOString().slice(0, 10)}</lastmod>` : ""
            return `  <url><loc>${escapeXml(`${store}/product/${p._id}`)}</loc>${lastmod}</url>`
        })
        res.set("Cache-Control", "public, max-age=3600")
        res.type("application/xml").send(
            `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...pages, ...productPages].join("\n")}\n</urlset>\n`
        )
    } catch (error) {
        next(error)
    }
}

export { productPreview, sitemap }
