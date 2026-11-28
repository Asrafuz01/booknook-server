const app = require("../index");

/**
 * Normalize all Vercel invocation shapes back to the original public URL so
 * Express receives `/books?limit=6`, never `/api/books?limit=6` or a stripped path.
 */
module.exports = function handler(req, res) {
  let url = req.url || "/";

  if (url.startsWith("/api/")) {
    url = url.slice(4) || "/";
  } else if (url.startsWith("/api?")) {
    url = "/" + url.slice(5);
  } else {
    const route = req.query && req.query.route;
    const segments = Array.isArray(route) ? route : route ? [route] : [];
    if (segments.length > 0) {
      const queryIndex = url.indexOf("?");
      const query = queryIndex >= 0 ? url.slice(queryIndex) : "";
      url = "/" + segments.join("/") + query;
    }
  }

  req.url = url;
  return app(req, res);
};
