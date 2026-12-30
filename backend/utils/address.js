// Delivery address checks, shared by checkout and saved addresses.
import { ValidationError, requireString, requireEmail, requireObject } from "./validate.js"
import { COUNTRY, DISTRICTS } from "../config/shop.js"

// Field names stay as before (state = district, zipcode = postal code), so
// old orders and saved addresses keep working.

const requireDistrict = (value) => {
    const district = typeof value === "string"
        ? DISTRICTS.find((d) => d.toLowerCase() === value.trim().toLowerCase())
        : undefined
    if (!district) throw new ValidationError("Please choose your district")
    return district
}

// Sri Lankan postal codes have 5 digits. Optional: many people don't know theirs.
const optionalPostalCode = (value) => {
    if (value === undefined || value === null || value === "") return ""
    const code = typeof value === "string" ? value.trim() : ""
    if (code === "") return ""
    if (!/^\d{5}$/.test(code)) throw new ValidationError("Postal code must be 5 digits (or leave it empty)")
    return code
}

export const parseAddress = (raw) => {
    const address = requireObject(raw, "Delivery address")
    const phone = requireString(address.phone, "Phone", { max: 20 })
    if (!/^\+?[\d\s()-]{7,20}$/.test(phone)) {
        throw new ValidationError("Please enter a valid phone number")
    }
    return {
        firstName: requireString(address.firstName, "First name", { max: 60 }),
        lastName: requireString(address.lastName, "Last name", { max: 60 }),
        email: requireEmail(address.email),
        street: requireString(address.street, "Street", { max: 200 }),
        city: requireString(address.city, "City", { max: 100 }),
        state: requireDistrict(address.state),
        zipcode: optionalPostalCode(address.zipcode),
        country: COUNTRY,
        phone
    }
}

// True when two addresses are the same (ignoring case and extra spaces)
export const sameAddress = (a, b) => ADDRESS_FIELDS.every((f) =>
    String(a?.[f] ?? "").trim().toLowerCase() === String(b?.[f] ?? "").trim().toLowerCase())

export const ADDRESS_FIELDS = ["firstName", "lastName", "email", "street", "city", "state", "zipcode", "country", "phone"]
