require("dotenv").config();

const { MongoClient, ObjectId } = require("mongodb");

const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME || "booknookdb";

let client = null;
let db = null;
// Cache the in-flight connection promise so concurrent serverless invocations
// on the same instance never create multiple MongoClients or lose errors.
let connecting = null;

/**
 * Ensure the unique active-borrow index exists on the first DB connection.
 * index.js also calls this at startup; createIndex is idempotent.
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
 * Connect to MongoDB, reusing both the connected client and the in-flight
 * promise. A failed attempt is cleared so the next request can retry instead
 * of forever returning the same rejected promise.
 */
async function connectDB() {
  if (db) return db;
  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI is not set. Add it to the Vercel/Render environment.");
  }

  if (!connecting) {
    connecting = (async () => {
      const mongoClient = new MongoClient(MONGODB_URI);
      await mongoClient.connect();
      const database = mongoClient.db(MONGODB_DB_NAME);
      await ensureBorrowIndex(database);
      return { mongoClient, database };
    })();
  }

  try {
    const result = await connecting;
    if (!db) {
      client = result.mongoClient;
      db = result.database;
      console.log(`[db] Connected to MongoDB: ${MONGODB_DB_NAME}`);
    }
    return db;
  } catch (err) {
    connecting = null; // allow a clean retry after a transient failure
    throw err;
  }
}

/** Get the current database instance, connecting lazily if needed. */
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
  if (connecting) {
    try {
      const result = await connecting;
      await result.mongoClient.close();
    } catch {
      // close is best-effort
    }
  } else if (client) {
    await client.close();
  }
  client = null;
  db = null;
  connecting = null;
}

module.exports = { connectDB, getDB, toObjectId, closeDB };
