// Run: npm test (from the backend folder)
// Review 2: R27 (cart changes are single atomic updates), R16 (checkout,
// cancelling and status changes are all-or-nothing transactions) and R29
// (reads are GET). Real in-memory MongoDB (a replica set, like Atlas).
import assert from "node:assert/strict"
import path from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL, fileURLToPath } from "node:url"

const require = createRequire(import.meta.url)
const { MongoMemoryReplSet } = require("mongodb-memory-server")

const root = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "")
const imp = (p) => import(pathToFileURL(path.join(root, p)).href)
delete process.env.BREVO_API_KEY
process.env.JWT_SECRET = "test-secret-for-cart-checkout"

const mongoose = (await imp("node_modules/mongoose/index.js")).default
const express = require(path.join(root, "node_modules/express"))
const jwt = require(path.join(root, "node_modules/jsonwebtoken"))
await imp("config/db.js")
const userModel = (await imp("models/userModel.js")).default
const productModel = (await imp("models/productModel.js")).default
const orderModel = (await imp("models/orderModel.js")).default
const couponModel = (await imp("models/couponModel.js")).default
const reviewModel = (await imp("models/reviewModel.js")).default
const order = await imp("controllers/orderController.js")
const cart = await imp("controllers/cartController.js")

const rs = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
await mongoose.connect(rs.getUri(), { dbName: "test" })
// Transactions can't create collections or indexes as they go: make them now
for (const model of [userModel, productModel, orderModel, couponModel, reviewModel]) {
  await model.createCollection().catch(() => {})
  await model.init()
}

const call = async (fn, req) => {
  const res = {
    code: 200, body: null, headers: {},
    status(c) { this.code = c; return this },
    set(h, v) { this.headers = { ...this.headers, ...(typeof h === "string" ? { [h]: v } : h) }; return this }, vary() { return this },
    json(b) { this.body = b; return this },
  }
  await fn({ body: {}, query: {}, headers: {}, params: {}, ...req }, res)
  return res
}
const ok = (res, msg) => assert.equal(res.code, 200, `${msg}: ${res.code} ${JSON.stringify(res.body)}`)
const fails = (res, code, re, msg) => {
  assert.equal(res.code, code, `${msg}: expected ${code}, got ${res.code} ${JSON.stringify(res.body)}`)
  if (re) assert.match(res.body.message, re, msg)
}

const address = { firstName: "A", lastName: "B", email: "a@b.com", street: "1 Main St", city: "Morawaka", state: "Matara", zipcode: "", country: "Sri Lanka", phone: "0764801658" }
const newUser = async (email) => String((await userModel.create({ name: "N", email, password: "h" }))._id)
const newProduct = async (name, sizes, stock) => String((await productModel.create({
  name, description: "d", price: 1000, image: ["i"], category: "Clothes", subCategory: "Tops", sizes, date: Date.now(), stock
}))._id)
const cartOf = async (id) => (await userModel.findById(id).lean()).cartData
const stockOf = async (id, size) => (await productModel.findById(id).lean()).stock[size]
const add = (userId, itemId, size) => call(cart.addToCart, { userId, body: { itemId, size } })

// ---------- R27: quick taps and two tabs never lose a cart change ----------
const u1 = await newUser("u1@x.com")
const TEE = await newProduct("Tee", ["S", "M", "L"], {})          // stock not tracked
const SCARF = await newProduct("Scarf", ["One size"], { "One size": 3 })

// 8 taps at the same moment: all 8 count (before, some overwrote each other)
let results = await Promise.all(Array.from({ length: 8 }, () => add(u1, TEE, "M")))
results.forEach((r, i) => ok(r, `tap ${i}`))
assert.equal((await cartOf(u1))[TEE].M, 8, "every tap counted")

// Different lines at the same moment don't overwrite each other either
results = await Promise.all([add(u1, TEE, "S"), add(u1, TEE, "L"), add(u1, SCARF, "One size"), add(u1, TEE, "M")])
results.forEach((r, i) => ok(r, `parallel line ${i}`))
assert.deepEqual((await cartOf(u1)), { [TEE]: { M: 9, S: 1, L: 1 }, [SCARF]: { "One size": 1 } })

