// Run: npm test (from the backend folder)
// Review 2, group 3: readable order numbers, status history, courier tracking,
// hidden products and Sri Lankan addresses. Real in-memory MongoDB.
import assert from "node:assert/strict"
import path from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL, fileURLToPath } from "node:url"

const require = createRequire(import.meta.url)
const { MongoMemoryReplSet } = require("mongodb-memory-server")

const root = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "")
const imp = (p) => import(pathToFileURL(path.join(root, p)).href)
delete process.env.BREVO_API_KEY
process.env.JWT_SECRET = "test-secret-for-group-3"
process.env.STORE_URL = "https://shop.example"

const mongoose = (await imp("node_modules/mongoose/index.js")).default
const jwt = require(path.join(root, "node_modules/jsonwebtoken"))
await imp("config/db.js")
const userModel = (await imp("models/userModel.js")).default
const productModel = (await imp("models/productModel.js")).default
const orderModel = (await imp("models/orderModel.js")).default
const order = await imp("controllers/orderController.js")
const product = await imp("controllers/productController.js")
const cart = await imp("controllers/cartController.js")
const account = await imp("controllers/accountController.js")
const seo = await imp("controllers/seoController.js")
const tpl = await imp("utils/emailTemplates.js")

const rs = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
await mongoose.connect(rs.getUri(), { dbName: "test" })
await orderModel.init()

const call = async (fn, req) => {
  const res = {
    code: 200, body: null, headers: {},
    status(c) { this.code = c; return this },
    set(h, v) { this.headers = { ...this.headers, ...(typeof h === "string" ? { [h]: v } : h) }; return this },  vary() { return this },
    json(b) { this.body = b; return this },
    send(b) { this.body = b; return this },
    type() { return this },
  }
  await fn({ body: {}, query: {}, headers: {}, params: {}, ...req }, res)
  return res
}
const ok = (res, msg) => assert.equal(res.code, 200, `${msg}: ${res.code} ${JSON.stringify(res.body)}`)
const fails = (res, code, re, msg) => {
  assert.equal(res.code, code, `${msg}: expected ${code}, got ${res.code} ${JSON.stringify(res.body)}`)
  if (re) assert.match(res.body.message, re, msg)
}

const adminToken = jwt.sign({ role: "admin" }, process.env.JWT_SECRET)
const admin = { headers: { token: adminToken } }
const address = { firstName: "A", lastName: "B", email: "a@b.com", street: "1 Main St", city: "Morawaka", state: "Matara", zipcode: "81000", country: "Sri Lanka", phone: "0764801658" }
const u1 = String((await userModel.create({ name: "Dinu", email: "dinu@x.com", password: "h" }))._id)
const dress = await productModel.create({ name: "Dress", description: "d", price: 3000, image: ["i"], category: "Clothes", subCategory: "Dresses", sizes: ["M"], date: Date.now(), stock: { M: 50 } })
const DRESS = String(dress._id)
const buy = (extra = {}) => call(order.placeOrder, { userId: u1, body: { address, items: [{ productId: DRESS, size: "M", quantity: 1 }], ...extra } })

// ---------- R24: readable order numbers ----------
let r = await buy(); ok(r, "order 1")
let o1 = await orderModel.findById(r.body.orderId)
assert.equal(o1.orderNumber, "NIM-1001", "first order is NIM-1001")
r = await buy(); ok(r, "order 2")
assert.equal((await orderModel.findById(r.body.orderId)).orderNumber, "NIM-1002")
// Ten at once: all different, no gaps among them
const many = await Promise.all(Array.from({ length: 10 }, () => buy()))
many.forEach((m, i) => ok(m, `parallel ${i}`))
const numbers = (await orderModel.find({ _id: mongoose.trusted({ $in: many.map((m) => m.body.orderId) }) })).map((o) => o.orderNumber)
assert.equal(new Set(numbers).size, 10, "no two orders share a number")
assert.deepEqual(numbers.map((n) => Number(n.slice(4))).sort((a, b) => a - b), [1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010, 1011, 1012])
// Old orders without a number still show the short ID
assert.equal(tpl.orderNumber({ _id: "64b7f0c2a1b2c3d4e5f60789" }), "#E5F60789")
assert.equal(tpl.orderNumber(o1), "NIM-1001")
assert.match(tpl.orderPlacedTemplate(o1).subject, /Order NIM-1001 received/)

