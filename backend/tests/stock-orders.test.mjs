// Run: npm test (from the backend folder)
// Integration tests for Phase 2 against a real (in-memory) MongoDB.

import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL, fileURLToPath } from "node:url"

const require = createRequire(import.meta.url)
const { MongoMemoryReplSet } = require("mongodb-memory-server")

// The backend folder (this file is in backend/tests)
const root = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "")
const imp = (p) => import(pathToFileURL(path.join(root, p)).href)

process.env.CLOUDINARY_NAME = "test"
const mongoose = (await imp("node_modules/mongoose/index.js")).default
await imp("config/db.js") // sanitizeFilter on
const { v2: cloudinary } = await imp("node_modules/cloudinary/cloudinary.js")
const productModel = (await imp("models/productModel.js")).default
const orderModel = (await imp("models/orderModel.js")).default
const userModel = (await imp("models/userModel.js")).default
const product = await imp("controllers/productController.js")
const cart = await imp("controllers/cartController.js")
const order = await imp("controllers/orderController.js")

const rs = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
await mongoose.connect(rs.getUri(), { dbName: "test" })

let uploads = 0
const deleted = []
let lastUploadOptions
cloudinary.uploader.upload = async (filePath, options) => { lastUploadOptions = options; return { secure_url: `https://res.cloudinary.com/test/image/upload/v1/img${++uploads}.png` } }
cloudinary.api.delete_resources = async (ids) => { deleted.push(...ids) }

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nimora-test-"))
const fakeFile = (name) => { const p = path.join(tmpDir, `${name}-${Math.random()}.png`); fs.writeFileSync(p, "x"); return { path: p } }

const call = async (fn, req) => {
  const res = { code: 200, body: null, status(c) { this.code = c; return this }, set(h, v) { this.headers = { ...this.headers, ...(typeof h === "string" ? { [h]: v } : h) }; return this },  vary() { return this }, json(b) { this.body = b; return this } }
  await fn({ body: {}, ...req }, res)
  return res
}
const ok = (res, msg) => assert.equal(res.code, 200, `${msg}: ${res.code} ${JSON.stringify(res.body)}`)
const fails = (res, code, re, msg) => {
  assert.equal(res.code, code, `${msg}: expected ${code}, got ${res.code} ${JSON.stringify(res.body)}`)
  if (re) assert.match(res.body.message, re, msg)
}
const address = { firstName: "A", lastName: "B", email: "a@b.com", street: "1 Main St", city: "Matara", state: "Matara", zipcode: "81000", country: "Sri Lanka", phone: "0764801658" }
const stockOf = async (id, size) => (await productModel.findById(id)).stock?.get(size)

// ---------- Add product with stock ----------
const base = { name: "Linen Shirt", description: "Soft", price: "2500", category: "Clothes", subCategory: "Tops", sizes: '["S","M"]', bestseller: "false" }
fails(await call(product.addProduct, { body: { ...base, stock: '{"S":3}' }, files: { image1: [fakeFile("a")] } }), 400, /stock for size M/, "missing size stock")
fails(await call(product.addProduct, { body: { ...base, stock: '{"S":3,"M":-1}' }, files: { image1: [fakeFile("a")] } }), 400, /stock for size M/, "negative stock")
fails(await call(product.addProduct, { body: { ...base, stock: '{"S":3,"M":1.5}' }, files: { image1: [fakeFile("a")] } }), 400, /stock for size M/, "decimal stock")
fails(await call(product.addProduct, { body: { ...base, stock: "nope" }, files: { image1: [fakeFile("a")] } }), 400, /Stock is invalid/, "bad json")
const f1 = fakeFile("a")
ok(await call(product.addProduct, { body: { ...base, stock: '{"S":3,"M":2,"XL":9}' }, files: { image1: [f1], image2: [fakeFile("b")] } }), "add product")
for (let i = 0; i < 50 && fs.existsSync(f1.path); i++) await new Promise((r) => setTimeout(r, 20))
assert.ok(!fs.existsSync(f1.path), "temp file removed")
const shirt = await productModel.findOne({ name: "Linen Shirt" })
assert.deepEqual(Object.fromEntries(shirt.stock), { S: 3, M: 2 }, "only chosen sizes stored")
assert.deepEqual(lastUploadOptions.transformation, [{ width: 2000, height: 2000, crop: "limit" }], "photos stored at most 2000 px")
const SHIRT = String(shirt._id)

