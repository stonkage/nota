#!/usr/bin/env node
/**
 * Generates PWA icons (192x192, 512x512) and favicon (32x32)
 * from an inline SVG using sharp. Runs automatically before `next build`.
 */
import sharp from "sharp";
import { mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const publicDir = join(__dirname, "..", "public");
const iconsDir = join(publicDir, "icons");

mkdirSync(iconsDir, { recursive: true });

// Yellow rounded-square background with a notepad icon (Nota branding)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="22" fill="#fbbc04"/>
  <g transform="translate(50,50) scale(3.0) translate(-12,-12)">
    <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" fill="#202124"/>
  </g>
</svg>`;

const buf = Buffer.from(svg);

const jobs = [
  { size: 32,  dest: join(publicDir, "favicon.png") },
  { size: 192, dest: join(iconsDir, "icon-192x192.png") },
  { size: 512, dest: join(iconsDir, "icon-512x512.png") },
];

for (const { size, dest } of jobs) {
  await sharp(buf).resize(size, size).png().toFile(dest);
  console.log(`  ✓ ${dest}`);
}

console.log("Icons generated.");
