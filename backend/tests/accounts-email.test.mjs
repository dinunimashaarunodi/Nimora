// Run: npm test (from the backend folder)
// Integration tests: accounts (verify, reset, session invalidation), order
// emails, newsletter and contact, against a real in-memory MongoDB.
// Brevo is faked by replacing global fetch.

import assert from "node:assert/strict"
import path from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL, fileURLToPath } from "node:url"

const require = createRequire(import.meta.url)
const { MongoMemoryReplSet } = require("mongodb-memory-server")

// The backend folder (this file is in backend/tests)
const root = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "")
const imp = (p) => import(pathToFileURL(path.join(root, p)).href)

process.env.JWT_SECRET = "s".repeat(48)
process.env.ADMIN_EMAIL = "admin@x.com"
process.env.ADMIN_PASSWORD = "adminpw"
process.env.STORE_URL = "https://shop.example/"
process.env.ORDER_NOTIFY_EMAIL = "owner@shop.example"

const mongoose = (await imp("node_modules/mongoose/index.js")).default
const jwt = (await imp("node_modules/jsonwebtoken/index.js")).default
await imp("config/db.js")
const userModel = (await imp("models/userModel.js")).default
const productModel = (await imp("models/productModel.js")).default
const orderModel = (await imp("models/orderModel.js")).default
const subscriberModel = (await imp("models/subscriberModel.js")).default
const messageModel = (await imp("models/messageModel.js")).default
const user = await imp("controllers/userController.js")
const order = await imp("controllers/orderController.js")
const inbox = await imp("controllers/inboxController.js")
const authUser = (await imp("middleware/auth.js")).default
const tpl = await imp("utils/emailTemplates.js")

const rs = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
await mongoose.connect(rs.getUri(), { dbName: "test" })
await Promise.all([userModel, subscriberModel, messageModel].map((m) => m.init()))

// ---- fake Brevo ----
const sent = []
let brevoStatus = 201
const realFetch = globalThis.fetch
globalThis.fetch = async (url, opts) => {
  if (String(url).startsWith("https://api.brevo.com/")) {
    const body = JSON.parse(opts.body)
    assert.equal(opts.headers["api-key"], process.env.BREVO_API_KEY)
    sent.push(body)
    return new Response(brevoStatus < 300 ? '{"messageId":"x"}' : '{"message":"bad"}', { status: brevoStatus })
  }
  return realFetch(url, opts)
}
const flush = () => new Promise((r) => setTimeout(r, 150))
const lastTo = (to) => [...sent].reverse().find((m) => m.to[0].email === to)
const linkSecret = (mail) => (mail.textContent.match(/token=([a-f0-9]{64})/) || [])[1]

const call = async (fn, req) => {
  const res = { code: 200, body: null, status(c) { this.code = c; return this }, set(h, v) { this.headers = { ...this.headers, ...(typeof h === "string" ? { [h]: v } : h) }; return this },  vary() { return this }, json(b) { this.body = b; return this } }
  await fn({ body: {}, headers: {}, ...req }, res)
  return res
}
const ok = (res, msg) => assert.equal(res.code, 200, `${msg}: ${res.code} ${JSON.stringify(res.body)}`)
const fails = (res, code, re, msg) => {
  assert.equal(res.code, code, `${msg}: expected ${code}, got ${res.code} ${JSON.stringify(res.body)}`)
  if (re) assert.match(res.body.message, re, msg)
}
// Runs authUser; returns the status code it answered with, or "next"
const auth = async (token) => {
  let passed = false
  const r = await call(async (req, res) => authUser(req, res, () => { passed = true }), { headers: { token } })
  return passed ? "next" : r.code
}

// ---------- Email off: nothing breaks ----------
delete process.env.BREVO_API_KEY; delete process.env.MAIL_FROM
let r = await call(user.registerUser, { body: { name: "Off", email: "off@x.com", password: "password1" } })
ok(r, "register with email off")
await flush()
assert.equal(sent.length, 0, "no email sent when off")

process.env.BREVO_API_KEY = "test-key"
process.env.MAIL_FROM = "shop@gmail.com"

