// All-or-nothing database work (R16).
//
// Everything `work(session)` does with that session is kept only if all of it
// succeeds. If anything throws, or the server stops halfway (a crash, a
// restart, the free plan going to sleep), MongoDB throws all of it away, so
// stock, discount-code uses and orders can't get out of step.
//
// MongoDB runs `work` again by itself when two transactions change the same
// document at once (a "write conflict"), so `work` must be safe to repeat:
// reset anything it sets outside itself at its start.
//
// Needs a replica set: MongoDB Atlas (every plan) and the tests
// (MongoMemoryReplSet) both are.
import mongoose from "mongoose"

export const runTransaction = (work) => mongoose.connection.transaction(work)