// untracked product (old admin: no stock field)
ok(await call(product.addProduct, { body: { ...base, name: "Old Tee", sizes: '["L"]' }, files: { image1: [fakeFile("c")] } }), "add untracked")
const TEE = String((await productModel.findOne({ name: "Old Tee" }))._id)

// list exposes stock for the store
const list = await call(product.listProducts, {})
assert.deepEqual(JSON.parse(JSON.stringify(list.body.products.find((p) => p.name === "Linen Shirt").stock)), { S: 3, M: 2 })

// ---------- Users ----------
const u1 = String((await userModel.create({ name: "U1", email: "u1@x.com", password: "h" }))._id)
const u2 = String((await userModel.create({ name: "U2", email: "u2@x.com", password: "h" }))._id)

// ---------- Cart respects stock ----------
ok(await call(cart.addToCart, { userId: u1, body: { itemId: SHIRT, size: "M" } }), "add 1")
ok(await call(cart.addToCart, { userId: u1, body: { itemId: SHIRT, size: "M" } }), "add 2")
fails(await call(cart.addToCart, { userId: u1, body: { itemId: SHIRT, size: "M" } }), 409, /Only 2 left/, "add 3 > stock")
fails(await call(cart.updateCart, { userId: u1, body: { itemId: SHIRT, size: "S", quantity: 4 } }), 409, /Only 3 left/, "update > stock")
ok(await call(cart.updateCart, { userId: u1, body: { itemId: SHIRT, size: "S", quantity: 3 } }), "update = stock")
for (let i = 0; i < 25; i++) await call(cart.addToCart, { userId: u1, body: { itemId: TEE, size: "L" } })
assert.equal((await userModel.findById(u1)).cartData[TEE].L, 20, "untracked capped by 20 limit only")

// ---------- Place order takes stock ----------
let r = await call(order.placeOrder, { userId: u1, body: { address, items: [{ productId: SHIRT, size: "M", quantity: 1 }, { productId: SHIRT, size: "M", quantity: 1 }, { productId: TEE, size: "L", quantity: 2 }] } })
ok(r, "place order")
assert.equal(r.body.amount, 2500 * 2 + 2500 * 2 + 350, "duplicate lines combined, fee added")
assert.equal(await stockOf(SHIRT, "M"), 0, "M stock taken")
let o1 = await orderModel.findById(r.body.orderId)
assert.equal(o1.items.length, 2)
assert.equal(o1.items.find((i) => i.size === "M").stockDeducted, true)
assert.equal(o1.items.find((i) => i.size === "L").stockDeducted, false)
assert.equal(o1.deliveryFee, 350)
assert.deepEqual((await userModel.findById(u1)).cartData, {}, "cart cleared")

// out of stock now
fails(await call(order.placeOrder, { userId: u2, body: { address, items: [{ productId: SHIRT, size: "M", quantity: 1 }] } }), 409, /out of stock/, "M sold out")
fails(await call(cart.addToCart, { userId: u2, body: { itemId: SHIRT, size: "M" } }), 409, /out of stock/, "cart sold out")

// ---------- Race: two buyers, one item left ----------
await productModel.updateOne({ _id: SHIRT }, { $set: { "stock.S": 1 } })
const race = await Promise.all([u1, u2].map((uid) => call(order.placeOrder, { userId: uid, body: { address, items: [{ productId: SHIRT, size: "S", quantity: 1 }] } })))
assert.deepEqual(race.map((x) => x.code).sort(), [200, 409], `exactly one wins: ${race.map((x) => x.code)}`)
assert.equal(await stockOf(SHIRT, "S"), 0, "never negative")

