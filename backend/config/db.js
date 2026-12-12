import mongoose from "mongoose"

// Neutralise query operators smuggled in through request data, e.g. an
// "email" of { "$ne": null }. Code that needs an operator on purpose must wrap
// it: { _id: mongoose.trusted({ $in: ids }) }
mongoose.set("sanitizeFilter", true)

const connectDB = async () => {
    mongoose.connection.on('connected', () => {
        console.log("Database connected")
    })
    await mongoose.connect(`${process.env.MONGODB_URI}/e-commerce`)
}

export default connectDB