// ---------- Register → verification email ----------
r = await call(user.registerUser, { body: { name: "Dinu <b>", email: "Dinu@Example.com", password: "password1" } })
ok(r, "register")
const token1 = r.body.token
await flush()
let mail = lastTo("dinu@example.com")
assert.ok(mail, "verification email sent")
assert.equal(mail.sender.email, "shop@gmail.com")
assert.match(mail.subject, /Confirm your email/)
assert.ok(mail.textContent.includes("https://shop.example/verify-email?token="), "link uses STORE_URL without double slash")
assert.ok(!mail.htmlContent.includes("<b>"), "name escaped in HTML")
const verifySecret = linkSecret(mail)
let u = await userModel.findOne({ email: "dinu@example.com" })
assert.equal(u.emailVerified, false)
assert.notEqual(u.emailVerifyTokenHash, verifySecret, "only hash stored")
const userId = String(u._id)

// profile
r = await call(user.getProfile, { userId })
ok(r, "me"); assert.deepEqual(r.body.user, { name: "Dinu <b>", email: "dinu@example.com", emailVerified: false })

// resend too soon
fails(await call(user.resendVerification, { userId }), 429, /wait a minute/, "resend throttled")

// verify
fails(await call(user.verifyEmail, { body: { token: "a".repeat(64) } }), 400, /invalid or has expired/, "wrong verify token")
fails(await call(user.verifyEmail, { body: { token: { $ne: null } } }), 400, /invalid/, "object token")
ok(await call(user.verifyEmail, { body: { token: verifySecret } }), "verify")
u = await userModel.findById(userId)
assert.equal(u.emailVerified, true); assert.equal(u.emailVerifyTokenHash, undefined)
fails(await call(user.verifyEmail, { body: { token: verifySecret } }), 400, /invalid/, "verify link single use")
r = await call(user.resendVerification, { userId }); ok(r, "resend when verified"); assert.match(r.body.message, /already confirmed/)

// expired verify link
await userModel.updateOne({ _id: userId }, { emailVerified: false, emailVerifySentAt: new Date(0) })
ok(await call(user.resendVerification, { userId }), "resend after a minute")
await flush()
const secret2 = linkSecret(lastTo("dinu@example.com"))
await userModel.updateOne({ _id: userId }, { emailVerifyExpires: new Date(Date.now() - 1000) })
fails(await call(user.verifyEmail, { body: { token: secret2 } }), 400, /expired/, "expired verify")

// ---------- Forgot / reset password ----------
const before = sent.length
r = await call(user.forgotPassword, { body: { email: "nobody@x.com" } })
ok(r, "forgot unknown"); const genericMsg = r.body.message
r = await call(user.forgotPassword, { body: { email: "DINU@example.com" } })
ok(r, "forgot known"); assert.equal(r.body.message, genericMsg, "same answer for known/unknown")
await flush()
assert.equal(sent.length, before + 1, "only one email (for the real account)")
mail = lastTo("dinu@example.com")
assert.match(mail.subject, /Reset your Nimora password/)
const resetSecret = linkSecret(mail)
assert.ok(mail.textContent.includes("https://shop.example/reset-password?token="))
// second request within a minute: no new email, old link still valid
ok(await call(user.forgotPassword, { body: { email: "dinu@example.com" } }), "forgot again")
await flush()
assert.equal(sent.length, before + 1, "throttled per account")

assert.equal(await auth(token1), "next", "old session works before reset")
fails(await call(user.resetPassword, { body: { token: resetSecret, password: "short" } }), 400, /at least 8/, "short password")
fails(await call(user.resetPassword, { body: { token: "b".repeat(64), password: "newpassword" } }), 400, /invalid or has expired/, "wrong reset token")
r = await call(user.resetPassword, { body: { token: resetSecret, password: "newpassword" } })
ok(r, "reset"); const token2 = r.body.token
await flush()
assert.match(lastTo("dinu@example.com").subject, /password was changed/)
u = await userModel.findById(userId)
assert.equal(u.emailVerified, true, "reset confirms email")
assert.equal(u.resetTokenHash, undefined)
fails(await call(user.resetPassword, { body: { token: resetSecret, password: "another1" } }), 400, /invalid/, "reset link single use")
assert.equal(await auth(token1), 401, "old session logged out after reset")
assert.equal(await auth(token2), "next", "new session works")
fails(await call(user.loginUser, { body: { email: "dinu@example.com", password: "password1" } }), 401, null, "old password refused")
ok(await call(user.loginUser, { body: { email: "dinu@example.com", password: "newpassword" } }), "new password works")

