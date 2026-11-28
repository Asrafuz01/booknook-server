const express = require("express");
const { getDB, toObjectId } = require("../config/db");
const verifyJwt = require("../middleware/verifyJwt");

const router = express.Router();

// POST /borrows — protected: borrow a book (atomic availability decrement)
router.post("/", verifyJwt, async (req, res) => {
  try {
    const { bookId, bookTitle, bookImage, userName, returnDate } = req.body || {};
    const userEmail = req.user.email;

    // Challenge 1 — no double borrow: one active record per book per user.
    const db = await getDB();
    const books = db.collection("books");
    const borrows = db.collection("borrows");

    const existing = await borrows.findOne({ bookId: String(bookId), userEmail });
    if (existing) {
      return res.status(400).json({ message: "You have already borrowed this book." });
    }

    // Challenge 2 — atomic decrement: only a book with availableCopies > 0 matches.
    const _id = toObjectId(bookId);
    if (!_id) {
      return res.status(400).json({ message: "This book is currently not available." });
    }
    let decremented = false;
    const updated = await books.findOneAndUpdate(
      { _id, availableCopies: { $gt: 0 } },
      { $inc: { availableCopies: -1 } },
      { returnDocument: "after" }
    );
    const book = updated && "value" in updated ? updated.value : updated;
    if (!book) {
      return res.status(400).json({ message: "This book is currently not available." });
    }
    decremented = true;
    const borrowDoc = {
      bookId: String(bookId),
      bookTitle: bookTitle || "",
      bookImage: bookImage || "",
      userEmail,
      userName: userName || req.user.name || "",
      borrowDate: new Date().toISOString(),
      returnDate: returnDate || null,
    };

    try {
      const result = await borrows.insertOne(borrowDoc);
      res.status(201).json({ ...borrowDoc, _id: result.insertedId });
    } catch (err) {
      // The unique index closes the race where two simultaneous requests both
      // pass the findOne check above. Undo our copy decrement before replying.
      if (err && typeof err === "object" && "code" in err && err.code === 11000) {
        if (decremented) {
          await books.updateOne(
            { _id, $expr: { $lt: ["$availableCopies", "$totalCopies"] } },
            { $inc: { availableCopies: 1 } }
          );
        }
        return res.status(400).json({ message: "You have already borrowed this book." });
      }
      throw err;
    }
  } catch (err) {
    console.error("[borrows] POST /borrows failed:", err.message);
    res.status(500).json({ message: "Failed to borrow book." });
  }
});

// GET /borrows — protected: the caller's borrow records, newest first
router.get("/", verifyJwt, async (req, res) => {
  try {
    const db = await getDB();
    const borrows = await db
      .collection("borrows")
      .find({ userEmail: req.user.email })
      .sort({ borrowDate: -1 })
      .toArray();
    res.json(borrows);
  } catch (err) {
    console.error("[borrows] GET /borrows failed:", err.message);
    res.status(500).json({ message: "Failed to fetch borrows." });
  }
});

// DELETE /borrows/:id — protected: return own book, restore availability
router.delete("/:id", verifyJwt, async (req, res) => {
  try {
    const _id = toObjectId(req.params.id);
    if (!_id) return res.status(400).json({ message: "Invalid borrow id." });

    const db = await getDB();
    const borrows = db.collection("borrows");
    const books = db.collection("books");

    const borrow = await borrows.findOne({ _id, userEmail: req.user.email });
    if (!borrow) return res.status(404).json({ message: "Borrow record not found." });

    const deleted = await borrows.deleteOne({ _id });
    if (deleted.deletedCount === 0) {
      return res.status(404).json({ message: "Borrow record not found." });
    }

    // Restore one copy atomically, capped at totalCopies (never over-fill the shelf).
    const bookId = toObjectId(borrow.bookId);
    if (bookId) {
      await books.updateOne(
        { _id: bookId, $expr: { $lt: ["$availableCopies", "$totalCopies"] } },
        { $inc: { availableCopies: 1 } }
      );
    }

    res.json({ message: "Book returned." });
  } catch (err) {
    console.error("[borrows] DELETE /borrows/:id failed:", err.message);
    res.status(500).json({ message: "Failed to return book." });
  }
});

module.exports = router;
