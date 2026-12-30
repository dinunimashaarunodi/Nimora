import express from "express"
import { addToCart, updateCart, getUserCart, mergeCart } from "../controllers/cartController.js"
import authUser from "../middleware/auth.js"

const cartRouter = express.Router()

cartRouter.post("/add", authUser, addToCart)
cartRouter.post("/update", authUser, updateCart)
// Reads are GET (R29). The POST versions stay for store and admin pages
// still open from before the update; remove them in a later version.
cartRouter.get("/get", authUser, getUserCart)
cartRouter.post("/get", authUser, getUserCart)
cartRouter.post("/merge", authUser, mergeCart)

export default cartRouter
