// Run: npm test (from the backend folder)
// Calls the real controllers with mocked mongoose model methods.
import assert from "node:assert/strict"
import { pathToFileURL, fileURLToPath } from "node:url"

// The backend folder (this file is in backend/tests)
const root = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "")
const imp = (p) => import(pathToFileURL(`${root}/${p}`).href)

const mongoose = (await imp("node_modules/mongoose/index.js")).default
await imp("config/db.js") // sets sanitizeFilter
const productModel = (await imp("models/productModel.js")).default
const orderModel = (await imp("models/orderModel.js")).default
const userModel = (await imp("models/userModel.js")).default
const counterModel = (await imp("models/counterModel.js")).default
const order = await imp("controllers/orderController.js")
const cart = await imp("controllers/cartController.js")
const user = await imp("controllers/userController.js")
const product = await imp("controllers/productController.js")

const P1 = "aaaaaaaaaaaaaaaaaaaaaaaa", P2 = "bbbbbbbbbbbbbbbbbbbbbbbb", U = "cccccccccccccccccccccccc"
const products = {
  [P1]: { _id: P1, name: "Tee", price: 100, sizes: ["S", "M"], image: ["i1", "i2"] },
  [P2]: { _id: P2, name: "Pants", price: 19.99, sizes: ["L"], image: ["j1"] },
}

let lastFilter, created, cartSaved
productModel.find = async (filter) => { lastFilter = filter; return Object.values(products).filter((p) => filter._id.$in.includes(p._id)) }
productModel.findById = async (id) => products[id] || null
orderModel.create = async (doc) => { created = doc; await new orderModel(doc).validate(); return doc }
userModel.findByIdAndUpdate = async (id, upd) => { cartSaved = upd.cartData; return {} }
userModel.findById = async () => ({ cartData: { [P1]: { S: 19 } } })
let orderSeq = 0
counterModel.findOneAndUpdate = async () => ({ _id: "order", seq: ++orderSeq })

const call = async (fn, body, extra = {}) => {
  const res = { code: 200, body: null, status(c) { this.code = c; return this }, set(h, v) { this.headers = { ...this.headers, ...(typeof h === "string" ? { [h]: v } : h) }; return this },  vary() { return this }, json(b) { this.body = b; return this } }
  await fn({ body, userId: U, ...extra }, res)
  return res
}
const address = { firstName: "A", lastName: "B", email: "X@Y.com", street: "1 St", city: "C", state: "Colombo", zipcode: "", country: "LK", phone: "+94 77 123 4567" }

// S1: amount from client ignored, total computed from DB
let r = await call(order.placeOrder, { amount: 1, items: [{ productId: P1, size: "M", quantity: 2 }, { productId: P2, size: "L", quantity: 3 }], address })
assert.equal(r.code, 200, JSON.stringify(r.body))
assert.equal(created.amount, 100 * 2 + 19.99 * 3 + 350)
assert.equal(r.body.amount, 609.97)
assert.deepEqual(created.items[0], { productId: P1, name: "Tee", price: 100, image: ["i1"], size: "M", quantity: 2, stockDeducted: false })
assert.equal(created.address.email, "x@y.com")
assert.equal(created.userId, U)
assert.equal(created.orderNumber, "NIM-1001", "readable order number")
assert.equal(created.address.country, "Sri Lanka", "country always Sri Lanka")
assert.equal(created.statusHistory[0].status, "Order Placed")
// $in survived sanitizeFilter because of mongoose.trusted
assert.deepEqual(mongoose.sanitizeFilter(lastFilter)._id.$in, [P1, P2])

// Client-supplied price on an item is ignored
r = await call(order.placeOrder, { items: [{ productId: P1, size: "S", quantity: 1, price: 0.01 }], address })
assert.equal(created.items[0].price, 100)

const bad = async (fn, body, code, msgPart) => {
  const res = await call(fn, body)
  assert.equal(res.code, code, `${JSON.stringify(body)} -> ${res.code} ${JSON.stringify(res.body)}`)
  if (msgPart) assert.match(res.body.message, msgPart)
}
await bad(order.placeOrder, { items: [], address }, 400, /empty/)
await bad(order.placeOrder, { items: [{ productId: P1, size: "XL", quantity: 1 }], address }, 400, /not available/)
await bad(order.placeOrder, { items: [{ productId: "dddddddddddddddddddddddd", size: "S", quantity: 1 }], address }, 400, /no longer available/)
await bad(order.placeOrder, { items: [{ productId: P1, size: "S", quantity: -1 }], address }, 400, /Quantity/)
await bad(order.placeOrder, { items: [{ productId: P1, size: "S", quantity: 1.5 }], address }, 400, /Quantity/)
await bad(order.placeOrder, { items: [{ productId: P1, size: "S", quantity: "2" }], address }, 400, /Quantity/)
await bad(order.placeOrder, { items: [{ productId: { $ne: null }, size: "S", quantity: 1 }], address }, 400, /Product/)
await bad(order.placeOrder, { items: [{ productId: P1, size: "S", quantity: 1 }], address: { ...address, phone: "abc" } }, 400, /phone/)
await bad(order.placeOrder, { items: [{ productId: P1, size: "S", quantity: 1 }], address: { ...address, city: "x".repeat(500) } }, 400, /City/)
await bad(order.placeOrder, { items: [{ productId: P1, size: "S", quantity: 1 }] }, 400, /address/)
await bad(order.placeOrder, undefined, 400)

