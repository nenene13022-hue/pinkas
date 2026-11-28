import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const any = (size) => `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#0e6b60"/>
  <rect x="104" y="78" width="304" height="356" rx="32" fill="#f6f1e7"/>
  <rect x="344" y="78" width="64" height="356" rx="20" fill="#e2b15a"/>
  <rect x="146" y="148" width="156" height="18" rx="9" fill="#0e6b60"/>
  <rect x="146" y="192" width="168" height="14" rx="7" fill="#1d3a36" opacity="0.28"/>
  <rect x="146" y="224" width="140" height="14" rx="7" fill="#1d3a36" opacity="0.22"/>
  <rect x="146" y="256" width="156" height="14" rx="7" fill="#1d3a36" opacity="0.22"/>
  <rect x="146" y="288" width="112" height="14" rx="7" fill="#1d3a36" opacity="0.18"/>
</svg>`;

const maskable = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0e6b60"/>
  <rect x="146" y="116" width="220" height="280" rx="26" fill="#f6f1e7"/>
  <rect x="316" y="116" width="50" height="280" rx="16" fill="#e2b15a"/>
  <rect x="176" y="168" width="110" height="14" rx="7" fill="#0e6b60"/>
  <rect x="176" y="202" width="118" height="11" rx="5" fill="#1d3a36" opacity="0.28"/>
  <rect x="176" y="228" width="96" height="11" rx="5" fill="#1d3a36" opacity="0.22"/>
  <rect x="176" y="254" width="112" height="11" rx="5" fill="#1d3a36" opacity="0.22"/>
</svg>`;

await mkdir("public/icons", { recursive: true });

async function write(svg, size, file) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(file);
}

await write(any(512), 512, "public/icons/icon-512.png");
await write(any(192), 192, "public/icons/icon-192.png");
await write(any(180), 180, "public/icons/apple-touch-icon.png");
await write(any(32), 32, "app/icon.png");
await write(maskable, 512, "public/icons/icon-maskable-512.png");
console.log("icons written");
