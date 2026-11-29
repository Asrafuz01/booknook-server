const app = require("../index");

/**
 * Single Vercel serverless entrypoint. EVERY request (all paths and HTTP
 * methods, including OPTIONS preflight) is routed here by vercel.json, so
 * Vercel's filesystem router can never return a 404 before Express runs.
 */
module.exports = function handler(req, res) {
  // Answer CORS preflight at the serverless boundary.
  if (req.method === "OPTIONS") {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
    } else {
      res.setHeader("Access-Control-Allow-Origin", "*");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Accept");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.status(204).end();
    return;
  }

  // Normalize the URL so Express sees the public path (/books/:id, ...).
  // Vercel may pass the original path or the rewritten /api path.
  let url = req.url || "/";
  if (url === "/api" || url === "/api/") {
    url = "/";
  } else if (url.startsWith("/api/")) {
    url = url.slice(4) || "/";
  }
  req.url = url || "/";
  return app(req, res);
};
