// Local testing only: node proxy.js  ->  http://localhost:3000
const http = require("http");
const fs = require("fs");
const path = require("path");

// Load secrets from .env (never commit that file)
const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && m[2]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const api = require("./api/adaption.js");

http.createServer((req, res) => {
  if (req.url === "/api/adaption") return api(req, res);
  fs.readFile(path.join(__dirname, "index.html"), (err, html) => {
    res.writeHead(err ? 404 : 200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(err ? "index.html not found" : html);
  });
}).listen(3000, () => console.log("Paisa Wapas running at http://localhost:3000"));
