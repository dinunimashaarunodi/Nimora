// Run: npm test (from the backend folder)
// Discount codes (admin + checkout) and product reviews, against a real
// in-memory MongoDB.
import assert from "node:assert/strict"
import path from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL, fileURLToPath } from "node:url"

const require = createRequire(import.meta.url)
const { MongoMemoryReplSet } = require("mongodb-memory-server")

const root = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "")
const imp = (p) => import(pathToFileURL(path.join(root, p)).href)
delete process.env.BREVO_API_KEY

const mongoose = (await imp("node_modules/mongoose/index.js")).default
await imp("config/db.js")
const userModel = (await imp("models/userModel.js")).default
const productModel = (await imp("models/productModel.js")).default
const orderModel = (await imp("models/orderModel.js")).default
const couponModel = (await imp("models/couponModel.js")).default
const reviewModel = (await imp("models/reviewModel.js")).default
const order = await imp("controllers/orderController.js")
const coupon = await imp("controllers/couponController.js")
const review = await imp("controllers/reviewController.js")

const rs = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
await mongoose.connect(rs.getUri(), { dbName: "test" })
await Promise.all([couponModel.init(), reviewModel.init()])

const call = async (fn, req) => {
  const res = { code: 200, body: null, status(c) { this.code = c; return this }, set(h, v) { this.headers = { ...this.headers, ...(typeof h === "string" ? { [h]: v } : h) }; return this },  vary() { return this }, json(b) { this.body = b; return this } }
  await fn({ body: {}, query: {}, headers: {}, ...req }, res)
  return res
}
const ok = (res, msg) => assert.equal(res.code, 200, `${msg}: ${res.code} ${JSON.stringify(res.body)}`)
const fails = (res, code, re, msg) => {
  assert.equal(res.code, code, `${msg}: expected ${code}, got ${res.code} ${JSON.stringify(res.body)}`)
  if (re) assert.match(res.body.message, re, msg)
}

const address = { firstName: "A", lastName: "B", email: "a@b.com", street: "1 Main St", city: "Matara", state: "Matara", zipcode: "81000", country: "Sri Lanka", phone: "0764801658" }
const mkUser = async (name) => String((await userModel.create({ name, email: `${name.replace(/\s/g, "").toLowerCase()}@x.com`, password: "h" }))._id)
const u1 = await mkUser("Dinu Nimasha"), u2 = await mkUser("Kasun"), u3 = await mkUser("Third")
const dress = await productModel.create({ name: "Dress", description: "d", price: 2000, image: ["i"], category: "Women", subCategory: "Topwear", sizes: ["M"], bestseller: false, date: Date.now(), stock: { M: 50 } })
const D = String(dress._id)
const items = (qty) => [{ productId: D, size: "M", quantity: qty }]
const place = (userId, qty, couponCode, extra = {}) => call(order.placeOrder, { userId, body: { address, items: items(qty), couponCode, ...extra } })

// ---------- Admin: create codes ----------
fails(await call(coupon.saveCoupon, { body: { code: "ab", type: "percent", value: 10 } }), 400, /3–20/, "short code")
fails(await call(coupon.saveCoupon, { body: { code: "SAVE 10", type: "percent", value: 10 } }), 400, /letters, numbers or dashes/, "space in code")
fails(await call(coupon.saveCoupon, { body: { code: "FREE", type: "freeship", value: 1 } }), 400, /% off or a fixed/, "no free-delivery type")
fails(await call(coupon.saveCoupon, { body: { code: "BIG", type: "percent", value: 95 } }), 400, /Percentage/, "percent too big")
fails(await call(coupon.saveCoupon, { body: { code: "HALF", type: "percent", value: 12.5 } }), 400, /whole number/, "decimal percent")
fails(await call(coupon.saveCoupon, { body: { code: "ZERO", type: "fixed", value: 0 } }), 400, /Amount off/, "zero fixed")
fails(await call(coupon.saveCoupon, { body: { code: "BAD-DATE", type: "fixed", value: 100, expiresAt: "31/12/2026" } }), 400, /Expiry/, "bad date")
ok(await call(coupon.saveCoupon, { body: { code: "save10", type: "percent", value: 10, maxDiscount: 500, perCustomerLimit: 1 } }), "create SAVE10")
fails(await call(coupon.saveCoupon, { body: { code: "SAVE10", type: "fixed", value: 100 } }), 409, /already exists/, "duplicate")
ok(await call(coupon.saveCoupon, { body: { code: "RS300", type: "fixed", value: 300, minOrder: 5000, perCustomerLimit: 0 } }), "create RS300")
ok(await call(coupon.saveCoupon, { body: { code: "ONCE", type: "fixed", value: 100, usageLimit: 1, perCustomerLimit: 0 } }), "create ONCE")
ok(await call(coupon.saveCoupon, { body: { code: "OLD", type: "percent", value: 20, expiresAt: "2020-01-01" } }), "create expired")
ok(await call(coupon.saveCoupon, { body: { code: "HUGE", type: "fixed", value: 100000, perCustomerLimit: 0 } }), "create HUGE")
assert.equal((await couponModel.findOne({ code: "SAVE10" })).code, "SAVE10", "stored in capitals")

