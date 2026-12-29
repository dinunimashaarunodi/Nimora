// Run: npm test (from the backend folder)
import assert from "node:assert/strict"
import { pathToFileURL, fileURLToPath } from "node:url"
// The backend folder (this file is in backend/tests)
const root = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "")
const imp = (p) => import(pathToFileURL(`${root}/${p}`).href)
process.env.CLOUDINARY_NAME = "mycloud"
const { v2: cloudinary } = await imp("node_modules/cloudinary/cloudinary.js")
await imp("config/db.js")
const orderModel = (await imp("models/orderModel.js")).default
const productModel = (await imp("models/productModel.js")).default
const { publicIdFromUrl, deleteUnusedImages } = await imp("utils/productImages.js")
const product = await imp("controllers/productController.js")

const u = (id) => `https://res.cloudinary.com/mycloud/image/upload/v1712345678/${id}.png`
assert.equal(publicIdFromUrl(u("abc123")), "abc123")
assert.equal(publicIdFromUrl("https://res.cloudinary.com/mycloud/image/upload/folder/x%20y.jpg"), "folder/x y")
assert.equal(publicIdFromUrl("https://res.cloudinary.com/othercloud/image/upload/v1/abc.png"), null)
assert.equal(publicIdFromUrl("https://evil.com/mycloud/image/upload/v1/abc.png"), null)
assert.equal(publicIdFromUrl("not a url"), null)

let deleted = [], orderFilter
cloudinary.api.delete_resources = async (ids) => { assert.ok(ids.length <= 100); deleted.push(...ids) }
orderModel.find = async (filter) => { orderFilter = filter; return [{ items: [{ image: [u("kept")] }, { image: undefined }] }] }

const urls = [u("a"), u("kept"), u("a"), "https://example.com/x.png", ...Array.from({ length: 150 }, (_, i) => u(`bulk${i}`))]
const n = await deleteUnusedImages(urls)
assert.equal(n, 151)
assert.ok(deleted.includes("a") && !deleted.includes("kept"))
assert.ok(orderFilter["items.image"].$in.length === 153)
assert.equal(await deleteUnusedImages([]), 0)

// removeProduct deletes images; a Cloudinary failure doesn't fail the request
const call = async (fn, body) => { const res = { code: 200, status(c) { this.code = c; return this }, set(h, v) { this.headers = { ...this.headers, ...(typeof h === "string" ? { [h]: v } : h) }; return this },  vary() { return this }, json(b) { this.body = b; return this } }; await fn({ body }, res); return res }
productModel.findByIdAndDelete = async () => ({ image: [u("p1"), u("p2")] })
const reviewModel = (await imp("models/reviewModel.js")).default
let reviewsDeletedFor = null
reviewModel.deleteMany = async (filter) => { reviewsDeletedFor = filter.productId }
deleted = []
let r = await call(product.removeProduct, { id: "aaaaaaaaaaaaaaaaaaaaaaaa" })
assert.equal(r.code, 200); assert.deepEqual(deleted, ["p1", "p2"])
assert.equal(reviewsDeletedFor, "aaaaaaaaaaaaaaaaaaaaaaaa", "reviews deleted with the product")
cloudinary.api.delete_resources = async () => { throw new Error("cloudinary down") }
const origErr = console.error; console.error = () => {}
r = await call(product.removeProduct, { id: "aaaaaaaaaaaaaaaaaaaaaaaa" })
console.error = origErr
assert.equal(r.code, 200)
productModel.findByIdAndDelete = async () => null
assert.equal((await call(product.removeProduct, { id: "aaaaaaaaaaaaaaaaaaaaaaaa" })).code, 404)
console.log("IMAGE TESTS PASSED")
