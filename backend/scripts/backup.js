// Saves a full copy of the shop database on this computer.
//
//   npm run backup
//
// Every collection (products, orders, users, coupons, reviews, messages,
// subscribers…) is written to backend/backups/db-<date>/, one file per
// collection, in MongoDB's Extended JSON so IDs and dates come back exactly.
// Restore with: npm run restore -- backups/db-<date>
//
// Needs MONGODB_URI in backend/.env on this computer (the same value as in
// Render). The free Atlas plan has no backups of its own, so run this often
// (e.g. every week, and before any big change).
//
// The backup holds customers' names, addresses, phone numbers and password
// hashes: keep it private. Never commit it (backups/ is git-ignored) or
// share it.

import "dotenv/config"
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import mongoose from "mongoose"
import connectDB from "../config/db.js"

if (!process.env.MONGODB_URI) {
    console.error("MONGODB_URI is missing. Put it in backend/.env on this computer (see the README, Backups).")
    process.exit(1)
}

const { EJSON } = mongoose.mongo.BSON
const here = path.dirname(fileURLToPath(import.meta.url))
const stamp = new Date().toISOString().slice(0, 16).replace("T", "_").replace(":", "-")
const folder = path.join(here, "..", "backups", `db-${stamp}`)

try {
    await connectDB()
    const db = mongoose.connection.db
    const collections = (await db.listCollections({}, { nameOnly: true }).toArray())
        .map((c) => c.name)
        .filter((name) => !name.startsWith("system."))
        .sort()

    fs.mkdirSync(folder, { recursive: true })
    const manifest = { database: db.databaseName, createdAt: new Date().toISOString(), collections: {} }

    for (const name of collections) {
        // One document per line, so large collections never have to fit in memory
        const file = path.join(folder, `${name}.jsonl`)
        const out = fs.createWriteStream(file)
        let count = 0
        for await (const doc of db.collection(name).find({})) {
            if (!out.write(EJSON.stringify(doc, { relaxed: false }) + "\n")) {
                await new Promise((resolve) => out.once("drain", resolve))
            }
            count++
        }
        await new Promise((resolve, reject) => out.end((error) => (error ? reject(error) : resolve())))
        manifest.collections[name] = count
        console.log(`  ${name}: ${count}`)
    }

    fs.writeFileSync(path.join(folder, "manifest.json"), JSON.stringify(manifest, null, 2))
    console.log(`\nBackup saved to ${folder}`)
    console.log("Keep it private: it contains customers' personal details.")
} catch (error) {
    console.error("Backup failed:", error.message)
    process.exitCode = 1
} finally {
    await mongoose.disconnect()
}
