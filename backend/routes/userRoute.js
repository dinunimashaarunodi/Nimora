import express from "express"
import {
    loginUser, registerUser, adminLogin, getProfile,
    verifyEmail, resendVerification, forgotPassword, resetPassword, changePassword
} from "../controllers/userController.js"
import {
    updateProfile, listAddresses, saveAddress, removeAddress, getWishlist, toggleWishlist
} from "../controllers/accountController.js"
import authUser from "../middleware/auth.js"

const userRouter = express.Router()

userRouter.post("/register", registerUser)
userRouter.post("/login", loginUser)
userRouter.post("/admin", adminLogin)

userRouter.get("/me", authUser, getProfile)
userRouter.post("/verify-email", verifyEmail)
userRouter.post("/resend-verification", authUser, resendVerification)
userRouter.post("/forgot-password", forgotPassword)
userRouter.post("/reset-password", resetPassword)

// The logged-in customer's account
userRouter.post("/change-password", authUser, changePassword)
userRouter.post("/profile", authUser, updateProfile)
userRouter.get("/addresses", authUser, listAddresses)
userRouter.post("/addresses/save", authUser, saveAddress)
userRouter.post("/addresses/remove", authUser, removeAddress)
userRouter.get("/wishlist", authUser, getWishlist)
userRouter.post("/wishlist/toggle", authUser, toggleWishlist)

export default userRouter