// expired reset link
await userModel.updateOne({ _id: userId }, { resetSentAt: new Date(0) })
ok(await call(user.forgotPassword, { body: { email: "dinu@example.com" } }), "forgot later")
await flush()
const resetSecret2 = linkSecret(lastTo("dinu@example.com"))
await userModel.updateOne({ _id: userId }, { resetTokenExpires: new Date(Date.now() - 1000) })
fails(await call(user.resetPassword, { body: { token: resetSecret2, password: "newpassword2" } }), 400, /expired/, "expired reset")

// auth edge cases
assert.equal(await auth(undefined), 401)
assert.equal(await auth(jwt.sign({ id: "not-an-id" }, process.env.JWT_SECRET)), 401, "bad id in token")
assert.equal(await auth(jwt.sign({ id: "aaaaaaaaaaaaaaaaaaaaaaaa" }, process.env.JWT_SECRET)), 401, "deleted user")
assert.equal(await auth(jwt.sign({ role: "admin" }, process.env.JWT_SECRET)), 401, "admin token not a user")

// Brevo failing doesn't break anything
brevoStatus = 401
await userModel.updateOne({ _id: userId }, { resetSentAt: new Date(0) })
ok(await call(user.forgotPassword, { body: { email: "dinu@example.com" } }), "forgot while Brevo fails")
brevoStatus = 201

// ---------- Order emails ----------
const shirt = await productModel.create({ name: "Linen <Shirt>", description: "d", price: 2500, image: ["https://res.cloudinary.com/t/a.png"], category: "Men", subCategory: "Topwear", sizes: ["M"], bestseller: false, date: Date.now(), stock: { M: 5 } })
const address = { firstName: "Dinu", lastName: "N", email: "buyer@x.com", street: "1 Main St", city: "Matara", state: "Matara", zipcode: "81000", country: "Sri Lanka", phone: "0764801658" }
r = await call(order.placeOrder, { userId, body: { address, items: [{ productId: String(shirt._id), size: "M", quantity: 2 }] } })
ok(r, "place order")
const orderId = String(r.body.orderId)
const no = tpl.orderNumber(await orderModel.findById(orderId))
assert.match(no, /^NIM-\d{4,}$/, "readable number in emails")
await flush()
mail = lastTo("buyer@x.com")
assert.match(mail.subject, new RegExp(`Order ${no} received`))
assert.ok(mail.textContent.includes("Rs. 5,350.00"), "total in email")
assert.ok(mail.textContent.includes(`https://shop.example/orders/${orderId}`))
assert.ok(mail.htmlContent.includes("Linen &lt;Shirt&gt;"), "product name escaped")
mail = lastTo("owner@shop.example")
assert.match(mail.subject, new RegExp(`New order ${no}`))

let count = sent.length
ok(await call(order.updateStatus, { body: { orderId, status: "Packing" } }), "packing")
await flush(); assert.equal(sent.length, count, "no email for Packing")
ok(await call(order.updateStatus, { body: { orderId, status: "Shipped" } }), "shipped")
await flush(); assert.match(lastTo("buyer@x.com").subject, /: Shipped/)
count = sent.length
ok(await call(order.updateStatus, { body: { orderId, status: "Shipped" } }), "shipped again")
await flush(); assert.equal(sent.length, count, "no email when status unchanged")
ok(await call(order.updateStatus, { body: { orderId, status: "Cancelled" } }), "admin cancel")
await flush(); mail = lastTo("buyer@x.com")
assert.match(mail.subject, /: Cancelled/); assert.match(mail.textContent, /cancelled by Nimora/)

