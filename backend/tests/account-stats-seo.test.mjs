// Run: npm test (from the backend folder)
// Phase 3: profile, change password, saved addresses, wishlist, sales
// dashboard numbers, sitemap and link-preview pages. Real in-memory MongoDB.
import assert from "node:assert/strict"
import path from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL, fileURLToPath } from "node:url"

const require = createRequire(import.meta.url)
const { MongoMemoryReplSet } = require("mongodb-memory-server")

const root = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "")
const imp = (p) => import(pathToFileURL(path.join(root, p)).href)

process.env.JWT_SECRET = "s".repeat(48)
process.env.STORE_URL = "https://shop.example"
process.env.CLOUDINARY_NAME = "mycloud"
delete process.env.BREVO_API_KEY

const mongoose = (await imp("node_modules/mongoose/index.js")).default
const bcrypt = (await imp("node_modules/bcryptjs/index.js")).default
await imp("config/db.js")
const userModel = (await imp("models/userModel.js")).default
const productModel = (await imp("models/productModel.js")).default
const orderModel = (await imp("models/orderModel.js")).default
const messageModel = (await imp("models/messageModel.js")).default
const user = await imp("controllers/userController.js")
const account = await imp("controllers/accountController.js")
const order = await imp("controllers/orderController.js")
const { getStats } = await imp("controllers/statsController.js")
const seo = await imp("controllers/seoController.js")
const authUser = (await imp("middleware/auth.js")).default

const rs = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
await mongoose.connect(rs.getUri(), { dbName: "test" })

const call = async (fn, req) => {
  const res = {
    code: 200, body: null, headers: {}, type_: null,
    status(c) { this.code = c; return this },
    set(h, v) { this.headers = { ...this.headers, ...(typeof h === "string" ? { [h]: v } : h) }; return this },  vary() { return this },
    json(b) { this.body = b; return this },
    send(b) { this.body = b; return this },
    type(t) { this.type_ = t; return this },
  }
  await fn({ body: {}, headers: {}, params: {}, ...req }, res, (err) => { if (err) throw err })
  return res
}
const ok = (res, msg) => assert.equal(res.code, 200, `${msg}: ${res.code} ${JSON.stringify(res.body)}`)
const fails = (res, code, re, msg) => {
  assert.equal(res.code, code, `${msg}: expected ${code}, got ${res.code} ${JSON.stringify(res.body)}`)
  if (re) assert.match(res.body.message, re, msg)
}
const auth = async (token) => {
  let passed = false
  const r = await call(async (req, res) => authUser(req, res, () => { passed = true }), { headers: { token } })
  return passed ? "next" : r.code
}

const u = await userModel.create({ name: "Dinu", email: "dinu@x.com", password: await bcrypt.hash("password1", 10) })
const userId = String(u._id)
const address = { firstName: "Dinu", lastName: "N", email: "dinu@x.com", street: "1 Main St", city: "Matara", state: "Matara", zipcode: "81000", country: "Sri Lanka", phone: "0764801658" }

// ---------- Profile ----------
fails(await call(account.updateProfile, { userId, body: { name: "  " } }), 400, /Name is required/, "empty name")
ok(await call(account.updateProfile, { userId, body: { name: "Dinu Nimasha" } }), "rename")
assert.equal((await userModel.findById(userId)).name, "Dinu Nimasha")

// ---------- Change password ----------
const oldToken = (await call(user.loginUser, { body: { email: "dinu@x.com", password: "password1" } })).body.token
fails(await call(user.changePassword, { userId, body: { currentPassword: "wrong-one", newPassword: "newpassword1" } }), 400, /current password is not correct/, "wrong current")
fails(await call(user.changePassword, { userId, body: { currentPassword: "password1", newPassword: "short" } }), 400, /at least 8/, "short new")
fails(await call(user.changePassword, { userId, body: { currentPassword: "password1", newPassword: "password1" } }), 400, /different/, "same password")
let r = await call(user.changePassword, { userId, body: { currentPassword: "password1", newPassword: "newpassword1" } })
ok(r, "change password")
assert.equal(await auth(oldToken), 401, "other sessions logged out")
assert.equal(await auth(r.body.token), "next", "this session continues")
ok(await call(user.loginUser, { body: { email: "dinu@x.com", password: "newpassword1" } }), "login with new password")

