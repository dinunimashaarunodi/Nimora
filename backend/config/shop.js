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

export const CATEGORIES = ["Men", "Women", "Kids"]
export const SUB_CATEGORIES = ["Topwear", "Bottomwear", "Winterwear"]
export const SIZES = ["S", "M", "L", "XL", "XXL"]

// Highest quantity allowed for one product + size in a cart or order
export const MAX_QUANTITY_PER_LINE = 20
// Highest number of distinct product + size lines in one order
export const MAX_ORDER_LINES = 50

export const MAX_PRODUCT_PRICE = 1_000_000

// Highest stock number the admin can enter for one size
export const MAX_STOCK = 100_000
