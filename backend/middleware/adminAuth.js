import jwt from "jsonwebtoken"

const adminAuth = async (req, res, next) => {
    const { token } = req.headers

    if (!token) {
        return res.status(401).json({ success: false, message: "Not Authorized. Please login again." })
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET)
        if (decoded.role !== "admin") {
            return res.status(401).json({ success: false, message: "Not Authorized. Please login again." })
        }
        next()
    } catch (error) {
        console.log(error)
        res.status(401).json({ success: false, message: "Not Authorized. Please login again." })
    }
}

export default adminAuth
