import jwt from "jsonwebtoken"
import userModel from "../models/userModel.js"

const notAuthorized = (res) =>
    res.status(401).json({ success: false, message: "Not Authorized. Please login again." })

// Puts the logged-in user's ID on req.userId. Controllers must read the user
// from there, never from the request body.
//
// Also refuses tokens for deleted accounts, and tokens from before the
// password was last changed or reset (their version is older).
const authUser = async (req, res, next) => {
    const { token } = req.headers
    if (!token || typeof token !== "string") return notAuthorized(res)

    let decoded
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] })
    } catch {
        return notAuthorized(res)
    }
    if (!decoded.id || !/^[a-f0-9]{24}$/i.test(String(decoded.id))) return notAuthorized(res)

    try {
        const user = await userModel.findById(decoded.id).select("tokenVersion").lean()
        if (!user) return notAuthorized(res)
        // Tokens made before versions existed have no v: they count as 0
        if ((decoded.v || 0) !== (user.tokenVersion || 0)) return notAuthorized(res)
    } catch (error) {
        return next(error)
    }

    req.userId = decoded.id
    next()
}

export default authUser
