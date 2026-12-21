// Build one offline page for people who only need the browser tool.
"use strict";
const fs = require("node:fs");
const { join } = require("node:path");
const { createHash } = require("node:crypto");
const read = (name) => fs.readFileSync(join(__dirname, name), "utf8").replace(/\r\n/g, "\n");
const hash = (data) => "'sha256-" + createHash("sha256").update(data).digest("base64") + "'";
const style = read("style.css");
const code = read("cuefold.js") + "\n" + read("app.js");
let page = read("index.html")
  .replace(/<link [^>]*href="style.css"[^>]*>/, () => "<style>" + style + "</style>")
  .replace(/<script [^>]*src="(?:cuefold|app).js"[^>]*><\/script>/g, "")
  .replace("</body>", () => "<script>" + code + "</script></body>")
  .replace(
    "style-src 'self'; script-src 'self'",
    "style-src " + hash(style) + "; script-src " + hash(code),
  );
if (!page.includes(hash(code)) || !page.includes("<style>") || page.includes('src="app.js"'))
  throw Error("Check page template");
fs.mkdirSync(join(__dirname, "dist"), { recursive: true });
fs.writeFileSync(join(__dirname, "dist", "CueFold.html"), page);
