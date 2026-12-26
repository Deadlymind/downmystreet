// Names every script of the game in the page, so that a browser fetches them all at once and not one after the other.
//   node tools/preload.mjs <folder with a copy of the game>
// Only the published page gets this list. Without it the game starts a little later, and nothing else changes.
import { readFileSync, writeFileSync } from "node:fs";
import { posix } from "node:path";

const [folder] = process.argv.slice(2);
if (!folder) throw new Error("Which folder?");
const START = "src/main.js";
const found = new Set([START]);
// A set can grow while one walks through it.
for (const file of found) {
  const text = readFileSync(`${folder}/${file}`, "utf8");
  for (const [, from] of text.matchAll(/\bfrom\s*["'](\.[^"']+\.js)["']/g)) found.add(posix.join(posix.dirname(file), from));
}
found.delete(START);
const page = `${folder}/index.html`;
const html = readFileSync(page, "utf8");
if (!html.includes(`<script type="module" src="${START}">`)) throw new Error("index.html does not start the game");
const links = [...found].map((file) => `<link rel="modulepreload" href="${file}">`).join("\n");
writeFileSync(page, html.replace("</head>", `${links}\n</head>`));
console.log(`${found.size} scripts are fetched at once.`);
