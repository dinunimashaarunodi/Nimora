// Run: npm test (from the backend folder)
// Backup and restore scripts: a full round trip between two test databases.

import { execFileSync } from "node:child_process"
import { createRequire } from "node:module"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import assert from "node:assert/strict"
const backend = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const require = createRequire(backend + "/package.json")
const { MongoMemoryServer } = require("mongodb-memory-server")
const mongoose = require("mongoose")
const a = await MongoMemoryServer.create(), b = await MongoMemoryServer.create()
const uriA = a.getUri().replace(/\/$/, ""), uriB = b.getUri().replace(/\/$/, "")
const run = (uri, script, args = []) => execFileSync(process.execPath, [`scripts/${script}`, ...args], { cwd: backend, env: { ...process.env, MONGODB_URI: uri }, encoding: "utf8" })
const conn = await mongoose.createConnection(uriA + "/e-commerce").asPromise()
const oid = new mongoose.Types.ObjectId()
await conn.collection("products").insertMany([{ _id: oid, name: "Dress", price: 4500.5, stock: { S: 3 }, date: Date.now() }, { name: "Bag", price: 2000, date: Date.now() }])
await conn.collection("orders").insertOne({ userId: String(oid), amount: 4850.5, createdAt: new Date("2026-12-01T10:00:00Z"), items: [{ productId: String(oid), quantity: 1 }] })
await conn.collection("users").insertOne({ name: "A", email: "a@b.lk", tokenVersion: 2, createdAt: new Date() })
console.log(run(uriA, "backup.js"))
const backupsDir = path.join(backend, "backups")
const folder = fs.readdirSync(backupsDir).filter((d) => d.startsWith("db-")).sort().pop()
const full = path.join(backupsDir, folder)
let out = run(uriB, "restore.js", [full]); assert.match(out, /Dry run/); console.log(out)
out = run(uriB, "restore.js", [full, "--yes"]); console.log(out)
const connB = await mongoose.createConnection(uriB + "/e-commerce").asPromise()
const dress = await connB.collection("products").findOne({ name: "Dress" })
assert.ok(dress._id instanceof mongoose.Types.ObjectId && dress._id.equals(oid), "ObjectId kept")
assert.equal(dress.price, 4500.5)
const ord = await connB.collection("orders").findOne({})
assert.ok(ord.createdAt instanceof Date && ord.createdAt.toISOString() === "2026-12-01T10:00:00.000Z", "Date kept")
assert.equal(await connB.collection("products").countDocuments(), 2)
// restoring again without --replace is refused; with --replace it is clean
let refused = false
try { run(uriB, "restore.js", [full, "--yes"]) } catch (e) { refused = /already have data/.test(e.stderr + e.stdout) }
assert.ok(refused, "refuses to restore over existing data")
run(uriB, "restore.js", [full, "--yes", "--replace"])
assert.equal(await connB.collection("products").countDocuments(), 2, "replace: no duplicates")
await conn.close(); await connB.close(); await a.stop(); await b.stop()
fs.rmSync(full, { recursive: true, force: true })
console.log("BACKUP ROUND TRIP PASSED")
