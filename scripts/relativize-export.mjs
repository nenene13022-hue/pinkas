import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve("out");

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function prefixFor(file) {
  const rel = path.relative(outDir, path.dirname(file));
  if (!rel || rel === ".") return "";
  return `${rel.split(path.sep).map(() => "..").join("/")}/`;
}

function relativizeHtml(file) {
  const prefix = prefixFor(file);
  let html = fs.readFileSync(file, "utf8");
  html = html.replace(/(href|src)=["']\/_next\//g, `$1="${prefix}_next/`);
  html = html.replace(/(href|src)=["']\/icons\//g, `$1="${prefix}icons/`);
  html = html.replace(/(href|src)=["']\/manifest\.webmanifest/g, `$1="${prefix}manifest.webmanifest`);
  html = html.replace(/(href|src)=["']\/sw\.js/g, `$1="${prefix}sw.js`);
  html = html.replaceAll('"/_next/', `"${prefix}_next/`);
  html = html.replaceAll("<script src=", '<script defer src=');
  html = html.replaceAll(" defer defer ", " defer ");
  html = html.replaceAll('async=""', "");
  html = moveRuntimeLast(html);
  fs.writeFileSync(file, html);
}

function moveRuntimeLast(html) {
  const match = html.match(/<script defer src="[^"]*turbopack-[^"]+"\s*><\/script>/);
  if (!match) return html;
  const without = html.replace(match[0], "");
  return without.replace("</body>", `${match[0]}</body>`);
}

function relativizeJs(file) {
  let js = fs.readFileSync(file, "utf8");
  const next = js.replaceAll('"/_next/', '"./_next/').replaceAll("'/_next/", "'./_next/");
  if (next !== js) fs.writeFileSync(file, next);
}

if (!fs.existsSync(outDir)) {
  console.error("out/ is missing. Run next build first.");
  process.exit(1);
}

function relativizeCss(file) {
  const cssDir = path.dirname(file);
  let css = fs.readFileSync(file, "utf8");
  const next = css.replace(/url\((['"]?)\/_next\/static\//g, (full, quote) => {
    const targetDir = path.join(outDir, "_next", "static");
    let rel = path.relative(cssDir, targetDir);
    if (!rel.startsWith(".")) rel = `./${rel}`;
    return `url(${quote}${rel}/`;
  });
  if (next !== css) fs.writeFileSync(file, next);
}

for (const file of walk(outDir)) {
  if (file.endsWith(".html")) relativizeHtml(file);
  else if (file.endsWith(".js")) relativizeJs(file);
  else if (file.endsWith(".css")) relativizeCss(file);
}

console.log("rewrote export asset paths to be relative");
