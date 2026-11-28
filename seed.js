require("dotenv").config();

const { connectDB, getDB, closeDB } = require("./config/db");

const SEEDED_BY = { addedByName: "BookNook Team", addedByEmail: "team@booknook.com" };

/**
 * Idempotent insert: a book is matched by its natural key (title + author).
 * Existing copies are never modified, so re-running the seed is safe.
 */
async function upsertBook(db, book) {
  const result = await db.collection("books").updateOne(
    { title: book.title, author: book.author },
    { $setOnInsert: book },
    { upsert: true }
  );
  return result.upsertedCount === 1;
}

// Open Library cover URLs are stable, public, and need no API key.
const BOOKS = [
  {
    title: "1984",
    author: "George Orwell",
    category: "Fiction",
    image: "https://covers.openlibrary.org/b/isbn/9780451524935-L.jpg",
    description:
      "A chilling novel about a surveillance state where truth is rewritten and independent thought is a crime.",
    totalCopies: 4,
  },
  {
    title: "To Kill a Mockingbird",
    author: "Harper Lee",
    category: "Fiction",
    image: "https://covers.openlibrary.org/b/isbn/9780061120084-L.jpg",
    description:
      "A young girl witnesses her father defend an innocent man in a small Southern town, learning courage and empathy.",
    totalCopies: 3,
  },
  {
    title: "The Hobbit",
    author: "J.R.R. Tolkien",
    category: "Fiction",
    image: "https://covers.openlibrary.org/b/isbn/9780261103344-L.jpg",
    description:
      "Bilbo Baggins joins a band of dwarves on a journey to reclaim their mountain home and discovers his own bravery.",
    totalCopies: 2,
  },
  {
    title: "A Brief History of Time",
    author: "Stephen Hawking",
    category: "Science",
    image: "https://covers.openlibrary.org/b/isbn/9780553380163-L.jpg",
    description:
      "A clear, engaging tour of cosmology: the Big Bang, black holes, and the search for a single theory of everything.",
    totalCopies: 3,
  },
  {
    title: "Cosmos",
    author: "Carl Sagan",
    category: "Science",
    image: "https://covers.openlibrary.org/b/isbn/9780553382488-L.jpg",
    description:
      "A sweeping introduction to the universe that connects astronomy, life, and our place among the stars.",
    totalCopies: 4,
  },
  {
    title: "Sapiens: A Brief History of Humankind",
    author: "Yuval Noah Harari",
    category: "History",
    image: "https://covers.openlibrary.org/b/isbn/9780062316097-L.jpg",
    description:
      "A provocative account of how Homo sapiens came to dominate the planet through shared stories and collective belief.",
    totalCopies: 3,
  },
  {
    title: "The Diary of a Young Girl",
    author: "Anne Frank",
    category: "History",
    image: "https://covers.openlibrary.org/b/isbn/9780553296983-L.jpg",
    description:
      "The enduring diary of a girl in hiding during World War II, remembered for its honesty and quiet hope.",
    totalCopies: 2,
  },
  {
    title: "The Very Hungry Caterpillar",
    author: "Eric Carle",
    category: "Kids",
    image: "https://covers.openlibrary.org/b/isbn/9780399226908-L.jpg",
    description:
      "A colorful classic about a caterpillar who eats his way through the week before becoming a butterfly.",
    totalCopies: 5,
  },
  {
    title: "Charlotte's Web",
    author: "E.B. White",
    category: "Kids",
    image: "https://covers.openlibrary.org/b/isbn/9780061124952-L.jpg",
    description:
      "A gentle friendship story about a pig, a spider, and the small miracles hidden in ordinary farm life.",
    totalCopies: 3,
  },
  {
    title: "Clean Code",
    author: "Robert C. Martin",
    category: "Others",
    image: "https://covers.openlibrary.org/b/isbn/9780132350884-L.jpg",
    description:
      "Practical advice on writing readable, maintainable software, with habits that make code a pleasure to revisit.",
    totalCopies: 2,
  },
].map((book, index) => ({
  ...book,
  availableCopies: book.totalCopies,
  ...SEEDED_BY,
  // Staggered so "New Arrivals" (sorted by createdAt desc) has a meaningful order.
  createdAt: new Date(Date.now() - index * 24 * 60 * 60 * 1000),
}));

async function seed() {
  await connectDB();
  const db = await getDB();
  let inserted = 0;
  let skipped = 0;

  for (const book of BOOKS) {
    if (await upsertBook(db, book)) inserted += 1;
    else skipped += 1;
  }

  console.log(`[seed] inserted ${inserted}, already present ${skipped}, total ${BOOKS.length}`);
  return { inserted, skipped };
}

if (require.main === module) {
  seed()
    .catch((err) => {
      console.error("[seed] Failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => closeDB());
}

module.exports = { upsertBook, seed, BOOKS };
