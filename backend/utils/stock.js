// Stock per size.
//
// A product whose `stock` has no entries is "not tracked": it never runs out.
// That keeps products created before stock existed orderable until the admin
// edits them and enters stock. Once any size has a stock number, every size is
// tracked, and a size with no number counts as 0.

import mongoose from "mongoose"
import productModel from "../models/productModel.js"
import { ValidationError } from "./validate.js"

const stockEntries = (product) => {
    const stock = product?.stock
    if (!stock) return {}
    return stock instanceof Map ? Object.fromEntries(stock) : stock
}

export const isStockTracked = (product) => Object.keys(stockEntries(product)).length > 0

// How many of this size can be bought. Infinity when stock isn't tracked.
export const stockFor = (product, size) => {
    if (!isStockTracked(product)) return Infinity
    const count = stockEntries(product)[size]
    return Number.isInteger(count) && count > 0 ? count : 0
}

export const notEnoughStockMessage = (name, size, available) =>
    available <= 0
        ? `${name} (size ${size}) is out of stock`
        : `Only ${available} left of ${name} (size ${size})`

// Takes stock for each order line in one atomic update per line, so two
// customers can never buy the same last item. If any line fails, the error is
// thrown and everything taken so far is put back: by hand, or, inside a
// transaction (session given), by MongoDB throwing the transaction away.
// lines: [{ productId, name, size, quantity, stockDeducted }]
export const reserveStock = async (lines, session) => {
    const taken = []
    try {
        for (const line of lines) {
            if (!line.stockDeducted) continue
            const key = `stock.${line.size}`
            const result = await productModel.updateOne(
                { _id: line.productId, [key]: mongoose.trusted({ $gte: line.quantity }) },
                { $inc: { [key]: -line.quantity } },
                { session }
            )
            if (result.modifiedCount !== 1) {
                const fresh = await productModel.findById(line.productId, null, { session })
                throw new ValidationError(
                    `${notEnoughStockMessage(line.name, line.size, stockFor(fresh, line.size))}. Please update your cart.`,
                    409
                )
            }
            taken.push(line)
        }
    } catch (error) {
        if (!session) await releaseStock(taken)
        throw error
    }
}

// Puts stock back (cancelled order, or a failed order). Only for lines whose
// stock was actually taken, and only if the product still tracks that size.
// Inside a transaction (session given) a failure is thrown, so the whole
// transaction is undone instead of half-done.
export const releaseStock = async (lines, session) => {
    for (const line of lines) {
        if (!line.stockDeducted) continue
        const key = `stock.${line.size}`
        try {
            await productModel.updateOne(
                { _id: line.productId, [key]: mongoose.trusted({ $exists: true }) },
                { $inc: { [key]: line.quantity } },
                { session }
            )
        } catch (error) {
            if (session) throw error
            console.error(`Could not return stock for ${line.productId} size ${line.size}:`, error)
        }
    }
}
