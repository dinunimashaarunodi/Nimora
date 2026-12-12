import express from "express"
import adminAuth from "../middleware/adminAuth.js"
import { listCoupons, saveCoupon, toggleCoupon, removeCoupon } from "../controllers/couponController.js"

// Discount codes (admin). Customers use codes through /api/order/check-coupon
// and /api/order/place.
const couponRouter = express.Router()
couponRouter.get("/list", adminAuth, listCoupons)
couponRouter.post("/save", adminAuth, saveCoupon)
couponRouter.post("/toggle", adminAuth, toggleCoupon)
couponRouter.post("/remove", adminAuth, removeCoupon)

export default couponRouter