// S14: status enum
orderModel.findOneAndUpdate = async () => ({ items: [] })
await bad(order.updateStatus, { orderId: P1, status: "Hacked" }, 400, /Status/)
assert.equal((await call(order.updateStatus, { orderId: P1, status: "Cancelled" })).code, 200)
orderModel.findOneAndUpdate = async () => null
orderModel.findById = async () => null
await bad(order.updateStatus, { orderId: P1, status: "Shipped" }, 404)

// Cart
await bad(cart.addToCart, { itemId: P1, size: "XL" }, 400, /not available/)
await bad(cart.addToCart, { itemId: "dddddddddddddddddddddddd", size: "S" }, 404)
await bad(cart.addToCart, { itemId: P1, size: "__proto__" }, 400)
await bad(cart.addToCart, { itemId: { $gt: "" }, size: "S" }, 400)
userModel.findById = async () => ({ cartData: { [P1]: { S: 20 } } })
await bad(cart.addToCart, { itemId: P1, size: "S" }, 400, /at most 20/)
userModel.findById = async () => ({ cartData: { [P1]: { S: 2 } } })
assert.equal((await call(cart.addToCart, { itemId: P1, size: "S" })).code, 200)
assert.deepEqual(cartSaved, { [P1]: { S: 3 } })
assert.equal((await call(cart.addToCart, { itemId: P1, size: "M" })).code, 200)
assert.deepEqual(cartSaved, { [P1]: { S: 2, M: 1 } })
// remove line of a deleted product works
userModel.findById = async () => ({ cartData: { dddddddddddddddddddddddd: { S: 1 }, [P1]: { S: 1 } } })
assert.equal((await call(cart.updateCart, { itemId: "dddddddddddddddddddddddd", size: "S", quantity: 0 })).code, 200)
assert.deepEqual(cartSaved, { [P1]: { S: 1 } })
await bad(cart.updateCart, { itemId: P1, size: "S", quantity: 99 }, 400)
await bad(cart.updateCart, { itemId: P1, size: "S", quantity: -3 }, 400)

// User auth
let foundFilter
userModel.findOne = (filter) => ({ collation: async () => { foundFilter = filter; return null } })
await bad(user.loginUser, { email: { $ne: null }, password: "x" }, 400, /Email/)
await bad(user.loginUser, { email: "a@b.com", password: { $ne: null } }, 400, /Password/)
await bad(user.loginUser, { email: "Nobody@B.com", password: "whatever" }, 401, /Invalid credentials/)
assert.equal(foundFilter.email, "nobody@b.com")
await bad(user.registerUser, { name: "N", email: "a@b.com" }, 400, /Password/)
await bad(user.registerUser, { name: "N", email: "a@b.com", password: "short" }, 400, /at least 8/)
await bad(user.registerUser, { email: "a@b.com", password: "longenough" }, 400, /Name/)
process.env.ADMIN_EMAIL = "admin@example.com"; process.env.ADMIN_PASSWORD = "pw-123"; process.env.JWT_SECRET = "s"
await bad(user.adminLogin, { email: "admin@example.com", password: "wrong" }, 401)
await bad(user.adminLogin, { email: { $ne: 1 }, password: "pw-123" }, 401)
await bad(user.adminLogin, undefined, 401)
assert.equal((await call(user.adminLogin, { email: "Admin@Example.com", password: "pw-123" })).code, 200)

// Product add validation (no files -> validation runs first)
const goodProduct = { name: "X", description: "D", price: "25", category: "Clothes", subCategory: "Tops", sizes: '["M","S","M"]', bestseller: "false" }
await bad(product.addProduct, goodProduct, 400, /image/)
await bad(product.addProduct, { ...goodProduct, price: "-5" }, 400, /Price/)
await bad(product.addProduct, { ...goodProduct, price: "abc" }, 400, /Price/)
await bad(product.addProduct, { ...goodProduct, sizes: "not json" }, 400, /Sizes/)
await bad(product.addProduct, { ...goodProduct, sizes: '["M","HUGE"]' }, 400, /Size/)
await bad(product.addProduct, { ...goodProduct, category: "Pets" }, 400, /Category/)
await bad(product.addProduct, { ...goodProduct, category: "Men" }, 400, /Category/)
await bad(product.addProduct, { ...goodProduct, sizes: '["XXL"]' }, 400, /Size/)
// A sub-category must belong to its category
await bad(product.addProduct, { ...goodProduct, category: "Accessories", subCategory: "Dresses" }, 400, /Sub category/)
await bad(product.addProduct, { ...goodProduct, category: "Accessories", subCategory: "Bags", sizes: '["One size"]' }, 400, /image/)
// "One size" alone only
await bad(product.addProduct, { ...goodProduct, sizes: '["One size","M"]' }, 400, /One size/)
await bad(product.singleProduct, { productId: { $ne: null } }, 400)

console.log("ALL BACKEND TESTS PASSED")
