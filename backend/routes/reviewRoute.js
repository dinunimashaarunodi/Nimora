import express from "express"
import authUser from "../middleware/auth.js"
import adminAuth from "../middleware/adminAuth.js"
import {
    listReviews, myReview, saveReview, deleteMyReview, allReviews, hideReview, removeReview
} from "../controllers/reviewController.js"

const reviewRouter = express.Router()

// Store
reviewRouter.get("/list", listReviews)
reviewRouter.post("/mine", authUser, myReview)
reviewRouter.post("/save", authUser, saveReview)
reviewRouter.post("/delete", authUser, deleteMyReview)

// Admin
reviewRouter.get("/all", adminAuth, allReviews)
reviewRouter.post("/hide", adminAuth, hideReview)
reviewRouter.post("/remove", adminAuth, removeReview)

export default reviewRouter