// Stock 3: 6 taps at once → exactly 3 in the cart, the rest told why
results = await Promise.all(Array.from({ length: 5 }, () => add(u1, SCARF, "One size")))
assert.equal(results.filter((r) => r.code === 200).length, 2, "only up to the stock")
results.filter((r) => r.code !== 200).forEach((r) => fails(r, 409, /Only 3 left/, "over stock"))
assert.equal((await cartOf(u1))[SCARF]["One size"], 3)

// The per-item limit (20) holds under 15 parallel taps
results = await Promise.all(Array.from({ length: 15 }, () => add(u1, TEE, "M")))
assert.equal(results.filter((r) => r.code === 200).length, 11, "9 + 11 = 20")
results.filter((r) => r.code !== 200).forEach((r) => fails(r, 400, /at most 20/, "limit"))
assert.equal((await cartOf(u1))[TEE].M, 20)

// Out of stock: nothing is added, not even to an empty line
const SOLD = await newProduct("Sold out", ["M"], { M: 0 })
fails(await add(u1, SOLD, "M"), 409, /out of stock/, "out of stock")
assert.equal((await cartOf(u1))[SOLD], undefined)

// Setting and removing touch one line; the last size removed drops the product
ok(await call(cart.updateCart, { userId: u1, body: { itemId: TEE, size: "M", quantity: 4 } }), "set 4")
ok(await call(cart.updateCart, { userId: u1, body: { itemId: SCARF, size: "One size", quantity: 0 } }), "remove scarf")
assert.deepEqual(await cartOf(u1), { [TEE]: { M: 4, S: 1, L: 1 } }, "scarf entry gone")
fails(await call(cart.updateCart, { userId: u1, body: { itemId: TEE, size: "M", quantity: 21 } }), 400, /Quantity/, "over limit")
// A size that would change the database path is refused
fails(await call(cart.updateCart, { userId: u1, body: { itemId: TEE, size: "M.x", quantity: 0 } }), 400, /Size/, "dot in size")
fails(await call(cart.updateCart, { userId: u1, body: { itemId: TEE, size: "$inc", quantity: 0 } }), 400, /Size/, "$ in size")

// A login merge and a tap at the same moment: both survive
results = await Promise.all([
  call(cart.mergeCart, { userId: u1, body: { cartData: { [TEE]: { S: 2 } } } }),
  add(u1, TEE, "L"),
])
results.forEach((r, i) => ok(r, `merge + tap ${i}`))
const merged = (await cartOf(u1))[TEE]
assert.equal(merged.S, 3, "merge added 2")
assert.equal(merged.L, 2, "the tap wasn't lost")

// A deleted account gets 404, not a new cart
const gone = await newUser("gone@x.com")
await userModel.deleteOne({ _id: gone })
fails(await add(gone, TEE, "M"), 404, /User not found/, "deleted user add")
fails(await call(cart.updateCart, { userId: gone, body: { itemId: TEE, size: "M", quantity: 2 } }), 404, /User not found/, "deleted user update")

// ---------- R16: a once-per-customer code can't be used twice at once ----------
const u2 = await newUser("u2@x.com")
const DRESS = await newProduct("Dress", ["M"], { M: 10 })
await couponModel.create({ code: "ONCE", type: "fixed", value: 200, perCustomerLimit: 1 })
const buy = (userId, extra = {}) => call(order.placeOrder, {
  userId, body: { address, items: [{ productId: DRESS, size: "M", quantity: 1 }], ...extra }
})
results = await Promise.all([1, 2, 3].map((n) => buy(u2, { couponCode: "ONCE", requestId: `once-${n}-abcdef` })))
assert.equal(results.filter((r) => r.code === 200).length, 1, "only one order with the code")
results.filter((r) => r.code !== 200).forEach((r) => fails(r, 400, /already used/, "second use refused"))
assert.equal((await couponModel.findOne({ code: "ONCE" })).usedCount, 1)
assert.equal(await orderModel.countDocuments({ userId: u2, "discount.code": "ONCE" }), 1)
assert.equal(await stockOf(DRESS, "M"), 9, "stock taken once")

