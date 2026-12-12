// Small input-validation helpers. Each one either returns a clean value or
// throws a ValidationError, which controllers turn into a 400 response.

import validator from "validator"

export class ValidationError extends Error {
    constructor(message, status = 400) {
        super(message)
        this.name = "ValidationError"
        this.status = status
    }
}

const OBJECT_ID = /^[a-f\d]{24}$/i

// Sends the right response for an error thrown inside a controller.
export const handleError = (res, error) => {
    if (error instanceof ValidationError) {
        return res.status(error.status).json({ success: false, message: error.message })
    }
    console.error(error)
    res.status(500).json({ success: false, message: "Something went wrong" })
}

export const requireString = (value, field, { min = 1, max = 200 } = {}) => {
    if (typeof value !== "string" || value.trim().length < min) {
        throw new ValidationError(`${field} is required`)
    }
    const trimmed = value.trim()
    if (trimmed.length > max) {
        throw new ValidationError(`${field} must be at most ${max} characters`)
    }
    return trimmed
}

// Passwords are never trimmed: spaces are valid password characters.
export const requirePassword = (value, { min = 1, max = 128 } = {}) => {
    if (typeof value !== "string" || value.length === 0) {
        throw new ValidationError("Password is required")
    }
    if (value.length < min) {
        throw new ValidationError(`Password must be at least ${min} characters`)
    }
    if (value.length > max) {
        throw new ValidationError(`Password must be at most ${max} characters`)
    }
    return value
}

export const requireEmail = (value, field = "Email") => {
    const email = requireString(value, field, { max: 254 }).toLowerCase()
    if (!validator.isEmail(email)) {
        throw new ValidationError("Please enter a valid email")
    }
    return email
}

export const requireObjectId = (value, field) => {
    if (typeof value !== "string" || !OBJECT_ID.test(value)) {
        throw new ValidationError(`${field} is invalid`)
    }
    return value
}

export const requireInt = (value, field, { min, max }) => {
    if (!Number.isInteger(value) || value < min || value > max) {
        throw new ValidationError(`${field} must be a whole number from ${min} to ${max}`)
    }
    return value
}

export const requireOneOf = (value, field, options) => {
    if (typeof value !== "string" || !options.includes(value)) {
        throw new ValidationError(`${field} must be one of: ${options.join(", ")}`)
    }
    return value
}

export const requireObject = (value, field) => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
        throw new ValidationError(`${field} is required`)
    }
    return value
}

export const roundMoney = (value) => Math.round(value * 100) / 100
