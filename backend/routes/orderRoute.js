import express from "express"
import { checkCouponForCart, placeOrder, userOrders, orderDetail, cancelOrder, allOrders, updateStatus, updateTracking } from "../controllers/orderController.js"
import authUser from "../middleware/auth.js"
import adminAuth from "../middleware/adminAuth.js"
import { getStats } from "../controllers/statsController.js"

const orderRouter = express.Router()

// Admin
orderRouter.get("/list", adminAuth, allOrders)
orderRouter.post("/status", adminAuth, updateStatus)
orderRouter.post("/tracking", adminAuth, updateTracking)
orderRouter.get("/stats", adminAuth, getStats)

// User
orderRouter.post("/place", authUser, placeOrder)
orderRouter.post("/check-coupon", authUser, checkCouponForCart)
orderRouter.post("/userorders", authUser, userOrders)
orderRouter.post("/detail", authUser, orderDetail)
orderRouter.post("/cancel", authUser, cancelOrder)

export default orderRouter
