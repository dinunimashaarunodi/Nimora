// Stock per size, the same rules as backend/utils/stock.js.

// How many of this size can be bought. Infinity when the product doesn't
// track stock (no stock numbers saved).
export const stockFor = (product, size) => {
    const stock = product?.stock
    if (!stock || Object.keys(stock).length === 0) return Infinity
    const count = stock[size]
    return Number.isInteger(count) && count > 0 ? count : 0
}

export const isSoldOut = (product) =>
    !!product && product.sizes.every((size) => stockFor(product, size) === 0)

export const notEnoughStockMessage = (name, size, available) =>
    available <= 0 ? `${name} (size ${size}) is out of stock` : `Only ${available} left of ${name} (size ${size})`