r = await call(order.placeOrder, { userId, body: { address, items: [{ productId: String(shirt._id), size: "M", quantity: 1 }] } })
ok(r, "place order 2")
ok(await call(order.cancelOrder, { userId, body: { orderId: String(r.body.orderId) } }), "customer cancel")
await flush()
assert.match(lastTo("buyer@x.com").textContent, /As you asked/)
assert.match(lastTo("owner@shop.example").subject, /cancelled by the customer/)

// ---------- Newsletter ----------
r = await call(inbox.subscribe, { body: { email: "Fan@X.com" } }); ok(r, "subscribe")
const thanks = r.body.message
r = await call(inbox.subscribe, { body: { email: "fan@x.com" } }); ok(r, "subscribe twice"); assert.equal(r.body.message, thanks)
ok(await call(inbox.subscribe, { body: { email: "bot@x.com", website: "spam.com" } }), "bot subscribe looks ok")
fails(await call(inbox.subscribe, { body: { email: "nope" } }), 400, /valid email/, "bad email")
fails(await call(inbox.subscribe, { body: { email: { $gt: "" } } }), 400, null, "object email")
r = await call(inbox.listSubscribers, {}); ok(r, "list subs")
assert.deepEqual(r.body.subscribers.map((s) => s.email), ["fan@x.com"]); assert.equal(r.body.total, 1)
ok(await call(inbox.removeSubscriber, { body: { id: String(r.body.subscribers[0]._id) } }), "remove sub")
fails(await call(inbox.removeSubscriber, { body: { id: String(r.body.subscribers[0]._id) } }), 404, null, "remove twice")

// ---------- Contact ----------
count = sent.length
r = await call(inbox.sendMessage, { body: { name: "Asha", email: "asha@x.com", phone: "077 123 4567", message: "Do you have this in XL? <script>" } })
ok(r, "contact")
await flush()
mail = lastTo("owner@shop.example")
assert.match(mail.subject, /New message from Asha/)
assert.equal(mail.replyTo.email, "asha@x.com", "reply goes to customer")
assert.ok(!mail.htmlContent.includes("<script>"), "message escaped")
ok(await call(inbox.sendMessage, { body: { name: "Bot", email: "b@x.com", message: "buy stuff", website: "x" } }), "bot contact")
fails(await call(inbox.sendMessage, { body: { name: "A", email: "a@x.com", message: "hi" } }), 400, /a little more/, "too short")
fails(await call(inbox.sendMessage, { body: { name: "A", email: "a@x.com", message: "hello there", phone: "abc" } }), 400, /phone/, "bad phone")
fails(await call(inbox.sendMessage, { body: { name: "A", email: "a@x.com", message: "x".repeat(3001) } }), 400, /at most 3000/, "too long")
ok(await call(inbox.sendMessage, { body: { name: "B", email: "b@x.com", message: "No phone given", phone: "" } }), "empty phone ok")
r = await call(inbox.listMessages, {}); ok(r, "list messages")
assert.equal(r.body.messages.length, 2, "bot message not saved"); assert.equal(r.body.unread, 2)
const msgId = String(r.body.messages.find((m) => m.name === "Asha")._id)
ok(await call(inbox.markMessage, { body: { id: msgId, read: true } }), "mark read")
fails(await call(inbox.markMessage, { body: { id: msgId, read: "yes" } }), 400, null, "read must be boolean")
r = await call(inbox.listMessages, {}); assert.equal(r.body.unread, 1)
ok(await call(inbox.removeMessage, { body: { id: msgId } }), "delete message")
assert.equal(await messageModel.countDocuments(), 1)

// owner email unset: contact still saved, no email
delete process.env.ORDER_NOTIFY_EMAIL
count = sent.length
ok(await call(inbox.sendMessage, { body: { name: "C", email: "c@x.com", message: "Saved without email" } }), "contact without owner email")
await flush(); assert.equal(sent.length, count)