// Two different customers still check out at the same time
const u3 = await newUser("u3@x.com"), u4 = await newUser("u4@x.com")
results = await Promise.all([buy(u3, { couponCode: "ONCE" }), buy(u4, { couponCode: "ONCE" })])
results.forEach((r, i) => ok(r, `customer ${i} with code`))
assert.equal(await stockOf(DRESS, "M"), 7)
// Order numbers stay unique
const numbers = (await orderModel.find().lean()).map((o) => o.orderNumber)
assert.equal(new Set(numbers).size, numbers.length, "unique order numbers")

// ---------- R16: a failure halfway through checkout changes nothing ----------
// (A crash or restart halfway is the same for MongoDB: the transaction is
// never committed, so it's thrown away.)
const u5 = await newUser("u5@x.com")
await couponModel.create({ code: "MANY", type: "percent", value: 10, perCustomerLimit: 0 })
ok(await add(u5, DRESS, "M"), "u5 cart")
const realCreate = orderModel.create
orderModel.create = async () => { throw new Error("server stopped halfway") }
const r = await buy(u5, { couponCode: "MANY" })
orderModel.create = realCreate
assert.equal(r.code, 500, "failed checkout")
assert.equal(await stockOf(DRESS, "M"), 7, "stock not taken")
assert.equal((await couponModel.findOne({ code: "MANY" })).usedCount, 0, "code use not counted")
assert.equal(await orderModel.countDocuments({ userId: u5 }), 0, "no order")
assert.equal((await cartOf(u5))[DRESS].M, 1, "cart kept for another try")
// …and the same checkout then works
ok(await buy(u5, { couponCode: "MANY" }), "retry works")
assert.equal(await stockOf(DRESS, "M"), 6)
assert.equal((await couponModel.findOne({ code: "MANY" })).usedCount, 1)
assert.deepEqual(await cartOf(u5), {}, "cart emptied with the order")

// Out of stock in the middle of a multi-line order: nothing is taken
const TOP = await newProduct("Top", ["S"], { S: 1 })
ok(await call(order.placeOrder, { userId: u5, body: { address, couponCode: "MANY", items: [
  { productId: DRESS, size: "M", quantity: 2 }, { productId: TOP, size: "S", quantity: 1 }
] } }), "both lines in stock")
assert.equal(await stockOf(DRESS, "M"), 4)
assert.equal(await stockOf(TOP, "S"), 0)
const before = (await couponModel.findOne({ code: "MANY" })).usedCount
// The Top sells out after the prices were read but before its stock is
// taken: the Dress line's stock was already taken in the transaction
const realFind = productModel.find
productModel.find = async function (...args) {
  const docs = await realFind.apply(this, args)
  for (const doc of docs) if (String(doc._id) === TOP) doc.stock.set("S", 5)
  return docs
}
const midway = await call(order.placeOrder, { userId: u5, body: { address, couponCode: "MANY", items: [
  { productId: DRESS, size: "M", quantity: 1 }, { productId: TOP, size: "S", quantity: 1 }
] } })
productModel.find = realFind
fails(midway, 409, /Top \(size S\) is out of stock/, "second line sold out midway")
assert.equal(await stockOf(DRESS, "M"), 4, "first line's stock put back")
assert.equal((await couponModel.findOne({ code: "MANY" })).usedCount, before, "code use not counted")

// ---------- R16: cancelling is all-or-nothing too ----------
const placed = await orderModel.findOne({ userId: u5, "items.1": mongoose.trusted({ $exists: true }) }).lean()
const realCouponUpdate = couponModel.updateOne
couponModel.updateOne = function () { throw new Error("server stopped halfway") }
const c1 = await call(order.cancelOrder, { userId: u5, body: { orderId: String(placed._id) } })
couponModel.updateOne = realCouponUpdate
assert.equal(c1.code, 500, "failed cancel")
assert.equal((await orderModel.findById(placed._id)).status, "Order Placed", "not cancelled")
assert.equal(await stockOf(DRESS, "M"), 4, "stock not given back twice")
ok(await call(order.cancelOrder, { userId: u5, body: { orderId: String(placed._id) } }), "cancel works after")
assert.equal(await stockOf(DRESS, "M"), 6, "stock back once")
assert.equal(await stockOf(TOP, "S"), 1)
assert.equal((await couponModel.findOne({ code: "MANY" })).usedCount, before - 1, "code use back once")

