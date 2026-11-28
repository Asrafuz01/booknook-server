require("dotenv").config();

const { MongoClient, ObjectId } = require("mongodb");

const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME || "booknook";

let client = null;
let db = null;

/**
 * Connect to MongoDB (native driver).
 * Reuses the existing client if already connected.
 */
async function connectDB() {
  if (db) return db;
  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI is not set. Add it to .env (see .env.example).");
  }

  client = new MongoClient(MONGODB_URI);
  await client.connect();
  db = client.db(MONGODB_DB_NAME);

  console.log(`[db] Connected to MongoDB: ${MONGODB_DB_NAME}`);
  return db;
}

/**
 * Get the current database instance.
 * Connects first if not yet connected.
 */
async function getDB() {
  if (db) return db;
  return connectDB();
}

/** Parse an id string into ObjectId, or return null if invalid. */
function toObjectId(id) {
  return ObjectId.isValid(id) ? new ObjectId(id) : null;
}

/** Close the connection (used on shutdown / tests). */
async function closeDB() {
  if (client) {
    await client.close();
    client = null;
    db = null;
  }
}

module.exports = { connectDB, getDB, toObjectId, closeDB };