// ---------- Saved addresses ----------
fails(await call(account.saveAddress, { userId, body: { address: { ...address, phone: "abc" } } }), 400, /phone/, "bad address")
r = await call(account.saveAddress, { userId, body: { address } }); ok(r, "save address")
assert.equal(r.body.addresses.length, 1)
const addrId = String(r.body.addresses[0]._id)
r = await call(account.saveAddress, { userId, body: { address: { ...address, city: " MATARA " } } })
ok(r, "same address again"); assert.match(r.body.message, /already saved/); assert.equal(r.body.addresses.length, 1)
r = await call(account.saveAddress, { userId, body: { id: addrId, address: { ...address, street: "2 New Rd" } } })
ok(r, "edit address"); assert.equal(r.body.addresses[0].street, "2 New Rd")
for (let i = 2; i <= 5; i++) ok(await call(account.saveAddress, { userId, body: { address: { ...address, street: `${i} Lane` } } }), `address ${i}`)
fails(await call(account.saveAddress, { userId, body: { address: { ...address, street: "6 Full" } } }), 400, /up to 5/, "address limit")
fails(await call(account.removeAddress, { userId, body: { id: "aaaaaaaaaaaaaaaaaaaaaaaa" } }), 404, null, "remove unknown")
r = await call(account.removeAddress, { userId, body: { id: addrId } }); ok(r, "remove"); assert.equal(r.body.addresses.length, 4)
fails(await call(account.saveAddress, { userId, body: { id: addrId, address } }), 404, null, "edit removed")
r = await call(account.listAddresses, { userId }); ok(r, "list"); assert.equal(r.body.addresses.length, 4)

// ---------- Wishlist ----------
const mk = (name, extra = {}) => productModel.create({ name, description: `${name} description`, price: 2500, image: [`https://res.cloudinary.com/mycloud/image/upload/v1/${name}.png`], category: "Men", subCategory: "Topwear", sizes: ["S", "M"], bestseller: false, date: Date.now(), ...extra })
const shirt = await mk("Shirt", { stock: { S: 2, M: 10 } })
const tee = await mk("Tee")
const gone = await mk("Gone")
fails(await call(account.toggleWishlist, { userId, body: { productId: "nope" } }), 400, null, "bad id")
fails(await call(account.toggleWishlist, { userId, body: { productId: "aaaaaaaaaaaaaaaaaaaaaaaa" } }), 404, /no longer available/, "unknown product")
r = await call(account.toggleWishlist, { userId, body: { productId: String(shirt._id) } }); ok(r, "save"); assert.equal(r.body.saved, true)
r = await call(account.toggleWishlist, { userId, body: { productId: String(tee._id) } }); ok(r, "save 2")
r = await call(account.toggleWishlist, { userId, body: { productId: String(gone._id) } }); ok(r, "save 3")
assert.deepEqual(r.body.wishlist, [String(gone._id), String(tee._id), String(shirt._id)], "newest first")
r = await call(account.toggleWishlist, { userId, body: { productId: String(tee._id) } }); ok(r, "unsave"); assert.equal(r.body.saved, false)
await productModel.deleteOne({ _id: gone._id })
r = await call(account.getWishlist, { userId }); ok(r, "get wishlist")
assert.deepEqual(r.body.wishlist, [String(shirt._id)], "deleted product dropped")
assert.deepEqual((await userModel.findById(userId)).wishlist, [String(shirt._id)], "and cleaned up in the database")

// ---------- Checkout "save this address" ----------
const v = await userModel.create({ name: "V", email: "v@x.com", password: "h" })
const vId = String(v._id)
const items = [{ productId: String(shirt._id), size: "M", quantity: 2 }]
ok(await call(order.placeOrder, { userId: vId, body: { address, items } }), "order without saving")
assert.equal((await userModel.findById(vId)).addresses.length, 0)
ok(await call(order.placeOrder, { userId: vId, body: { address, items, saveAddress: true } }), "order saving address")
ok(await call(order.placeOrder, { userId: vId, body: { address, items: [{ productId: String(tee._id), size: "S", quantity: 1 }], saveAddress: true } }), "same address again")
assert.equal((await userModel.findById(vId)).addresses.length, 1, "saved once")
ok(await call(order.placeOrder, { userId, body: { address: { ...address, street: "99 Extra" }, items: [{ productId: String(tee._id), size: "S", quantity: 1 }], saveAddress: true } }), "full address book doesn't fail the order")

// ---------- Dashboard numbers ----------
// The orders above: V: 2×2500+350, 2×2500+350, 1×2500+350; Dinu: 1×2500+350
const DAY = 24 * 60 * 60 * 1000
const oldOrder = await orderModel.create({ userId: vId, items: [{ productId: String(tee._id), name: "Tee", price: 1000, image: [], size: "S", quantity: 3 }], address, amount: 3350, deliveryFee: 350, paymentMethod: "COD", payment: false, date: Date.now() - 10 * DAY, status: "Delivered" })
await orderModel.create({ userId: vId, items: [{ productId: String(tee._id), name: "Tee", price: 1000, image: [], size: "S", quantity: 1 }], address, amount: 1350, deliveryFee: 350, paymentMethod: "COD", payment: false, date: Date.now() - 40 * DAY, status: "Delivered" })
await orderModel.create({ userId: vId, items: [{ productId: String(tee._id), name: "Tee", price: 1000, image: [], size: "S", quantity: 5 }], address, amount: 5350, deliveryFee: 350, paymentMethod: "COD", payment: false, date: Date.now(), status: "Cancelled", cancelledBy: "admin" })
await messageModel.create({ name: "A", email: "a@x.com", message: "hello there" })

