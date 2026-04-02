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

// Yellow rounded-square background with a lightbulb icon (matches app theme)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="20" fill="#fbbc04"/>
  <g transform="translate(50,50) scale(3.2) translate(-12,-12)">
    <path d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z" fill="#202124"/>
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