// ---------- R16: status and "paid" change together ----------
const cod = await orderModel.findOne({ userId: u3 }).lean()
const realOrderUpdate = orderModel.updateOne
orderModel.updateOne = function () { throw new Error("server stopped halfway") }
const s1 = await call(order.updateStatus, { body: { orderId: String(cod._id), status: "Delivered" } })
orderModel.updateOne = realOrderUpdate
assert.equal(s1.code, 500)
let after = await orderModel.findById(cod._id).lean()
assert.equal(after.status, "Order Placed", "status not changed without payment")
assert.equal(after.payment, false)
ok(await call(order.updateStatus, { body: { orderId: String(cod._id), status: "Delivered" } }), "delivered")
after = await orderModel.findById(cod._id).lean()
assert.equal(after.status, "Delivered")
assert.equal(after.payment, true)
assert.equal(after.statusHistory.length, 2, "history written once")

// ---------- R29: reads are GET, and private ones are never stored ----------
const app = express()
app.use(express.json())
app.use("/api/cart", (await imp("routes/cartRoute.js")).default)
app.use("/api/order", (await imp("routes/orderRoute.js")).default)
app.use("/api/product", (await imp("routes/productRoute.js")).default)
app.use("/api/review", (await imp("routes/reviewRoute.js")).default)
const server = app.listen(0)
const base = `http://127.0.0.1:${server.address().port}`
const token = jwt.sign({ id: u5, v: 0 }, process.env.JWT_SECRET)
const get = (p, t = token) => fetch(base + p, { headers: t ? { token: t } : {} })
const post = (p, body) => fetch(base + p, { method: "POST", headers: { token, "Content-Type": "application/json" }, body: JSON.stringify(body) })

try {
  let res = await get("/api/order/userorders")
  assert.equal(res.status, 200)
  assert.equal(res.headers.get("cache-control"), "private, no-store")
  const mine = (await res.json()).orders
  assert.ok(mine.length >= 2, "my orders")

  res = await get(`/api/order/detail/${mine[0]._id}`)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get("cache-control"), "private, no-store")
  assert.equal((await res.json()).order._id, mine[0]._id)
  assert.equal((await get(`/api/order/detail/${cod._id}`)).status, 404, "someone else's order")
  assert.equal((await get("/api/order/detail/not-an-id")).status, 400)
  assert.equal((await get("/api/order/userorders", null)).status, 401, "needs login")

  ok(await add(u5, TEE, "S"), "cart for GET")
  res = await get("/api/cart/get")
  assert.equal(res.status, 200)
  assert.equal(res.headers.get("cache-control"), "private, no-store")
  assert.deepEqual((await res.json()).cartData, { [TEE]: { S: 1 } })

  res = await get(`/api/product/single/${DRESS}`, null)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get("cache-control"), "no-cache")
  assert.equal((await res.json()).product.name, "Dress")
  assert.equal((await get("/api/product/single/abc", null)).status, 400)

  res = await get(`/api/review/mine?productId=${DRESS}`)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get("cache-control"), "private, no-store")
  assert.equal((await res.json()).canReview, false, "not delivered yet")

  // Older store pages still use POST: keep working during the update
  assert.equal((await post("/api/cart/get", {})).status, 200)
  assert.equal((await post("/api/order/userorders", {})).status, 200)
  assert.equal((await post("/api/order/detail", { orderId: mine[0]._id })).status, 200)
  assert.equal((await post("/api/product/single", { productId: DRESS })).status, 200)
  assert.equal((await post("/api/review/mine", { productId: DRESS })).status, 200)
} finally {
  server.close()
}

await mongoose.disconnect()
await rs.stop()
console.log("ALL CART/CHECKOUT TRANSACTION AND GET TESTS PASSED")
