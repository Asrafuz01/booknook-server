const app = require("../index");

// Vercel may forward the internal /api path; keep Express seeing the public root.
module.exports = function handler(req, res) {
  if (req.url && req.url.startsWith("/api")) {
    req.url = req.url.slice(4) || "/";
  }
  return app(req, res);
};
