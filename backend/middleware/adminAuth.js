import jwt from "jsonwebtoken"

const notAuthorized = (res) =>
    res.status(401).json({ success: false, message: "Not Authorized. Please login again." })

const adminAuth = async (req, res, next) => {
    const { token } = req.headers
    if (!token) return notAuthorized(res)

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] })
        if (decoded.role !== "admin") return notAuthorized(res)
        next()
    } catch {
        notAuthorized(res)
    }
}

// For public routes that show more to the admin (e.g. hidden products):
// true when the request carries a valid admin token. Never refuses.
export const isAdminRequest = (req) => {
    const { token } = req.headers || {}
    if (!token || typeof token !== "string") return false
    try {
        return jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] }).role === "admin"
    } catch {
        return false
    }
}

export default adminAuth
