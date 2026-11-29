# BookNook Server

Express (JavaScript) + MongoDB API for **BookNook** — a small online library (add a book, borrow a book, return a book). Companion to `../booknook-client`.

## Verified files (all syntax-checked with `node --check`)

| File | Purpose |
|---|---|
| `package.json` | `dev`: `nodemon index.js`, `start`: `node index.js`. Deps: `express cors dotenv mongodb jose`; dev: `nodemon`. |
| `index.js` | Express app — CORS (comma-separated `CLIENT_URL` plus localhost/127.0.0.1), `express.json()`, health `GET /`, mounts routers, 404 + error handlers, creates the unique borrow index on startup, then listens. |
| `config/db.js` | Native MongoDB driver helper — `connectDB()` / `getDB()` using `MONGODB_URI` + `MONGODB_DB_NAME`, plus `toObjectId()` and `closeDB()`. |
| `middleware/verifyJwt.js` | Bearer-token verification via `jose` `jwtVerify` + `JWT_SECRET` (read per request); attaches `{ email, name, id }` to `req.user`; 401 missing/invalid/expired, 403 bad payload. |
| `routes/books.routes.js` | 5 book endpoints (see below). |
| `routes/borrows.routes.js` | 3 borrow/return endpoints (see below). |
| `.env.example` | `PORT=5000`, `MONGODB_URI`, `MONGODB_DB_NAME=booknookdb`, `JWT_SECRET`, `CLIENT_URL=http://localhost:3000`. |
| `seed.js` | Idempotent demo seed: 10 diverse real books with Open Library covers, copy counts, owner metadata, and staggered `createdAt` timestamps. Exports `upsertBook` / `seed` / `BOOKS`. |

## Milestone 3B-Server — full CRUD + atomic borrow/return ✅

Verified: `node --check` passes on `index.js`, `config/db.js`, `middleware/verifyJwt.js`, `routes/books.routes.js`, and `routes/borrows.routes.js`. Runtime flows still need a live MongoDB + a valid JWT (not exercised here).

Document shapes:

- `books`: `title`, `author`, `category`, `image`, `description`, `totalCopies` (int ≥ 1), `availableCopies` (0…`totalCopies`), `addedByName`, `addedByEmail`, `createdAt`, optional `updatedAt`.
- `borrows`: `bookId` (**string**), `bookTitle`, `bookImage`, `userEmail`, `userName`, `borrowDate` (ISO string), `returnDate`.

## Routes (exactly 8)

| # | Endpoint | Auth | Behavior |
|---|---|---|---|
| 1 | `GET /books` | public | Array of books, newest first (`createdAt: -1`); optional `?limit=<n>` (positive int) and `?email=<addedByEmail>` filter. |
| 2 | `GET /books/:id` | verifyJwt | Validate ObjectId (400), return one book or 404. |
| 3 | `POST /books` | verifyJwt | Require `title`, `author`, `category`, `image`, `description`, `totalCopies`; `totalCopies` parsed as int ≥ 1; sets `availableCopies: totalCopies`, `addedByName`, `addedByEmail: req.user.email`, `createdAt`; 201 with created book. |
| 4 | `PATCH /books/:id` | verifyJwt | Owner-only (`book.addedByEmail === req.user.email`, else 403). Allowed fields: `title`, `author`, `category`, `image`, `description`, `totalCopies`. When `totalCopies` shrinks, `availableCopies` is clamped to `[0, totalCopies]`. Returns updated book. |
| 5 | `DELETE /books/:id` | verifyJwt | Owner-only (403 otherwise), 404 if missing, deletes and returns `{ message: "Book deleted." }`. |
| 6 | `POST /borrows` | verifyJwt | Borrow: body `{ bookId, bookTitle, bookImage, userName, returnDate }`; `userEmail` comes strictly from `req.user.email`. See challenges below. 201 with created record. |
| 7 | `GET /borrows` | verifyJwt | All borrow records with `userEmail === req.user.email`, sorted `borrowDate: -1` (newest first). |
| 8 | `DELETE /borrows/:id` | verifyJwt | Find by `_id` **and** `userEmail` (404 otherwise), delete record, then atomically `$inc` book's `availableCopies` by 1 capped at `totalCopies`; `{ message: "Book returned." }`. |

Plus root health route: `GET /` → `{ status: "ok", service: "booknook-server" }`.

### Borrow/return challenges

