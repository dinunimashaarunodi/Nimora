import { MAX_QUANTITY_PER_LINE } from "../config/shop.js"

// The store's product list, kept in memory for a minute so most visits don't
// need a database trip to Mumbai. Any change to a product (edit, stock change
// from an order, review rating, hide/show, delete) clears it straight away:
// see the hooks in models/productModel.js. One copy per server process (the
// shop runs one).
const TTL_MS = 60 * 1000
let cached = null // { at, products }
let version = 0

export const invalidateProductList = () => {
    cached = null
    version++
}

export const cachedProductList = async (load) => {
    if (cached && Date.now() - cached.at < TTL_MS) return cached.products
    const startedAt = version
    const products = await load()
    // Don't keep a list that was read while a product was being changed
    if (startedAt === version) cached = { at: Date.now(), products }
    return products
}

// What the public sees of a product: stock numbers are capped at the most one
// customer can buy at once, so "Only 3 left" still works but your real stock
// levels stay private. Admin requests get the full product.
export const publicProduct = (product) => {
    const plain = typeof product.toObject === "function" ? product.toObject() : { ...product }
    if (plain.stock) {
        const stock = plain.stock instanceof Map ? Object.fromEntries(plain.stock) : plain.stock
        plain.stock = Object.fromEntries(
            Object.entries(stock).map(([size, count]) => [size, Math.min(Number(count) || 0, MAX_QUANTITY_PER_LINE)])
        )
    }
    delete plain.hidden
    delete plain.__v
    return plain
}
