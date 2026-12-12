import jwt from "jsonwebtoken"

const notAuthorized = (res) =>
    res.status(401).json({ success: false, message: "Not Authorized. Please login again." })

// Puts the logged-in user's ID on req.userId. Controllers must read the user
// from there, never from the request body.
const authUser = async (req, res, next) => {
    const { token } = req.headers
    if (!token) return notAuthorized(res)

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] })
        if (!decoded.id) return notAuthorized(res)
        req.userId = decoded.id
        next()
    } catch {
        notAuthorized(res)
    }
}

export default authUser