// ---------- Checking codes at checkout ----------
let r = await call(order.checkCouponForCart, { userId: u1, body: { items: items(2), couponCode: " save10 " } })
ok(r, "check SAVE10")
assert.deepEqual([r.body.subtotal, r.body.discount, r.body.deliveryFee, r.body.total], [4000, 400, 350, 3950])
assert.equal(r.body.description, "10% off (up to Rs. 500)")
r = await call(order.checkCouponForCart, { userId: u1, body: { items: items(10), couponCode: "SAVE10" } })
assert.equal(r.body.discount, 500, "percent capped")
fails(await call(order.checkCouponForCart, { userId: u1, body: { items: items(2), couponCode: "NOPE" } }), 400, /doesn't exist/, "unknown")
fails(await call(order.checkCouponForCart, { userId: u1, body: { items: items(2), couponCode: { $ne: null } } }), 400, null, "object code")
fails(await call(order.checkCouponForCart, { userId: u1, body: { items: items(2), couponCode: "OLD" } }), 400, /expired/, "expired")
fails(await call(order.checkCouponForCart, { userId: u1, body: { items: items(2), couponCode: "RS300" } }), 400, /at least Rs. 5,000/, "min order")
r = await call(order.checkCouponForCart, { userId: u1, body: { items: items(3), couponCode: "RS300" } }); ok(r, "min order met"); assert.equal(r.body.total, 6000 - 300 + 350)
r = await call(order.checkCouponForCart, { userId: u1, body: { items: items(1), couponCode: "HUGE" } })
assert.deepEqual([r.body.discount, r.body.total], [2000, 350], "never more than the items; delivery always paid")

// ---------- Placing orders with codes ----------
r = await place(u1, 2, "SAVE10"); ok(r, "order with SAVE10"); assert.equal(r.body.amount, 3950)
const o1 = await orderModel.findById(r.body.orderId)
assert.deepEqual({ ...o1.discount.toObject() }, { code: "SAVE10", type: "percent", value: 10, amount: 400 })
assert.equal(o1.subtotal, 4000); assert.equal(o1.deliveryFee, 350)
assert.equal((await couponModel.findOne({ code: "SAVE10" })).usedCount, 1)
fails(await place(u1, 1, "SAVE10"), 400, /already used/, "one per customer")
ok(await place(u2, 1, "SAVE10"), "another customer can use it")
r = await place(u1, 1, ""); ok(r, "empty code = no discount"); assert.equal(r.body.amount, 2350)
assert.equal((await orderModel.findById(r.body.orderId)).discount, undefined)

// cancelling gives the use back, and the customer can use it again
ok(await call(order.cancelOrder, { userId: u1, body: { orderId: String(o1._id) } }), "cancel")
assert.equal((await couponModel.findOne({ code: "SAVE10" })).usedCount, 1, "use returned (u2's remains)")
ok(await place(u1, 1, "SAVE10"), "reuse after cancelling")

// usage limit, including two customers at the same moment
const race = await Promise.all([place(u1, 1, "ONCE"), place(u3, 1, "ONCE")])

assert.equal(race.filter((x) => x.code === 200).length, 1, "only one order got the single-use code")
assert.equal((await couponModel.findOne({ code: "ONCE" })).usedCount, 1)

// a failure after claiming (out of stock) gives the use back
await productModel.updateOne({ _id: D }, { "stock.M": 1 })
const beforeRs = (await couponModel.findOne({ code: "RS300" })).usedCount
fails(await place(u3, 3, "RS300"), 409, /left/, "out of stock")
assert.equal((await couponModel.findOne({ code: "RS300" })).usedCount, beforeRs, "use not kept on failure")
await productModel.updateOne({ _id: D }, { "stock.M": 50 })

// turned-off codes stop working; turning back on works
const save10 = await couponModel.findOne({ code: "SAVE10" })
ok(await call(coupon.toggleCoupon, { body: { id: String(save10._id), active: false } }), "turn off")
fails(await call(order.checkCouponForCart, { userId: u3, body: { items: items(1), couponCode: "SAVE10" } }), 400, /doesn't exist/, "off")
ok(await call(coupon.toggleCoupon, { body: { id: String(save10._id), active: true } }), "turn on")

// renaming a used code is refused; editing other fields works
fails(await call(coupon.saveCoupon, { body: { id: String(save10._id), code: "SAVE15", type: "percent", value: 15 } }), 400, /can't change/, "rename used")
ok(await call(coupon.saveCoupon, { body: { id: String(save10._id), code: "SAVE10", type: "percent", value: 15, maxDiscount: 0, perCustomerLimit: 1, expiresAt: "2099-12-31" } }), "edit")
const edited = await couponModel.findById(save10._id)
assert.equal(edited.value, 15); assert.equal(edited.expiresAt.toISOString(), "2099-12-31T18:29:59.999Z", "end of day, Sri Lanka time")

r = await call(coupon.listCoupons, {}); ok(r, "list")
const listed = r.body.coupons.find((c) => c.code === "SAVE10")
assert.equal(listed.description, "15% off"); assert.equal(listed.discountGiven, 200 + 200, "u2's and u1's second use")
assert.equal(r.body.coupons.find((c) => c.code === "OLD").expired, true)
ok(await call(coupon.removeCoupon, { body: { id: String(save10._id) } }), "delete code")
assert.equal((await orderModel.countDocuments({ "discount.code": "SAVE10" })) > 0, true, "orders keep their copy")

// ---------- Reviews ----------
fails(await call(review.saveReview, { userId: u3, body: { productId: D, rating: 5 } }), 403, /after your order/, "not delivered yet")
r = await call(review.myReview, { userId: u1, body: { productId: D } }); ok(r, "mine"); assert.equal(r.body.canReview, false)
const delivered = await orderModel.findOne({ userId: u1, status: "Order Placed" })
delivered.status = "Delivered"; await delivered.save()
r = await call(review.myReview, { userId: u1, body: { productId: D } }); assert.equal(r.body.canReview, true); assert.equal(r.body.review, null)
fails(await call(review.saveReview, { userId: u1, body: { productId: D, rating: 6 } }), 400, /Rating/, "rating 6")
fails(await call(review.saveReview, { userId: u1, body: { productId: D, rating: 4.5 } }), 400, /Rating/, "half star")
fails(await call(review.saveReview, { userId: u1, body: { productId: D, rating: 5, comment: "x".repeat(1001) } }), 400, /1000/, "too long")
fails(await call(review.saveReview, { userId: u1, body: { productId: D, rating: 5, comment: { $gt: "" } } }), 400, /invalid/, "object comment")
r = await call(review.saveReview, { userId: u1, body: { productId: D, rating: 4, comment: "  Lovely fabric  " } }); ok(r, "review"); assert.match(r.body.message, /Thank you/)
r = await call(review.saveReview, { userId: u1, body: { productId: D, rating: 5, comment: "Even better after washing" } }); ok(r, "edit review"); assert.match(r.body.message, /updated/)
assert.equal(await reviewModel.countDocuments(), 1, "one review per customer")

// second reviewer
const o2 = await orderModel.findOne({ userId: u2 }); o2.status = "Delivered"; await o2.save()
ok(await call(review.saveReview, { userId: u2, body: { productId: D, rating: 2 } }), "review without comment")

r = await call(review.listReviews, { query: { productId: D } }); ok(r, "list")
assert.equal(r.body.summary.count, 2); assert.equal(r.body.summary.average, 3.5)
assert.deepEqual(r.body.summary.breakdown, { 1: 0, 2: 1, 3: 0, 4: 0, 5: 1 })
assert.equal(r.body.reviews.find((x) => x.rating === 5).name, "Dinu N.", "public name shortened")
assert.equal(r.body.reviews.find((x) => x.rating === 5).comment, "Even better after washing")
assert.ok(!("userId" in r.body.reviews[0]), "user IDs not public")
let p = await productModel.findById(D); assert.deepEqual([p.ratingAverage, p.ratingCount], [3.5, 2])

// admin hides one
r = await call(review.allReviews, {}); ok(r, "admin list"); assert.equal(r.body.reviews[0].productName, "Dress")
const low = r.body.reviews.find((x) => x.rating === 2)
ok(await call(review.hideReview, { body: { id: String(low._id), hidden: true } }), "hide")
r = await call(review.listReviews, { query: { productId: D } }); assert.equal(r.body.summary.count, 1); assert.equal(r.body.summary.average, 5)
p = await productModel.findById(D); assert.deepEqual([p.ratingAverage, p.ratingCount], [5, 1])
ok(await call(review.hideReview, { body: { id: String(low._id), hidden: false } }), "show again")
ok(await call(review.removeReview, { body: { id: String(low._id) } }), "admin delete")
ok(await call(review.deleteMyReview, { userId: u1, body: { productId: D } }), "customer deletes own")
fails(await call(review.deleteMyReview, { userId: u1, body: { productId: D } }), 404, null, "delete twice")
p = await productModel.findById(D); assert.deepEqual([p.ratingAverage, p.ratingCount], [0, 0])
fails(await call(review.listReviews, { query: { productId: "x" } }), 400, null, "bad product id")

console.log("ALL DISCOUNT CODE AND REVIEW TESTS PASSED")
await mongoose.disconnect(); await rs.stop(); process.exit(0)