// ---------- R23: status history ----------
const id1 = String(o1._id)
assert.deepEqual(o1.statusHistory.map((e) => [e.status, e.by]), [["Order Placed", "customer"]])
ok(await call(order.updateStatus, { body: { orderId: id1, status: "Packing" } }), "packing")
ok(await call(order.updateStatus, { body: { orderId: id1, status: "Packing" } }), "same status again is fine")
ok(await call(order.updateStatus, { body: { orderId: id1, status: "Shipped" } }), "shipped")
o1 = await orderModel.findById(id1)
assert.deepEqual(o1.statusHistory.map((e) => e.status), ["Order Placed", "Packing", "Shipped"], "no repeated step")
assert.ok(o1.statusHistory.every((e) => e.at instanceof Date))
assert.equal(o1.statusHistory[2].by, "admin")
// Cancelling adds the last step; then nothing can change
ok(await call(order.updateStatus, { body: { orderId: id1, status: "Cancelled" } }), "admin cancel")
o1 = await orderModel.findById(id1)
assert.deepEqual(o1.statusHistory.map((e) => e.status), ["Order Placed", "Packing", "Shipped", "Cancelled"])
fails(await call(order.updateStatus, { body: { orderId: id1, status: "Delivered" } }), 409, /Cancelled orders/, "cancelled is final")
// Customer cancel is recorded too
const id2 = String(many[0].body.orderId)
ok(await call(order.cancelOrder, { userId: u1, body: { orderId: id2 } }), "customer cancel")
assert.deepEqual((await orderModel.findById(id2)).statusHistory.map((e) => [e.status, e.by]), [["Order Placed", "customer"], ["Cancelled", "customer"]])

// ---------- R7: steps only go forward unless confirmed; R6: COD paid on delivery ----------
const codId = String(many[2].body.orderId)
const st = (status, extra = {}) => call(order.updateStatus, { body: { orderId: codId, status, ...extra } })
ok(await st("Shipped"), "skipping ahead is allowed")
fails(await st("Packing"), 409, /already "Shipped".*needs confirming/, "going back needs confirming")
assert.equal((await orderModel.findById(codId)).status, "Shipped", "refused move changed nothing")
ok(await st("Packing", { allowBackward: true }), "confirmed backward move")
fails(await st("Order Placed", { allowBackward: "yes" }), 409, /needs confirming/, "only true confirms")
let cod = await orderModel.findById(codId)
assert.equal(cod.payment, false, "not paid before delivery")
ok(await st("Delivered"), "delivered")
cod = await orderModel.findById(codId)
assert.equal(cod.payment, true, "COD paid once delivered"); assert.ok(cod.paidAt instanceof Date)
ok(await st("Out for delivery", { allowBackward: true }), "back from delivered")
cod = await orderModel.findById(codId)
assert.equal(cod.payment, false, "unpaid again after moving back"); assert.equal(cod.paidAt, undefined)
assert.deepEqual(cod.statusHistory.map((e) => e.status), ["Order Placed", "Shipped", "Packing", "Delivered", "Out for delivery"])
ok(await st("Delivered"), "delivered again")
ok(await st("Cancelled"), "a delivered order can still be cancelled (e.g. returned)")
assert.equal((await orderModel.findById(codId)).payment, true, "cancel leaves payment as it was")

