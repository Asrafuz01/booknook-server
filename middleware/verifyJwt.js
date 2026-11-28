/**
 * Bearer token verification middleware (jose).
 * Attaches decoded payload { email, name, id } to req.user.
 * Returns 401 for missing/invalid/malformed tokens, 403 for unusable payload.
 */
async function verifyJwt(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const [scheme, token] = header.split(" ");

    if (scheme !== "Bearer" || !token) {
      return res.status(401).json({ message: "Missing or malformed Authorization header. Use: Bearer <token>" });
    }

    // Read at request time so env loaded after import (tests / local scripts) still works.
    const JWT_SECRET = process.env.JWT_SECRET;
    if (!JWT_SECRET) {
      return res.status(500).json({ message: "JWT_SECRET is not set on the server." });
    }

    // jose v5+/v6 is ESM-only; dynamic import works in Node CJS and Vercel's bundle.
    const { jwtVerify } = await import("jose");
    const secret = new TextEncoder().encode(JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);

    const email = payload.email;
    const name = payload.name || payload.displayName;
    const id = payload.sub || payload.id;

    if (!email || !id) {
      return res.status(403).json({ message: "Token payload is missing required fields (email, id)." });
    }

    req.user = { email, name, id };
    next();
  } catch (err) {
    const name = err && err.name;
    if (name === "JWTExpired") {
      return res.status(401).json({ message: "Token has expired." });
    }
    return res.status(401).json({ message: "Invalid token." });
  }
}

module.exports = verifyJwt;
