import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = path.join(root, 'build');
const tmpDir = path.join(buildDir, 'icons');
const svgPath = path.join(buildDir, 'icon.svg');
const svg = await fs.readFile(svgPath);

await fs.mkdir(tmpDir, { recursive: true });

const icoSizes = [256, 128, 64, 48, 32, 24, 16];
const pngPaths = [];
for (const size of icoSizes) {
  const out = path.join(tmpDir, `icon-${size}.png`);
  await sharp(svg, { density: 384 }).resize(size, size).png().toFile(out);
  pngPaths.push(out);
}

// A crisp 256px PNG for docs / shortcuts, and a 512px master.
await sharp(svg, { density: 384 }).resize(256, 256).png().toFile(path.join(buildDir, 'icon.png'));
await sharp(svg, { density: 384 }).resize(512, 512).png().toFile(path.join(buildDir, 'icon-512.png'));

const ico = await pngToIco(pngPaths);
await fs.writeFile(path.join(buildDir, 'icon.ico'), ico);

console.log('Icons written to build/icon.ico, build/icon.png and build/icons/*');