// ---------- R23: courier and tracking number ----------
const id3 = String(many[1].body.orderId)
ok(await call(order.updateTracking, { body: { orderId: id3, courier: "  Domex ", trackingNumber: "DX123456" } }), "set tracking")
let o3 = await orderModel.findById(id3)
assert.equal(o3.courier, "Domex"); assert.equal(o3.trackingNumber, "DX123456")
const shippedMail = tpl.orderStatusTemplate(o3, "Shipped", "admin")
assert.ok(shippedMail.text.includes("Courier: Domex. Tracking number: DX123456"), "tracking in Shipped email")
assert.ok(shippedMail.html.includes("DX123456"))
assert.ok(!tpl.orderStatusTemplate(o3, "Cancelled", "admin").text.includes("DX123456"), "not in cancel email")
ok(await call(order.updateTracking, { body: { orderId: id3, courier: "", trackingNumber: "" } }), "clear tracking")
o3 = await orderModel.findById(id3)
assert.equal(o3.courier, undefined); assert.equal(o3.trackingNumber, undefined)
ok(await call(order.updateTracking, { body: { orderId: id3, trackingNumber: "ONLY-NUMBER" } }), "number without courier")
fails(await call(order.updateTracking, { body: { orderId: id3, trackingNumber: "x".repeat(61) } }), 400, /at most 60/, "too long")
fails(await call(order.updateTracking, { body: { orderId: id3, courier: { $ne: 1 } } }), 400, /Courier/, "object refused")
fails(await call(order.updateTracking, { body: { orderId: "aaaaaaaaaaaaaaaaaaaaaaaa" } }), 404, /not found/, "missing order")
// The customer sees it on their order
r = await call(order.orderDetail, { userId: u1, body: { orderId: id3 } })
assert.equal(r.body.order.trackingNumber, "ONLY-NUMBER")

// ---------- R26: hidden products ----------
const bag = await productModel.create({ name: "Bag", description: "d", price: 1500, image: ["b"], category: "Accessories", subCategory: "Bags", sizes: ["One size"], date: Date.now(), stock: { "One size": 5 } })
const BAG = String(bag._id)
ok(await call(cart.addToCart, { userId: u1, body: { itemId: BAG, size: "One size" } }), "bag in cart while shown")
ok(await call(product.setVisibility, { body: { id: BAG, hidden: true } }), "hide")
fails(await call(product.setVisibility, { body: { id: BAG, hidden: "yes" } }), 400, /hidden/, "must be boolean")

r = await call(product.listProducts, {})
assert.ok(!r.body.products.some((p) => p.name === "Bag"), "hidden not in store list")
r = await call(product.listProducts, admin)
assert.ok(r.body.products.some((p) => p.name === "Bag" && p.hidden === true), "admin sees hidden")
r = await call(product.listProducts, { headers: { token: jwt.sign({ id: u1 }, process.env.JWT_SECRET) } })
assert.ok(!r.body.products.some((p) => p.name === "Bag"), "customer token is not admin")
fails(await call(product.singleProduct, { body: { productId: BAG } }), 404, /not found/, "store can't open hidden")
ok(await call(product.singleProduct, { ...admin, body: { productId: BAG } }), "admin can open hidden (Edit page)")

fails(await call(cart.addToCart, { userId: u1, body: { itemId: BAG, size: "One size" } }), 404, /no longer available/, "can't add hidden")
fails(await call(order.placeOrder, { userId: u1, body: { address, items: [{ productId: BAG, size: "One size", quantity: 1 }] } }), 400, /no longer available/, "can't buy hidden")
assert.equal((await productModel.findById(BAG)).stock.get("One size"), 5, "stock untouched")
r = await call(cart.mergeCart, { userId: u1, body: { cartData: { [BAG]: { "One size": 1 }, [DRESS]: { M: 1 } } } })
assert.equal(r.body.cartData[DRESS].M >= 1, true);
r = await call(seo.sitemap, {})
assert.ok(!r.body.includes(BAG), "hidden not in sitemap"); assert.ok(r.body.includes(DRESS))
r = await call(seo.productPreview, { params: { id: BAG } })
assert.equal(r.code, 404, "no link preview for hidden")
// Editing with an older admin (no "hidden" sent) keeps it hidden
const form = { id: BAG, name: "Bag", description: "d", price: "1500", category: "Accessories", subCategory: "Bags", sizes: '["One size"]' }
ok(await call(product.updateProduct, { body: form }), "edit without hidden field")
assert.equal((await productModel.findById(BAG)).hidden, true, "still hidden")
ok(await call(product.updateProduct, { body: { ...form, hidden: "false" } }), "edit: show")
assert.equal((await productModel.findById(BAG)).hidden, false)
r = await call(product.listProducts, {})
assert.ok(r.body.products.some((p) => p.name === "Bag"), "shown again")
// Products from before the flag existed are shown
await productModel.collection.updateOne({ _id: dress._id }, { $unset: { hidden: "" } })
assert.ok((await call(product.listProducts, {})).body.products.some((p) => p.name === "Dress"), "no flag = shown")

