import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve("out");
const indexPath = path.join(outDir, "index.html");
const outputs = [path.join(outDir, "pinkas.html"), "/opt/cursor/artifacts/pinkas.html"];

function dataUri(filePath, mime) {
  const data = fs.readFileSync(filePath).toString("base64");
  return `data:${mime};base64,${data}`;
}

function inlineCss(href) {
  const cssPath = path.join(outDir, href);
  const cssDir = path.dirname(cssPath);
  let css = fs.readFileSync(cssPath, "utf8");
  css = css.replace(/url\((['"]?)([^'")]+)\1\)(\s*format\((['"])(woff2|woff|truetype)\4\))?/g, (full, _q, url, _fmt, _q2, format) => {
    if (format && format !== "woff2") return "";
    if (url.startsWith("data:")) return full;
    const filePath = path.resolve(cssDir, url.split("?")[0]);
    if (!fs.existsSync(filePath) || path.extname(filePath).toLowerCase() !== ".woff2") return full;
    return `url("${dataUri(filePath, "font/woff2")}")${format ? ' format("woff2")' : ""}`;
  });
  css = css.replace(/,\s*,/g, ",").replace(/src:\s*,/g, "src:").replace(/,\s*;/g, ";");
  return css;
}

function inlineManifest() {
  const manifest = JSON.parse(fs.readFileSync(path.join(outDir, "manifest.webmanifest"), "utf8"));
  for (const icon of manifest.icons ?? []) {
    const filePath = path.join(outDir, icon.src.replace(/^\.\//, ""));
    if (fs.existsSync(filePath)) icon.src = dataUri(filePath, icon.type || "image/png");
  }
  return `data:application/manifest+json,${encodeURIComponent(JSON.stringify(manifest))}`;
}

let html = fs.readFileSync(indexPath, "utf8");
const cssHrefs = [...html.matchAll(/<link[^>]+href="([^"]+\.css)"[^>]*>/g)].map((match) => match[1]);
const css = cssHrefs.map(inlineCss).join("\n");
html = html.replace(/<link[^>]+href="[^"]+\.css"[^>]*>/g, "");
html = html.replace(/<link rel="preload"[^>]*>/g, "");

html = html.replace(/href="(?:\.\/)?manifest\.webmanifest"/, `href="${inlineManifest()}"`);
html = html.replace(/href="(?:\.\/)?(icons\/[^"]+\.png)"/g, (_full, rel) => {
  const filePath = path.join(outDir, rel);
  return fs.existsSync(filePath) ? `href="${dataUri(filePath, "image/png")}"` : `href="${rel}"`;
});

const scriptSrcs = [...html.matchAll(/<script([^>]*?)\ssrc="([^"]+\.js)"([^>]*)><\/script>/g)];
let js = "";
for (const match of scriptSrcs) {
  html = html.replace(match[0], "");
  if (match[0].includes("noModule") || match[0].includes("nomodule")) continue;
  const file = path.join(outDir, match[2]);
  js += `\n;/* ${match[2]} */\n${fs.readFileSync(file, "utf8")}\n`;
}
js = js.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");

html = html.replace("</head>", () => `<style>${css}</style></head>`);
html = html.replace("</body>", () => `<script>${js}</script></body>`);

const mb = (Buffer.byteLength(html) / 1024 / 1024).toFixed(1);
for (const output of outputs) {
  try {
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, html);
    console.log(`wrote ${output} (${mb} MB)`);
  } catch (error) {
    console.warn(`skipped ${output}: ${error.message}`);
  }
}
