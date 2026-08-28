import express from "express"
import { placeOrder, userOrders, allOrders, updateStatus } from "../controllers/orderController.js"
import authUser from "../middleware/auth.js"
import adminAuth from "../middleware/adminAuth.js"

const orderRouter = express.Router()

// Admin
orderRouter.get("/list", adminAuth, allOrders)
orderRouter.post("/status", adminAuth, updateStatus)

// User
orderRouter.post("/place", authUser, placeOrder)
orderRouter.post("/userorders", authUser, userOrders)

export default orderRouter
