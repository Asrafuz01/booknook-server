require("dotenv").config();

const { MongoClient, ObjectId } = require("mongodb");

const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME || "booknook";

let client = null;
let db = null;

/**
 * Ensure the unique active-borrow index exists on the first DB connection.
 * index.js also calls this at startup; createIndex is idempotent, so both
 * serverful (Render/Node) and Vercel serverless runs enforce the invariant.
 */
async function ensureBorrowIndex(database) {
  try {
    await database.collection("borrows").createIndex(
      { bookId: 1, userEmail: 1 },
      { unique: true, name: "one_active_borrow_per_book_per_user" }
    );
  } catch (err) {
    // Existing duplicate data can block creation; the route check still guards normal use.
    console.warn("[db] Could not create unique borrow index:", err.message);
  }
}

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
  await ensureBorrowIndex(db);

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
