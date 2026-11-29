const app = require("../index");

/**
 * Normalize all Vercel invocation shapes back to the original public URL so
 * Express receives `/books?limit=6`, never `/api/books?limit=6` or a stripped path.
 *
 * CORS preflight (OPTIONS) is answered directly here with a 204 so Vercel
 * never falls through to a 404 for preflight requests.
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

  let url = req.url || "/";

  if (url.startsWith("/api/")) {
    url = url.slice(4) || "/";
  } else if (url.startsWith("/api?")) {
    url = "/" + url.slice(5);
  } else if (url === "/api") {
    url = "/";
  } else {
    const route = req.query && req.query.route;
    const segments = Array.isArray(route) ? route : route ? [route] : [];
    if (segments.length > 0) {
      const queryIndex = url.indexOf("?");
      const query = queryIndex >= 0 ? url.slice(queryIndex) : "";
      url = "/" + segments.join("/") + query;
    }
  }

  req.url = url || "/";
  return app(req, res);
};