1. **No double borrow** — `POST /borrows` first checks `borrows.findOne({ bookId: String(bookId), userEmail: req.user.email })`; a match returns `400 { "message": "You have already borrowed this book." }`. A **unique index** on `{ bookId, userEmail }` (created at startup by `ensureIndexes()`) closes the concurrent race; if a duplicate insert still wins, the route rolls back the copy decrement and returns the same 400 message.
2. **Available copies** — the decrement is a single atomic `books.findOneAndUpdate({ _id, availableCopies: { $gt: 0 } }, { $inc: { availableCopies: -1 } }, { returnDocument: "after" })`. No match (0 copies, missing book, or invalid id) returns `400 { "message": "This book is currently not available." }` and **no** borrow record is inserted.
3. **Safe return** — `DELETE /borrows/:id` only restores a copy with `updateOne({ _id, $expr: { $lt: ["$availableCopies", "$totalCopies"] } }, { $inc: { availableCopies: 1 } })`, so repeated/stale returns cannot over-fill the shelf.

Note: `findOneAndUpdate` results are normalized with `"value" in result ? result.value : result`, so the code works with both MongoDB driver v6 (document directly) and older drivers (`{ value }`).

## Seed realistic books

```bash
copy .env.example .env   # fill MONGODB_URI (and JWT_SECRET for the API)
npm.cmd install
node seed.js             # idempotent — safe to re-run
```

`seed.js` upserts 10 books across Fiction, Science, History, Kids, and Others with stable Open Library cover URLs, original descriptions, `totalCopies` 2–5, `availableCopies === totalCopies`, `addedByName: "BookNook Team"`, `addedByEmail: "team@booknook.com"`, and staggered `createdAt` values so Home "New Arrivals" (`?limit=6`) and `GET /books` are rich immediately.

Idempotency: `upsertBook(db, book)` matches on the natural key `{ title, author }` and uses `$setOnInsert`, so an existing book is never overwritten and repeat runs report "already present". Seeded books are owned by the team address; only books added by a signed-in user can be PATCHed/DELETEd by that user.

## Getting started

```bash
copy .env.example .env   # then fill MONGODB_URI and JWT_SECRET
npm run dev              # http://localhost:5000
```

## Next steps

1. Create `.env` from `.env.example` (real `MONGODB_URI`, long random `JWT_SECRET`).
2. Run MongoDB locally or set an Atlas URI; verify `GET /` and `GET /books`.
3. Wire the `booknook-client` Milestone 3B UI to these 8 endpoints through `fetchWithAuth` (Bearer tokens are minted by the client's BetterAuth JWT bridge; this server only verifies).
4. Decide optional rules later: overdue handling, admin/listing permissions, and a unique index on `{ bookId, userEmail }` to enforce no-double-borrow at the database level.
5. Add integration tests with a live MongoDB + valid JWT (auth flows and concurrency are not exercised yet).

## Handoff notes (if limits are hit)

- **Scope:** no `.env` is committed (copy from `.env.example`), optional demo data via `node seed.js`, no automated tests, no auth issuance (server only *verifies* JWTs; the client/BetterAuth mints them). Exactly 8 API endpoints plus the health route.
- **Conventions:** CommonJS (`"type": "commonjs"`), routers in `routes/`, DB access only via `config/db.js`, auth only via `middleware/verifyJwt.js`. Keep endpoint set at exactly the 8 above unless the plan changes.
- **Client alignment:** book fields are `category` / `image` / `totalCopies` / `availableCopies`; borrow fields are `bookId` (string), `bookTitle`, `bookImage`, `userEmail`, `userName`, `borrowDate` (ISO string), `returnDate`. Ownership is by `addedByEmail`, not user id.
- **Gotchas:**
  - PowerShell on this machine blocks `npm.ps1` — use `npm.cmd`.
  - Server exits on startup if `MONGODB_URI` is unset/unreachable.
  - `node --check` passes on all six JS files (`index.js`, `config/db.js`, `middleware/verifyJwt.js`, both route files, `seed.js`); full runtime behavior still needs a live MongoDB + valid JWT.
  - Set `CLIENT_URL` to your Vercel origin (comma-separated if you have previews); localhost is always allowed by default.
  - `GET /books` ignores an invalid `?limit=`; it does not error.
  - The double-borrow check and the atomic decrement are two separate operations, but the startup unique index makes duplicate inserts fail with code 11000; the route then restores the decremented copy and returns the standard 400 message.
- **If resuming:** read `index.js` → `config/db.js` → the two route files first; keep changes scoped; re-run `node --check` on each of `index.js`, `config/db.js`, `middleware/verifyJwt.js`, and both route files before finishing.
