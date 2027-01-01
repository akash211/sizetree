import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const target = process.argv[2] || path.join(os.tmpdir(), 'sizetree-sample');
fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });

const MB = 1024 * 1024;
const KB = 1024;
let seed = 42;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const day = 86400000;
const now = Date.UTC(2027, 0, 1, 12, 0, 0);

function addFile(rel, sizeBytes, { extText = false, daysAgo = 30 } = {}) {
  sizeBytes = Math.max(0, Math.floor(sizeBytes));
  const full = path.join(target, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const fd = fs.openSync(full, 'w');
  if (extText && sizeBytes <= 400 * KB) {
    const words = ['SizeTree', 'visual', 'disk', 'space', 'analysis', 'treemap', 'folder', 'file', 'storage', 'insights', 'export', 'import', 'function', 'const', 'return', 'interface', 'component', 'render', 'size', 'bytes'];
    let text = '';
    while (Buffer.byteLength(text) < sizeBytes) {
      text += `${words[Math.floor(rand() * words.length)]} `;
    }
    fs.writeSync(fd, text);
    fs.ftruncateSync(fd, sizeBytes);
  } else {
    fs.ftruncateSync(fd, sizeBytes);
  }
  fs.closeSync(fd);
  const mtime = new Date(now - daysAgo * day - Math.floor(rand() * day));
  fs.utimesSync(full, mtime, mtime);
}

// Videos — the biggest folder
addFile('Videos/vacation-4k.mp4', 168 * MB, { daysAgo: 14 });
addFile('Videos/demo-render.mkv', 74 * MB, { daysAgo: 3 });
addFile('Videos/tutorial-part-1.mov', 38 * MB, { daysAgo: 40 });
addFile('Videos/tutorial-part-2.mov', 31 * MB, { daysAgo: 39 });
addFile('Videos/short-clip.webm', 8.4 * MB, { daysAgo: 5 });
addFile('Videos/old/recording-2025.avi', 52 * MB, { daysAgo: 320 });
addFile('Videos/old/export-final-v2.mp4', 23 * MB, { daysAgo: 180 });

// Photos — nested years and raw shots
const photoNames = ['beach-sunset', 'mountain-hike', 'city-night', 'family-dinner', 'dog-in-park', 'road-trip', 'coffee-shop', 'snow-day', 'garden', 'concert', 'lake', 'forest'];
for (let i = 0; i < 26; i += 1) {
  const year = i < 14 ? '2026' : '2025';
  const ext = i % 5 === 0 ? 'png' : i % 7 === 0 ? 'webp' : 'jpg';
  const size = (ext === 'png' ? 6 + rand() * 5 : 2.4 + rand() * 4.5) * MB;
  addFile(`Photos/${year}/${photoNames[i % photoNames.length]}-${String(i + 1).padStart(2, '0')}.${ext}`, Math.round(size), { daysAgo: 10 + i * 12 });
}
for (let i = 1; i <= 5; i += 1) {
  addFile(`Photos/raw/shoot-0${i}.cr2`, Math.round((18 + rand() * 10) * MB), { daysAgo: 60 + i * 9 });
}
addFile('Photos/edited/cover-final.psd', 46 * MB, { daysAgo: 22 });
addFile('Photos/edited/cover-preview.jpg', 2.8 * MB, { daysAgo: 22 });
addFile('Photos/edited/banner.ai', 12.5 * MB, { daysAgo: 75 });
for (let i = 1; i <= 14; i += 1) {
  addFile(`Photos/screenshots/capture-${i}.png`, Math.round((0.6 + rand() * 2.2) * MB), { daysAgo: 2 + i * 3 });
}

// Downloads — installers and archives
addFile('Downloads/ubuntu-26.04-desktop.iso', 128 * MB, { daysAgo: 6 });
addFile('Downloads/VideoEditor-Setup.exe', 62 * MB, { daysAgo: 18 });
addFile('Downloads/game-assets.zip', 44 * MB, { daysAgo: 26 });
addFile('Downloads/office-suite.msi', 27 * MB, { daysAgo: 70 });
addFile('Downloads/dataset-2026.7z', 33 * MB, { daysAgo: 45 });
addFile('Downloads/backup-drive.vhdx', 58 * MB, { daysAgo: 120 });
addFile('Downloads/manual.pdf', 4.2 * MB, { daysAgo: 19 });
addFile('Downloads/drivers.zip', 9.8 * MB, { daysAgo: 200 });
addFile('Downloads/notes.txt', 6 * KB, { extText: true, daysAgo: 1 });

// Music
addFile('Music/Albums/Night Drive/01 - Neon Sky.flac', 34 * MB, { daysAgo: 160 });
addFile('Music/Albums/Night Drive/02 - Afterglow.flac', 28 * MB, { daysAgo: 160 });
addFile('Music/Albums/Night Drive/03 - Midnight Run.flac', 31 * MB, { daysAgo: 160 });
addFile('Music/Albums/Night Drive/cover.jpg', 1.4 * MB, { daysAgo: 160 });
for (let i = 1; i <= 12; i += 1) {
  addFile(`Music/Playlists/mix-track-${String(i).padStart(2, '0')}.mp3`, Math.round((4.5 + rand() * 4) * MB), { daysAgo: 30 + i * 5 });
}
addFile('Music/Samples/kick-808.wav', 6.2 * MB, { daysAgo: 90 });
addFile('Music/Samples/ambient-loop.wav', 21 * MB, { daysAgo: 91 });

// Documents
addFile('Documents/thesis-final.docx', 14.2 * MB, { daysAgo: 8 });
addFile('Documents/budget-2027.xlsx', 3.6 * MB, { daysAgo: 2 });
addFile('Documents/pitch-deck.pptx', 18.5 * MB, { daysAgo: 12 });
addFile('Documents/handbook.pdf', 9.8 * MB, { daysAgo: 44 });
addFile('Documents/handbook-old.pdf', 8.9 * MB, { daysAgo: 200 });
addFile('Documents/expenses.csv', 4.4 * MB, { extText: true, daysAgo: 4 });
addFile('Documents/reading-list.epub', 2.1 * MB, { daysAgo: 33 });
addFile('Documents/notes.md', 22 * KB, { extText: true, daysAgo: 0 });
addFile('Documents/meeting-notes.txt', 48 * KB, { extText: true, daysAgo: 1 });

// Projects — many small files + build outputs
const codeExts = ['ts', 'tsx', 'css', 'json', 'md'];
for (let dir = 1; dir <= 6; dir += 1) {
  for (let f = 1; f <= 18; f += 1) {
    const ext = codeExts[(dir + f) % codeExts.length];
    addFile(`Projects/sizetree-app/src/module-${dir}/file-${String(f).padStart(2, '0')}.${ext}`, Math.round((4 + rand() * 42) * KB), { extText: true, daysAgo: 1 + dir });
  }
}
addFile('Projects/sizetree-app/dist/bundle.js', 4.8 * MB, { extText: true, daysAgo: 2 });
addFile('Projects/sizetree-app/dist/bundle.js.map', 11.4 * MB, { extText: true, daysAgo: 2 });
addFile('Projects/sizetree-app/dist/styles.css', 460 * KB, { extText: true, daysAgo: 2 });
addFile('Projects/sizetree-app/docs/architecture.pdf', 6.3 * MB, { daysAgo: 15 });
addFile('Projects/sizetree-app/docs/api-reference.pdf', 4.1 * MB, { daysAgo: 15 });
for (let dir = 1; dir <= 10; dir += 1) {
  for (let f = 1; f <= 12; f += 1) {
    addFile(`Projects/sizetree-app/node_modules/pkg-${dir}/lib-${f}.js`, Math.round((8 + rand() * 55) * KB), { extText: true, daysAgo: 3 + dir });
  }
}
addFile('Projects/old-prototype/backup-2025.tar.gz', 26 * MB, { daysAgo: 250 });
addFile('Projects/old-prototype/prototype.exe', 17 * MB, { daysAgo: 260 });
addFile('Projects/old-prototype/legacy-data.sql', 8.2 * MB, { extText: true, daysAgo: 240 });
addFile('Projects/designs/landing.fig', 15.5 * MB, { daysAgo: 20 });

// Cache / data blobs
addFile('Cache/electron/Cache/data_0', 18 * MB, { daysAgo: 4 });
addFile('Cache/electron/Cache/data_1', 12 * MB, { daysAgo: 4 });
addFile('Cache/electron/Cache/data_2', 7.5 * MB, { daysAgo: 4 });
addFile('Cache/browser/chrome-cache.bin', 24 * MB, { daysAgo: 1 });
addFile('Cache/browser/code-cache.bin', 9 * MB, { daysAgo: 1 });
addFile('Cache/temp-build.tmp', 15 * MB, { daysAgo: 0 });
addFile('Cache/temp-upload.tmp', 6.4 * MB, { daysAgo: 2 });
addFile('Cache/old-thumbnails.db', 3.1 * MB, { daysAgo: 33 });
for (let i = 1; i <= 8; i += 1) {
  addFile(`Cache/logs/app-2026-12-${String(20 + i).padStart(2, '0')}.log`, Math.round((300 + rand() * 1200) * KB), { extText: false, daysAgo: 12 - i });
}

// Top-level loose files and special folders
addFile('README.md', 8 * KB, { extText: true, daysAgo: 2 });
addFile('todo.txt', 2 * KB, { extText: true, daysAgo: 1 });
addFile('.env', 3 * KB, { extText: true, daysAgo: 9 });
addFile('archive-backup.zip', 37 * MB, { daysAgo: 30 });
addFile('huge-dataset.parquet', 41 * MB, { daysAgo: 25 });
addFile('mystery-file.xyz', 12 * MB, { daysAgo: 400 });
addFile('no-extension-file', 5 * MB, { daysAgo: 50 });
fs.mkdirSync(path.join(target, 'empty-folder'), { recursive: true });
fs.mkdirSync(path.join(target, 'Archive', '2024'), { recursive: true });
addFile('Archive/2024/empty-1.txt', 0, { daysAgo: 100 });
addFile('Archive/2024/empty-2.bin', 0, { daysAgo: 100 });
fs.mkdirSync(path.join(target, 'Archive', 'old-empty'), { recursive: true });

console.log(`Sample data created at ${target}`);
