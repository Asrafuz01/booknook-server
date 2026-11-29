require("dotenv").config();

const express = require("express");
const cors = require("cors");

const { connectDB, getDB } = require("./config/db");
const booksRouter = require("./routes/books.routes");
const borrowsRouter = require("./routes/borrows.routes");

const app = express();
const PORT = process.env.PORT || 5000;

// CORS: comma-separated CLIENT_URL values plus common local dev origins.
// Supports a deployed Vercel origin alongside localhost without code changes.
const allowedOrigins = new Set(
  (process.env.CLIENT_URL || "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
    .concat([
      "https://booknook-client-roan-nine.vercel.app",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
    ])
);

const corsOptions = {
  origin(origin, callback) {
    // Allow non-browser clients, configured origins, and Vercel preview URLs.
    if (!origin || allowedOrigins.has(origin) || origin.endsWith(".vercel.app")) {
      return callback(null, true);
    }
    callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  credentials: true,
  allowedHeaders: ["Authorization", "Content-Type", "Accept"],
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  optionsSuccessStatus: 204,
};

// Apply CORS to every request and explicitly answer OPTIONS preflights with 204
// before any route handler or the 404 fallback can run.
app.use(cors(corsOptions));
// Use a regex instead of "*" — Express 5 (and stricter path parsers) reject
// the bare "*" wildcard with a PathError.
app.options(/.*/, cors(corsOptions));

app.use(express.json());

// Health check
app.get("/", (req, res) => {
  res.json({ status: "ok", service: "booknook-server" });
});

// Routers — exactly 8 endpoints
app.use("/books", booksRouter);
app.use("/borrows", borrowsRouter);

// 404
app.use((req, res) => {
  res.status(404).json({ message: "Route not found." });
});

// Error handler
app.use((err, req, res, next) => {
  console.error("[error]", err.message);
  res.status(500).json({ message: "Internal server error." });
});

/** Database-backed guard for Challenge 1: one active borrow per book per user. */
async function ensureIndexes() {
  const db = await getDB();
  try {
    await db.collection("borrows").createIndex(
      { bookId: 1, userEmail: 1 },
      { unique: true, name: "one_active_borrow_per_book_per_user" }
    );
  } catch (err) {
    // Existing duplicate data can block index creation; the route check still guards normal use.
    console.warn("[db] Could not create unique borrow index:", err.message);
  }
}

async function start() {
  try {
    await connectDB();
    await ensureIndexes();
    app.listen(PORT, () => {
      console.log(`[server] BookNook API listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("[server] Failed to start:", err.message);
    process.exit(1);
  }
}

// Export the Express app for serverless/Vercel entrypoints. When run directly
// (`node index.js`, `npm start`, Render), still connect and listen as before.
module.exports = app;

if (require.main === module) {
  start();
}