// ---------- R28: Sri Lankan address ----------
const place = (addr) => call(order.placeOrder, { userId: u1, body: { address: addr, items: [{ productId: DRESS, size: "M", quantity: 1 }] } })
fails(await place({ ...address, state: "" }), 400, /district/, "district required")
fails(await place({ ...address, state: "Southern Province" }), 400, /district/, "must be a real district")
fails(await place({ ...address, zipcode: "8100" }), 400, /Postal code/, "postal code 5 digits")
fails(await place({ ...address, zipcode: "ABCDE" }), 400, /Postal code/)
r = await place({ ...address, state: "  nuwara eliya ", zipcode: "", country: "Narnia" })
ok(r, "district any case, no postal code")
const o4 = await orderModel.findById(r.body.orderId)
assert.equal(o4.address.state, "Nuwara Eliya", "district stored in its proper spelling")
assert.equal(o4.address.zipcode, "")
assert.equal(o4.address.country, "Sri Lanka", "country is always Sri Lanka")
r = await place({ ...address, zipcode: undefined })
ok(r, "postal code may be left out")
// Saved addresses use the same rules
fails(await call(account.saveAddress, { userId: u1, body: { address: { ...address, state: "Southern" } } }), 400, /district/, "saved address district")
ok(await call(account.saveAddress, { userId: u1, body: { address: { ...address, state: "galle" } } }), "save address")
assert.equal((await userModel.findById(u1)).addresses.at(-1).state, "Galle")

// ---------- R30 + R31: cached public list, stock numbers capped ----------
const big = await productModel.create({ name: "Big Stock Tee", description: "t", price: 1500, image: ["i"], category: "Clothes", subCategory: "Tops", sizes: ["S", "M"], date: Date.now(), stock: { S: 140, M: 4 } })
const BIG = String(big._id)
const pub = async () => (await call(product.listProducts, {})).body.products.find((p) => p.name === "Big Stock Tee")
let lst = await call(product.listProducts, {})
assert.equal(lst.headers["Cache-Control"], "no-cache", "public list: browsers re-check")
let tee = lst.body.products.find((p) => p.name === "Big Stock Tee")
assert.deepEqual(tee.stock, { S: 20, M: 4 }, "public stock capped at 20, low stock exact")
assert.equal(tee.hidden, undefined, "hidden flag not shown publicly")
const adminList = await call(product.listProducts, admin)
assert.equal(adminList.headers["Cache-Control"], "private, no-store")
assert.equal(adminList.body.products.find((p) => p.name === "Big Stock Tee").stock.get("S"), 140, "admin sees exact stock")
const single = await call(product.singleProduct, { body: { productId: BIG } })
assert.deepEqual(single.body.product.stock, { S: 20, M: 4 }, "single product capped too")
assert.equal((await call(product.singleProduct, { ...admin, body: { productId: BIG } })).body.product.stock.get("S"), 140)
// The cached list updates straight away when stock changes (an order)...
ok(await call(order.placeOrder, { userId: u1, body: { address, items: [{ productId: BIG, size: "M", quantity: 3 }] } }), "order from big stock")
assert.equal((await pub()).stock.M, 1, "cache cleared by the order's stock change")
// ...and when a product is hidden, edited elsewhere or deleted
ok(await call(product.setVisibility, { ...admin, body: { id: BIG, hidden: true } }), "hide")
assert.equal(await pub(), undefined, "hidden product leaves the cached list at once")
await productModel.updateOne({ _id: BIG }, { $set: { hidden: false, price: 1700 } })
assert.equal((await pub()).price, 1700, "direct database edit clears the cache too")
await productModel.deleteOne({ _id: BIG })
assert.equal(await pub(), undefined, "deleted product gone from the list")

await mongoose.disconnect()
await rs.stop()
console.log("ALL ORDER NUMBER/HISTORY/TRACKING/HIDDEN/ADDRESS TESTS PASSED")
