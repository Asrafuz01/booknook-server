const express = require("express");
const { getDB, toObjectId } = require("../config/db");
const verifyJwt = require("../middleware/verifyJwt");

const router = express.Router();

const BOOK_FIELDS = ["title", "author", "category", "image", "description"];

/** Parse a positive integer (>= 1), or return null. */
function positiveInteger(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const parsed = Number.parseInt(String(value).trim(), 10);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : null;
}

// GET /books — public list, newest first; optional ?limit=<n> and ?email=<addedByEmail>
router.get("/", async (req, res) => {
  try {
    const query = {};
    if (typeof req.query.email === "string" && req.query.email.trim()) {
      query.addedByEmail = req.query.email.trim();
    }

    const db = await getDB();
    let cursor = db.collection("books").find(query).sort({ createdAt: -1 });
    const limit = positiveInteger(req.query.limit);
    if (limit !== null) cursor = cursor.limit(limit);

    const books = await cursor.toArray();
    res.json(books);
  } catch (err) {
    console.error("[books] GET /books failed:", err.message);
    res.status(500).json({ message: "Failed to fetch books." });
  }
});

// GET /books/:id — protected
router.get("/:id", verifyJwt, async (req, res) => {
  try {
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).json({ message: "Invalid book id." });

    const db = await getDB();
    const book = await db.collection("books").findOne({ _id });
    if (!book) return res.status(404).json({ message: "Book not found." });

    res.json(book);
  } catch (err) {
    console.error("[books] GET /books/:id failed:", err.message);
    res.status(500).json({ message: "Failed to fetch book." });
  }
});

// POST /books — protected
router.post("/", verifyJwt, async (req, res) => {
  try {
    const body = req.body || {};
    const missing = BOOK_FIELDS.filter(
      (field) => typeof body[field] !== "string" || !body[field].trim()
    );
    const totalCopies = positiveInteger(body.totalCopies);
    if (totalCopies === null) missing.push("totalCopies");
    if (missing.length > 0) {
      return res
        .status(400)
        .json({ message: `Missing or invalid required fields: ${missing.join(", ")}.` });
    }

    const doc = {
      title: body.title.trim(),
      author: body.author.trim(),
      category: body.category.trim(),
      image: body.image.trim(),
      description: body.description.trim(),
      totalCopies,
      availableCopies: totalCopies,
      addedByName: req.user.name || "",
      addedByEmail: req.user.email,
      createdAt: new Date(),
    };

    const db = await getDB();
    const result = await db.collection("books").insertOne(doc);
    res.status(201).json({ ...doc, _id: result.insertedId });
  } catch (err) {
    console.error("[books] POST /books failed:", err.message);
    res.status(500).json({ message: "Failed to add book." });
  }
});

// PATCH /books/:id — protected, owner-only
router.patch("/:id", verifyJwt, async (req, res) => {
  try {
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).json({ message: "Invalid book id." });

    const db = await getDB();
    const books = db.collection("books");
    const book = await books.findOne({ _id });
    if (!book) return res.status(404).json({ message: "Book not found." });
    if (book.addedByEmail !== req.user.email) {
      return res.status(403).json({ message: "You can only edit your own books." });
    }

    const body = req.body || {};
    const updates = {};
    for (const field of BOOK_FIELDS) {
      if (typeof body[field] === "string" && body[field].trim()) {
        updates[field] = body[field].trim();
      }
    }

    if (body.totalCopies !== undefined) {
      const totalCopies = positiveInteger(body.totalCopies);
      if (totalCopies === null) {
        return res.status(400).json({ message: "totalCopies must be an integer >= 1." });
      }
      updates.totalCopies = totalCopies;
      // Shrinking the shelf must never leave availableCopies below 0 or above totalCopies.
      updates.availableCopies = Math.min(
        Math.max(0, Number(book.availableCopies) || 0),
        totalCopies
      );
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "No valid fields to update." });
    }
    updates.updatedAt = new Date();

    const result = await books.findOneAndUpdate(
      { _id },
      { $set: updates },
      { returnDocument: "after" }
    );
    // MongoDB driver v6 returns the document directly; older drivers return { value }.
    const updated = result && "value" in result ? result.value : result;
    if (!updated) return res.status(404).json({ message: "Book not found." });
    res.json(updated);
  } catch (err) {
    console.error("[books] PATCH /books/:id failed:", err.message);
    res.status(500).json({ message: "Failed to update book." });
  }
});

// DELETE /books/:id — protected, owner-only
router.delete("/:id", verifyJwt, async (req, res) => {
  try {
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).json({ message: "Invalid book id." });

    const db = await getDB();
    const books = db.collection("books");
    const book = await books.findOne({ _id });
    if (!book) return res.status(404).json({ message: "Book not found." });
    if (book.addedByEmail !== req.user.email) {
      return res.status(403).json({ message: "You can only delete your own books." });
    }

    const result = await books.deleteOne({ _id });
    if (result.deletedCount === 0) return res.status(404).json({ message: "Book not found." });

    res.json({ message: "Book deleted." });
  } catch (err) {
    console.error("[books] DELETE /books/:id failed:", err.message);
    res.status(500).json({ message: "Failed to delete book." });
  }
});

module.exports = router;
