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

export default adminAuth