// ---------- Rollback: second line fails after first was taken ----------
const p2 = await productModel.create({ name: "Cap", description: "d", price: 500, image: ["https://res.cloudinary.com/test/image/upload/v1/cap.png"], category: "Men", subCategory: "Topwear", sizes: ["S"], stock: { S: 1 }, date: Date.now() })
const p3 = await productModel.create({ name: "Socks", description: "d", price: 200, image: ["https://res.cloudinary.com/test/image/upload/v1/socks.png"], category: "Men", subCategory: "Topwear", sizes: ["S"], stock: { S: 2 }, date: Date.now() })
const both = [{ productId: String(p3._id), size: "S", quantity: 1 }, { productId: String(p2._id), size: "S", quantity: 1 }]
const rb = await Promise.all([u1, u2].map((uid) => call(order.placeOrder, { userId: uid, body: { address, items: both } })))
assert.deepEqual(rb.map((x) => x.code).sort(), [200, 409], `one order fails: ${rb.map((x) => x.code)}`)
assert.equal(await stockOf(p3._id, "S"), 1, "socks taken by the failed order were returned")
assert.equal(await stockOf(p2._id, "S"), 0)

// ---------- Customer cancel ----------
await productModel.updateOne({ _id: SHIRT }, { $set: { "stock.M": 5 } })
r = await call(order.placeOrder, { userId: u1, body: { address, items: [{ productId: SHIRT, size: "M", quantity: 2 }, { productId: TEE, size: "L", quantity: 1 }] } })
ok(r, "order to cancel")
const cancelId = String(r.body.orderId)
assert.equal(await stockOf(SHIRT, "M"), 3)
fails(await call(order.cancelOrder, { userId: u2, body: { orderId: cancelId } }), 404, /not found/, "other user can't cancel")
fails(await call(order.orderDetail, { userId: u2, body: { orderId: cancelId } }), 404, /not found/, "other user can't view")
ok(await call(order.orderDetail, { userId: u1, body: { orderId: cancelId } }), "owner can view")
ok(await call(order.cancelOrder, { userId: u1, body: { orderId: cancelId } }), "cancel")
assert.equal(await stockOf(SHIRT, "M"), 5, "stock returned")
assert.equal((await productModel.findById(TEE)).stock, undefined, "untracked product not given stock")
const cancelled = await orderModel.findById(cancelId)
assert.equal(cancelled.status, "Cancelled"); assert.equal(cancelled.cancelledBy, "customer"); assert.ok(cancelled.cancelledAt)
fails(await call(order.cancelOrder, { userId: u1, body: { orderId: cancelId } }), 409, /already cancelled/, "double cancel")
assert.equal(await stockOf(SHIRT, "M"), 5, "no double return")
fails(await call(order.updateStatus, { body: { orderId: cancelId, status: "Packing" } }), 409, /can't be changed/, "cancelled is final")

// ---------- Admin flow ----------
r = await call(order.placeOrder, { userId: u1, body: { address, items: [{ productId: SHIRT, size: "M", quantity: 1 }] } })
const adminId = String(r.body.orderId)
ok(await call(order.updateStatus, { body: { orderId: adminId, status: "Packing" } }), "packing")
fails(await call(order.cancelOrder, { userId: u1, body: { orderId: adminId } }), 409, /being prepared/, "customer can't cancel once packing")
assert.equal(await stockOf(SHIRT, "M"), 4)
ok(await call(order.updateStatus, { body: { orderId: adminId, status: "Cancelled" } }), "admin cancel")
assert.equal(await stockOf(SHIRT, "M"), 5, "admin cancel returns stock")
assert.equal((await orderModel.findById(adminId)).cancelledBy, "admin")
fails(await call(order.updateStatus, { body: { orderId: adminId, status: "Cancelled" } }), 409, /can't be changed/, "admin double cancel")
assert.equal(await stockOf(SHIRT, "M"), 5)

// ---------- Edit product ----------
const before = await productModel.findById(SHIRT)
deleted.length = 0
ok(await call(product.updateProduct, { body: { ...base, id: SHIRT, name: "Linen Shirt v2", price: "2750", sizes: '["S","M","L"]', stock: '{"S":1,"M":5,"L":7}' }, files: { image2: [fakeFile("new")] } }), "update")
let after = await productModel.findById(SHIRT)
assert.equal(after.name, "Linen Shirt v2"); assert.equal(after.price, 2750)
assert.deepEqual(Object.fromEntries(after.stock), { S: 1, M: 5, L: 7 })
assert.equal(after.image[0], before.image[0], "image 1 kept")
assert.notEqual(after.image[1], before.image[1], "image 2 replaced")
assert.equal(after.image.length, 2)
assert.deepEqual(deleted, [before.image[1].split("/").pop().replace(".png", "")], "old image 2 deleted from Cloudinary")
ok(await call(product.updateProduct, { body: { ...base, id: SHIRT, sizes: '["S","M","L"]' } }), "update without stock")
after = await productModel.findById(SHIRT)
assert.deepEqual(Object.fromEntries(after.stock), { S: 1, M: 5, L: 7 }, "stock kept when not sent")
ok(await call(product.updateProduct, { body: { ...base, id: SHIRT, sizes: '["S"]', stock: '{"S":0}' }, files: { image4: [fakeFile("x")] } }), "slot 4 on 2-image product")
after = await productModel.findById(SHIRT)
assert.equal(after.image.length, 3, "extra slot appended, no gaps")
assert.ok(after.image.every(Boolean))
fails(await call(product.updateProduct, { body: { ...base, id: "aaaaaaaaaaaaaaaaaaaaaaaa", stock: '{"S":1,"M":1}' } }), 404, /not found/, "missing product")
fails(await call(product.updateProduct, { body: { ...base, id: { $ne: null } } }), 400, /Product/, "injected id")

// ---------- Edit while orders come in (R2) ----------
// The form was opened showing S:10, M:4. Then 3 × S and 1 × M sold.
await productModel.updateOne({ _id: SHIRT }, { $set: { sizes: ["S", "M"], stock: { S: 10, M: 4 } } })
const shownStock = JSON.stringify({ S: 10, M: 4 })
r = await call(order.placeOrder, { userId: u2, body: { address, items: [{ productId: SHIRT, size: "S", quantity: 3 }, { productId: SHIRT, size: "M", quantity: 1 }] } })
ok(r, "order while editing")
// Admin only changed the name and raised M to 6 (+2), left S as shown
ok(await call(product.updateProduct, { body: { ...base, id: SHIRT, name: "Shirt v3", sizes: '["S","M"]', stock: '{"S":10,"M":6}', stockBase: shownStock } }), "save after sales")
after = await productModel.findById(SHIRT)
assert.deepEqual(Object.fromEntries(after.stock), { S: 7, M: 5 }, "sales kept: S 10-3, M 4-1+2")
// Lowering below what is left stops at 0
ok(await call(product.updateProduct, { body: { ...base, id: SHIRT, sizes: '["S","M"]', stock: '{"S":10,"M":0}', stockBase: JSON.stringify({ S: 10, M: 6 }) } }), "lower M by 6")
after = await productModel.findById(SHIRT)
assert.deepEqual(Object.fromEntries(after.stock), { S: 7, M: 0 }, "never below 0")
// A newly added size is set as typed; a removed size is dropped
ok(await call(product.updateProduct, { body: { ...base, id: SHIRT, sizes: '["S","L"]', stock: '{"S":7,"L":4}', stockBase: JSON.stringify({ S: 7, M: 0 }) } }), "add L, drop M")
after = await productModel.findById(SHIRT)
assert.deepEqual(Object.fromEntries(after.stock), { S: 7, L: 4 }, "L set, M removed")
// Without stockBase (older admin) the typed numbers are saved as they are
ok(await call(product.updateProduct, { body: { ...base, id: SHIRT, sizes: '["S","L"]', stock: '{"S":2,"L":1}' } }), "old admin")
after = await productModel.findById(SHIRT)
assert.deepEqual(Object.fromEntries(after.stock), { S: 2, L: 1 })
// A broken stockBase is ignored (treated as older admin), never an error
ok(await call(product.updateProduct, { body: { ...base, id: SHIRT, sizes: '["S","L"]', stock: '{"S":3,"L":1}', stockBase: "{oops" } }), "bad base ignored")
assert.deepEqual(Object.fromEntries((await productModel.findById(SHIRT)).stock), { S: 3, L: 1 })

// ---------- "One size" accessories (R20) ----------
ok(await call(product.addProduct, { body: { ...base, name: "Tote Bag", category: "Accessories", subCategory: "Bags", sizes: '["One size"]', stock: '{"One size":3}' }, files: { image1: [fakeFile("bag")] } }), "add bag")
const bag = await productModel.findOne({ name: "Tote Bag" })
assert.deepEqual(bag.sizes, ["One size"])
ok(await call(cart.addToCart, { userId: u2, body: { itemId: String(bag._id), size: "One size" } }), "bag in cart")
ok(await call(order.placeOrder, { userId: u2, body: { address, items: [{ productId: String(bag._id), size: "One size", quantity: 2 }] } }), "order bag")
assert.equal(await stockOf(bag._id, "One size"), 1, "one-size stock taken")
fails(await call(order.placeOrder, { userId: u2, body: { address, items: [{ productId: String(bag._id), size: "One size", quantity: 2 }] } }), 409, /Only 1 left/, "one-size stock limit")

// ---------- Retried checkout doesn't make a second order (R32) ----------
await orderModel.createIndexes()
await productModel.updateOne({ _id: SHIRT }, { $set: { sizes: ["S", "L"], stock: { S: 10, L: 10 } } })
const countOrders = (userId) => orderModel.countDocuments({ userId: String(userId) })
const checkout = (userId, requestId, quantity = 2) =>
  call(order.placeOrder, { userId, body: { address, requestId, items: [{ productId: SHIRT, size: "S", quantity }] } })

let ordersBefore = await countOrders(u1)
const first = await checkout(u1, "retry-test-0001")
ok(first, "first try")
assert.equal(first.body.alreadyPlaced, undefined)
const again = await checkout(u1, "retry-test-0001")
ok(again, "retry with the same id")
assert.equal(again.body.alreadyPlaced, true)
assert.equal(String(again.body.orderId), String(first.body.orderId), "same order returned")
assert.equal(await countOrders(u1), ordersBefore + 1, "only one order")
assert.equal(await stockOf(SHIRT, "S"), 8, "stock taken once")

// Two copies sent at the same moment: still one order, stock taken once
ordersBefore = await countOrders(u1)
const [c1, c2] = await Promise.all([checkout(u1, "retry-test-0002", 3), checkout(u1, "retry-test-0002", 3)])
ok(c1, "parallel 1"); ok(c2, "parallel 2")
assert.equal(String(c1.body.orderId), String(c2.body.orderId), "both answers name the same order")
assert.equal(await countOrders(u1), ordersBefore + 1, "parallel copies made one order")
assert.equal(await stockOf(SHIRT, "S"), 5, "parallel copies took stock once")

// The same id from another customer is a separate checkout
ok(await checkout(u2, "retry-test-0002", 1), "other customer, same id")
assert.equal(await stockOf(SHIRT, "S"), 4)
// No id (older store version): works as before
ok(await checkout(u1, undefined, 1), "no id")
ok(await checkout(u1, undefined, 1), "no id again = a second order")
assert.equal(await stockOf(SHIRT, "S"), 2)
fails(await checkout(u1, "bad id!"), 400, /Checkout id/, "bad id")
fails(await checkout(u1, { $ne: null }), 400, /Checkout id/, "injected id")

// ---------- Guest cart merge ----------
await productModel.updateOne({ _id: SHIRT }, { $set: { sizes: ["S", "M"], stock: { S: 2, M: 30 } } })
await userModel.updateOne({ _id: u2 }, { cartData: { [SHIRT]: { S: 1 } } })
r = await call(cart.mergeCart, { userId: u2, body: { cartData: {
  [SHIRT]: { S: 5, M: 19, XL: 1, "__proto__": 3 },
  [TEE]: { L: 2 },
  "dddddddddddddddddddddddd": { S: 1 },
  "not-an-id": { S: 1 },
} } })
ok(r, "merge")
assert.deepEqual(r.body.cartData, { [SHIRT]: { S: 2, M: 19 }, [TEE]: { L: 2 } }, "capped by stock, invalid dropped")
assert.deepEqual((await userModel.findById(u2)).cartData, r.body.cartData, "saved")
r = await call(cart.mergeCart, { userId: u2, body: { cartData: { [SHIRT]: { M: 5 } } } })
assert.equal(r.body.cartData[SHIRT].M, 20, "capped at 20")
fails(await call(cart.mergeCart, { userId: u2, body: { cartData: [1, 2] } }), 400, /Cart/, "array rejected")
fails(await call(cart.mergeCart, { userId: u2, body: {} }), 400, /Cart/, "missing rejected")

await mongoose.disconnect()
await rs.stop()
fs.rmSync(tmpDir, { recursive: true, force: true })
console.log("ALL PHASE 2 INTEGRATION TESTS PASSED")
