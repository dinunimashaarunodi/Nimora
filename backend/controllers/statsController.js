// Sales dashboard numbers for the admin (GET /api/order/stats).
//
// "Sales" counts every order that isn't cancelled (cash on delivery: the
// money is expected). "Cash collected" counts Delivered orders only.
// Days are Sri Lanka days (UTC+5:30, no daylight saving).

import mongoose from "mongoose"
import orderModel from "../models/orderModel.js"
import productModel from "../models/productModel.js"
import userModel from "../models/userModel.js"
import messageModel from "../models/messageModel.js"
import emailModel from "../models/emailModel.js"
import { handleError, roundMoney } from "../utils/validate.js"
import { isStockTracked, stockFor } from "../utils/stock.js"

const DAY_MS = 24 * 60 * 60 * 1000
const SL_OFFSET_MS = 5.5 * 60 * 60 * 1000
const CHART_DAYS = 30
const LOW_STOCK = 5
const TOP_PRODUCTS = 5

// Start of the Sri Lanka day containing `ms`, as a UTC timestamp
const startOfSlDay = (ms) => Math.floor((ms + SL_OFFSET_MS) / DAY_MS) * DAY_MS - SL_OFFSET_MS
// "2026-12-12" for the Sri Lanka day containing `ms`
const slDayKey = (ms) => new Date(ms + SL_OFFSET_MS).toISOString().slice(0, 10)

const emptyPeriod = () => ({ orders: 0, sales: 0, itemsSold: 0 })

const getStats = async (req, res) => {
    try {
        const now = Date.now()
        const today = startOfSlDay(now)
        const since = {
            today,
            week: today - 6 * DAY_MS,
            month: today - (CHART_DAYS - 1) * DAY_MS
        }

        const [recentOrders, allTimeRows, statusRows, products, customers, newCustomers, unreadMessages, failedEmails, waitingEmails] = await Promise.all([
            orderModel.find({ date: mongoose.trusted({ $gte: since.month }) })
                .select("date amount deliveryFee status items.productId items.name items.price items.quantity")
                .lean(),
            orderModel.aggregate([
                { $match: { status: { $ne: "Cancelled" } } },
                {
                    $group: {
                        _id: null,
                        orders: { $sum: 1 },
                        sales: { $sum: "$amount" },
                        cashCollected: { $sum: { $cond: [{ $eq: ["$status", "Delivered"] }, "$amount", 0] } }
                    }
                }
            ]),
            orderModel.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
            productModel.find({}).select("name sizes stock image").lean(),
            userModel.countDocuments(),
            userModel.countDocuments({ createdAt: mongoose.trusted({ $gte: new Date(since.month) }) }),
            messageModel.countDocuments({ read: false }),
            // Emails given up in the last 7 days, and ones waiting for a retry
            emailModel.countDocuments({ status: "failed", failedAt: mongoose.trusted({ $gte: new Date(now - 7 * DAY_MS) }) }),
            emailModel.countDocuments({ status: "pending" })
        ])

        // ---- last 30 days, per day and per period ----
        const days = new Map()
        for (let t = since.month; t <= today; t += DAY_MS) {
            days.set(slDayKey(t), { date: slDayKey(t), orders: 0, sales: 0 })
        }
        const periods = { today: emptyPeriod(), week: emptyPeriod(), month: emptyPeriod() }
        const productTotals = new Map()
        let cancelledThisMonth = 0

        for (const order of recentOrders) {
            if (order.status === "Cancelled") {
                cancelledThisMonth++
                continue
            }
            const day = days.get(slDayKey(order.date))
            if (day) {
                day.orders++
                day.sales += order.amount
            }
            const itemsSold = order.items.reduce((sum, item) => sum + item.quantity, 0)
            for (const [name, start] of Object.entries(since)) {
                if (order.date >= start) {
                    periods[name].orders++
                    periods[name].sales += order.amount
                    periods[name].itemsSold += itemsSold
                }
            }
            for (const item of order.items) {
                const key = String(item.productId)
                const entry = productTotals.get(key) || { productId: key, name: item.name, quantity: 0, sales: 0 }
                entry.quantity += item.quantity
                entry.sales += item.price * item.quantity
                productTotals.set(key, entry)
            }
        }

        for (const period of Object.values(periods)) {
            period.sales = roundMoney(period.sales)
            period.averageOrder = period.orders ? roundMoney(period.sales / period.orders) : 0
        }
        const daily = [...days.values()].map((d) => ({ ...d, sales: roundMoney(d.sales) }))

        const topProducts = [...productTotals.values()]
            .sort((a, b) => b.quantity - a.quantity || b.sales - a.sales)
            .slice(0, TOP_PRODUCTS)
            .map((p) => ({ ...p, sales: roundMoney(p.sales) }))

        // ---- stock warnings ----
        const lowStock = []
        let untrackedProducts = 0
        for (const product of products) {
            if (!isStockTracked(product)) {
                untrackedProducts++
                continue
            }
            const sizes = product.sizes
                .map((size) => ({ size, count: stockFor(product, size) }))
                .filter((s) => s.count <= LOW_STOCK)
            if (sizes.length) {
                lowStock.push({ productId: String(product._id), name: product.name, image: product.image?.[0], sizes })
            }
        }
        lowStock.sort((a, b) => Math.min(...a.sizes.map((s) => s.count)) - Math.min(...b.sizes.map((s) => s.count)))

        const allTime = allTimeRows[0] || { orders: 0, sales: 0, cashCollected: 0 }
        const statusCounts = Object.fromEntries(statusRows.map((row) => [row._id, row.count]))

        res.json({
            success: true,
            generatedAt: now,
            periods,
            daily,
            allTime: {
                orders: allTime.orders,
                sales: roundMoney(allTime.sales),
                cashCollected: roundMoney(allTime.cashCollected)
            },
            statusCounts,
            cancelledThisMonth,
            topProducts,
            lowStock,
            lowStockLimit: LOW_STOCK,
            untrackedProducts,
            productCount: products.length,
            customers,
            newCustomers,
            unreadMessages,
            failedEmails,
            waitingEmails
        })
    } catch (error) {
        handleError(res, error)
    }
}

export { getStats }
