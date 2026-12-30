// Store-wide business rules. The backend is the source of truth for these:
// never trust prices, fees or statuses sent by a client.

// In Sri Lankan Rupees. Keep in sync with delivery_fee in
// frontend/src/context/ShopContext.jsx (shown in the cart before checkout).
export const DELIVERY_FEE = 350

export const ORDER_STATUSES = [
    "Order Placed",
    "Packing",
    "Shipped",
    "Out for delivery",
    "Delivered",
    "Cancelled"
]

// The catalog: categories and the sub-categories inside each. This is the
// ONLY place they are listed: the store's filters and the admin form read
// them from GET /api/config. Women's wear (decided 2026-12-29).
export const CATALOG = {
    Clothes: ["Tops", "Dresses", "Skirts & Pants", "Sarees"],
    Accessories: ["Bags", "Jewellery", "Scarves"]
}
export const CATEGORIES = Object.keys(CATALOG)
export const SUB_CATEGORIES = Object.values(CATALOG).flat()

// Sizes, in the order shown. "One size" (accessories, free-size items) is
// never combined with the others.
export const ONE_SIZE = "One size"
export const SIZES = ["S", "M", "L", "XL", ONE_SIZE]
// Categories whose new products start with "One size" picked in the admin
export const ONE_SIZE_CATEGORIES = ["Accessories"]

// Delivery is within Sri Lanka only. The address form asks for the district
// (couriers sort by it); stored in the address's "state" field.
export const COUNTRY = "Sri Lanka"
export const DISTRICTS = [
    "Ampara", "Anuradhapura", "Badulla", "Batticaloa", "Colombo", "Galle", "Gampaha",
    "Hambantota", "Jaffna", "Kalutara", "Kandy", "Kegalle", "Kilinochchi", "Kurunegala",
    "Mannar", "Matale", "Matara", "Monaragala", "Mullaitivu", "Nuwara Eliya",
    "Polonnaruwa", "Puttalam", "Ratnapura", "Trincomalee", "Vavuniya"
]

// Highest quantity allowed for one product + size in a cart or order
export const MAX_QUANTITY_PER_LINE = 20
// Highest number of distinct product + size lines in one order
export const MAX_ORDER_LINES = 50

export const MAX_PRODUCT_PRICE = 1_000_000

// Highest stock number the admin can enter for one size
export const MAX_STOCK = 100_000
