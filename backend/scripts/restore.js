// Puts a backup made by `npm run backup` back into the database.
//
//   npm run restore -- backups/db-<date>                     -> dry run: shows what it would do
//   npm run restore -- backups/db-<date> --yes               -> restores into an EMPTY database
//   npm run restore -- backups/db-<date> --yes --replace     -> deletes what is there first
//
// The database is the one in MONGODB_URI (backend/.env). To test a backup
// safely, point MONGODB_URI at a new, empty Atlas cluster first.
//
// --replace deletes the current data of every collection in the backup
// before restoring it. Make a fresh backup before using it.

import "dotenv/config"
import fs from "fs"
import path from "path"
import readline from "readline"
import mongoose from "mongoose"
import connectDB from "../config/db.js"

const args = process.argv.slice(2)
const folder = args.find((a) => !a.startsWith("--"))
const really = args.includes("--yes")
const replace = args.includes("--replace")

if (!process.env.MONGODB_URI) {
    console.error("MONGODB_URI is missing. Put it in backend/.env on this computer.")
    process.exit(1)
}
if (!folder || !fs.existsSync(path.join(folder, "manifest.json"))) {
    console.error("Give the backup folder, e.g.: npm run restore -- backups/db-2026-12-29_10-30")
    process.exit(1)
}

const { EJSON } = mongoose.mongo.BSON
const manifest = JSON.parse(fs.readFileSync(path.join(folder, "manifest.json"), "utf8"))
const BATCH = 500

try {
    await connectDB()
    const db = mongoose.connection.db

    console.log(`Backup from ${manifest.createdAt} -> database "${db.databaseName}"\n`)
    let notEmpty = []
    for (const [name, count] of Object.entries(manifest.collections)) {
        const current = await db.collection(name).estimatedDocumentCount()
        if (current > 0) notEmpty.push(name)
        console.log(`  ${name}: ${count} in backup, ${current} now`)
    }

    if (!really) {
        console.log("\nDry run: nothing changed. Add --yes to restore.")
    } else if (notEmpty.length > 0 && !replace) {
        console.error(`\nNot restored: ${notEmpty.join(", ")} already have data.`)
        console.error("Use an empty database, or add --replace to delete the current data first.")
        process.exitCode = 1
    } else {
        for (const name of Object.keys(manifest.collections)) {
            const collection = db.collection(name)
            if (replace) await collection.deleteMany({})
            const lines = readline.createInterface({ input: fs.createReadStream(path.join(folder, `${name}.jsonl`)) })
            let batch = []
            let restored = 0
            for await (const line of lines) {
                if (!line.trim()) continue
                batch.push(EJSON.parse(line, { relaxed: false }))
                if (batch.length === BATCH) {
                    await collection.insertMany(batch, { ordered: false })
                    restored += batch.length
                    batch = []
                }
            }
            if (batch.length) {
                await collection.insertMany(batch, { ordered: false })
                restored += batch.length
            }
            console.log(`  restored ${name}: ${restored}`)
        }
        console.log("\nDone. Restart the backend on Render so it rebuilds its indexes.")
    }
} catch (error) {
    console.error("Restore failed:", error.message)
    process.exitCode = 1
} finally {
    await mongoose.disconnect()
}
