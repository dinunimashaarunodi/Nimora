import crypto from "crypto"
import multer from "multer"
import { ValidationError } from "../utils/validate.js"

const ALLOWED_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp"
}

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const storage = multer.diskStorage({
    // Random name: never build a path from the uploader's file name.
    // fileFilter has already rejected any type not in ALLOWED_TYPES.
    filename: (req, file, callback) => {
        callback(null, `${Date.now()}-${crypto.randomUUID()}${ALLOWED_TYPES[file.mimetype]}`)
    }
})

const upload = multer({
    storage,
    limits: { fileSize: MAX_IMAGE_BYTES, files: 4 },
    fileFilter: (req, file, callback) => {
        if (ALLOWED_TYPES[file.mimetype]) return callback(null, true)
        callback(new ValidationError("Only JPEG, PNG or WebP images are allowed"))
    }
})

export default upload
