// Küçük statik sunucu: web/ klasörünü rastgele bir portta sunar.
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "web");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };

module.exports = function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = req.url.split("?")[0], p = path.join(ROOT, u === "/" ? "index.html" : u);
      if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "text/plain" }); res.end(d); });
    }).listen(0, "127.0.0.1", () => resolve({ url: "http://localhost:" + srv.address().port + "/", close: () => srv.close() }));
  });
};