r = await call(getStats, {}); ok(r, "stats")
const st = r.body
assert.equal(st.periods.today.orders, 4, "today orders (cancelled excluded)")
assert.equal(st.periods.today.sales, 5350 * 2 + 2850 * 2, "today sales")
assert.equal(st.periods.week.orders, 4)
assert.equal(st.periods.month.orders, 5, "month includes 10-day-old order, not 40-day-old")
assert.equal(st.periods.month.sales, 5350 * 2 + 2850 * 2 + 3350)
assert.equal(st.periods.month.itemsSold, 2 + 2 + 1 + 1 + 3)
assert.equal(st.periods.month.averageOrder, Math.round(((5350 * 2 + 2850 * 2 + 3350) / 5) * 100) / 100)
assert.equal(st.cancelledThisMonth, 1)
assert.equal(st.daily.length, 30, "30 days in the chart")
assert.equal(st.daily.at(-1).orders, 4, "today is the last bar")
assert.equal(st.daily.reduce((s, d) => s + d.sales, 0), st.periods.month.sales, "chart adds up to the month")
assert.equal(st.allTime.orders, 6, "all time excludes cancelled")
assert.equal(st.allTime.cashCollected, 3350 + 1350, "cash = delivered only")
assert.equal(st.statusCounts["Order Placed"], 4)
assert.equal(st.statusCounts.Cancelled, 1)
// Tee: 1 + 1 + 3 pieces (the 40-day-old and cancelled orders don't count); Shirt: 2 + 2
assert.equal(st.topProducts[0].name, "Tee"); assert.equal(st.topProducts[0].quantity, 5)
assert.equal(st.topProducts[1].name, "Shirt"); assert.equal(st.topProducts[1].quantity, 4)
assert.equal(st.customers, 2); assert.equal(st.newCustomers, 2)
assert.equal(st.unreadMessages, 1)
assert.equal(st.untrackedProducts, 1, "Tee has no stock entered")
// Shirt: S 2 left (low), M 10-4=6 (fine)
assert.deepEqual(st.lowStock.map((p) => [p.name, p.sizes]), [["Shirt", [{ size: "S", count: 2 }]]])
void oldOrder

// ---------- Sitemap and previews ----------
r = await call(seo.sitemap, {})
assert.equal(r.type_, "application/xml")
assert.ok(r.body.includes("<loc>https://shop.example/</loc>") && r.body.includes("<loc>https://shop.example/collection</loc>"))
assert.ok(r.body.includes(`<loc>https://shop.example/product/${shirt._id}</loc>`), "product in sitemap")
assert.ok(!r.body.includes(String(gone._id)), "deleted product not in sitemap")

await productModel.updateOne({ _id: shirt._id }, { name: 'Linen "Shirt" <b>', description: "Soft linen.\n\nGreat for   Sri Lankan weather. " + "x".repeat(300) })
r = await call(seo.productPreview, { params: { id: String(shirt._id) } })
assert.equal(r.code, 200); assert.equal(r.type_, "html")
assert.ok(r.body.includes('og:title" content="Linen &quot;Shirt&quot; &lt;b&gt; – Rs. 2,500 | Nimora"'), "title escaped with price")
assert.ok(r.body.includes("https://res.cloudinary.com/mycloud/image/upload/c_pad,w_1200,h_630,b_white,f_jpg,q_auto/v1/Shirt.png"), "preview image resized")
assert.ok(r.body.includes(`og:url" content="https://shop.example/product/${shirt._id}"`))
assert.ok(r.body.includes("Soft linen. Great for Sri Lankan weather."), "description cleaned")
assert.ok(!r.body.includes("x".repeat(250)), "description shortened")
assert.ok(r.body.includes('http-equiv="refresh"'), "people are sent on to the real page")
r = await call(seo.productPreview, { params: { id: "not-an-id" } })
assert.equal(r.code, 404); assert.ok(r.body.includes("https://shop.example/og-image.jpg"))
r = await call(seo.productPreview, { params: { id: String(gone._id) } })
assert.equal(r.code, 404)

console.log("ALL ACCOUNT/DASHBOARD/SEO TESTS PASSED")
await mongoose.disconnect(); await rs.stop(); process.exit(0)
