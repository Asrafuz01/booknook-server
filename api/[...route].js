const app = require("../index");

/**
 * Vercel invokes this catch-all for /api/<path>. Normalize the URL back to the
 * original public path so Express routers see `/books?limit=6`, not
 * `/api/books?limit=6`. Works with both the /api prefix and req.query.route.
 */
module.exports = function handler(req, res) {
  let url = req.url || "/";

  if (url.startsWith("/api/")) {
    url = url.slice(4) || "/";
  } else {
    const route = req.query && req.query.route;
    if (Array.isArray(route) && route.length > 0) {
      const queryIndex = url.indexOf("?");
      const query = queryIndex >= 0 ? url.slice(queryIndex) : "";
      url = "/" + route.join("/") + query;
    }
  }

  req.url = url;
  return app(req, res);
};
