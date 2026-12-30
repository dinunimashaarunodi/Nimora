import express from "express"
import { addProduct, updateProduct, listProducts, singleProduct, removeProduct, setVisibility } from "../controllers/productController.js"
import upload from "../middleware/multer.js"
import adminAuth from "../middleware/adminAuth.js"

const productRouter = express.Router()

productRouter.post(
    "/add",
    adminAuth,
    upload.fields([
        { name: "image1", maxCount: 1 },
        { name: "image2", maxCount: 1 },
        { name: "image3", maxCount: 1 },
        { name: "image4", maxCount: 1 }
    ]),
    addProduct
)
productRouter.post(
    "/update",
    adminAuth,
    upload.fields([
        { name: "image1", maxCount: 1 },
        { name: "image2", maxCount: 1 },
        { name: "image3", maxCount: 1 },
        { name: "image4", maxCount: 1 }
    ]),
    updateProduct
)
productRouter.post("/remove", adminAuth, removeProduct)
productRouter.post("/visibility", adminAuth, setVisibility)
// Reads are GET (R29). The POST versions stay for store and admin pages
// still open from before the update; remove them in a later version.
productRouter.get("/single/:productId", singleProduct)
productRouter.post("/single", singleProduct)
productRouter.get("/list", listProducts)

export default productRouter