// ---------- Outbox: retries, giving up, daily limits (R18, R4) ----------
const mailer = await imp("utils/mailer.js")
const emailModel = (await imp("models/emailModel.js")).default
const outboxFor = (to) => emailModel.findOne({ to }).sort({ createdAt: -1 })
const makeDue = (to) => emailModel.updateMany({ to, status: "pending" }, { $set: { nextAttemptAt: new Date(Date.now() - 1000) } })

// Every email sent so far was saved and marked sent
assert.ok(await emailModel.countDocuments({ status: "sent" }) >= 10, "sent emails recorded")
assert.equal(await emailModel.countDocuments({ status: mongoose.trusted({ $ne: "sent" }) }), 0)

// Brevo down: saved as pending with a retry time, then sent by the worker
brevoStatus = 500
await mailer.queueEmail({ kind: "order", to: "retry@x.com", subject: "Retry me", text: "t", html: "<p>t</p>" })
let ob = await outboxFor("retry@x.com")
assert.equal(ob.status, "pending"); assert.equal(ob.attempts, 1)
assert.ok(ob.nextAttemptAt > new Date(Date.now() + 50 * 1000), "first retry in about a minute")
assert.match(ob.lastError, /HTTP 500/)
assert.equal(await mailer.processOutbox(), 0, "not due yet")
brevoStatus = 201
await makeDue("retry@x.com")
count = sent.length
assert.equal(await mailer.processOutbox(), 1)
ob = await outboxFor("retry@x.com")
assert.equal(ob.status, "sent"); assert.equal(ob.attempts, 2); assert.ok(ob.sentAt)
assert.equal(sent.length, count + 1, "retry delivered once")
assert.equal(await mailer.processOutbox(), 0, "nothing left")

// Brevo refuses the address (400): given up at once, no retries
brevoStatus = 400
await mailer.queueEmail({ kind: "order", to: "bad@x.com", subject: "Bad", text: "t" })
ob = await outboxFor("bad@x.com")
assert.equal(ob.status, "failed"); assert.ok(ob.failedAt)

// Keeps failing: gives up after 6 tries
brevoStatus = 503
await mailer.queueEmail({ kind: "order", to: "down@x.com", subject: "Down", text: "t" })
for (let i = 0; i < 6; i++) { await makeDue("down@x.com"); await mailer.processOutbox() }
ob = await outboxFor("down@x.com")
assert.equal(ob.status, "failed"); assert.equal(ob.attempts, 6, "6 tries in total")

// Server stopped in the middle of a send: the worker picks it up again
brevoStatus = 201
await emailModel.create({ to: "stuck@x.com", subject: "Stuck", text: "t", status: "sending", lockedUntil: new Date(Date.now() - 1000) })
assert.equal(await mailer.processOutbox(), 1)
assert.equal((await outboxFor("stuck@x.com")).status, "sent")

// Hidden bot field filled in: refused, no account made
fails(await call(user.registerUser, { body: { name: "Bot", email: "bot@x.com", password: "password1", website: "http://spam" } }), 400, /Sign-up failed/, "honeypot")
assert.equal(await userModel.countDocuments({ email: "bot@x.com" }), 0)

// Daily limit on sign-up emails: accounts are still created, emails skipped
const verifiesToday = await emailModel.countDocuments({ kind: "verify" })
process.env.VERIFY_EMAILS_PER_DAY = String(verifiesToday + 1)
ok(await call(user.registerUser, { body: { name: "Lim One", email: "lim1@x.com", password: "password1" } }), "under limit")
ok(await call(user.registerUser, { body: { name: "Lim Two", email: "lim2@x.com", password: "password1" } }), "over limit: account still made")
await flush()
assert.ok(lastTo("lim1@x.com"), "first verification sent")
assert.equal(lastTo("lim2@x.com"), undefined, "second skipped: daily limit")
// Order and password emails are never limited
await call(user.forgotPassword, { body: { email: "lim2@x.com" } })
await flush()
assert.ok(lastTo("lim2@x.com"), "reset email still sent over the verify limit")
delete process.env.VERIFY_EMAILS_PER_DAY

console.log(`ALL ACCOUNT/EMAIL/INBOX TESTS PASSED (${sent.length} emails captured)`)
await mongoose.disconnect(); await rs.stop(); process.exit(0)
