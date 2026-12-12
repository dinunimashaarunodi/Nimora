// Delivery address checks, shared by checkout and saved addresses.
import { ValidationError, requireString, requireEmail, requireObject } from "./validate.js"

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
        state: requireString(address.state, "State", { max: 100 }),
        zipcode: requireString(address.zipcode, "Zipcode", { max: 20 }),
        country: requireString(address.country, "Country", { max: 100 }),
        phone
    }
}

// True when two addresses are the same (ignoring case and extra spaces)
export const sameAddress = (a, b) => ADDRESS_FIELDS.every((f) =>
    String(a?.[f] ?? "").trim().toLowerCase() === String(b?.[f] ?? "").trim().toLowerCase())

export const ADDRESS_FIELDS = ["firstName", "lastName", "email", "street", "city", "state", "zipcode", "country", "phone"]
