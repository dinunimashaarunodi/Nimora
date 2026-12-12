import express from "express"
import { placeOrder, userOrders, orderDetail, cancelOrder, allOrders, updateStatus } from "../controllers/orderController.js"
import authUser from "../middleware/auth.js"
import adminAuth from "../middleware/adminAuth.js"

const orderRouter = express.Router()

// Admin
orderRouter.get("/list", adminAuth, allOrders)
orderRouter.post("/status", adminAuth, updateStatus)

// User
orderRouter.post("/place", authUser, placeOrder)
orderRouter.post("/userorders", authUser, userOrders)
orderRouter.post("/detail", authUser, orderDetail)
orderRouter.post("/cancel", authUser, cancelOrder)

export default orderRouter
