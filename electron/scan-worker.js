import { parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';

/**
 * SizeTree scan worker.
 *
 * Walks the target folder synchronously (much faster than promise-per-entry for
 * large trees) and emits a compact, column-oriented tree:
 *   - every node gets a numeric id, parents always have a smaller id
 *   - children are linked through firstChild / nextSibling, sorted by size desc
 *   - node ids are pre-order, so a folder's descendants are a contiguous range
 *   - directory symlinks / junctions are skipped to avoid cycles and double counting
 */

const startedAt = Date.now();
// Optional test hook: lets the smoke test slow the scan down to inspect the progress UI.
const smokeDelayMs = Math.max(0, Number(process.env.SIZETREE_SMOKE_SCAN_DELAY_MS) || 0);
const smokeSleepCell = smokeDelayMs > 0 ? new Int32Array(new SharedArrayBuffer(4)) : null;
const rootPath = path.resolve(workerData.rootPath);
const parsedRoot = path.parse(rootPath);
const rootName = parsedRoot.root === rootPath ? rootPath : path.basename(rootPath);

const names = [];
const kinds = []; // 0 = folder, 1 = file
const sizes = [];
const mtimes = [];
const parents = [];
const firstChild = [];
const nextSibling = [];
const childCount = [];
const fileCounts = [];
const folderCounts = [];
const subtreeSizes = [];

const MAX_ERRORS = 50;
const errors = [];
let errorCount = 0;
let skippedLinks = 0;
let skippedSpecial = 0;
let totalFiles = 0;
let totalFolders = 0;
let totalBytes = 0;
let entriesSeen = 0;
let lastProgressAt = 0;
let rootReadError = null;

function recordError(targetPath, err) {
  errorCount += 1;
  if (errors.length < MAX_ERRORS) {
    errors.push({ path: targetPath, message: err && (err.code || err.message) ? String(err.code || err.message) : 'Unknown error' });
  }
}

function addNode(name, kind, parent, size, mtime) {
  const id = names.length;
  names.push(name);
  kinds.push(kind);
  sizes.push(kind === 1 ? size : 0);
  mtimes.push(mtime || 0);
  parents.push(parent);
  firstChild.push(-1);
  nextSibling.push(-1);
  childCount.push(0);
  fileCounts.push(kind === 1 ? 1 : 0);
  folderCounts.push(kind === 0 ? 1 : 0);
  subtreeSizes.push(1);
  return id;
}

function postProgress(currentPath) {
  const now = Date.now();
  if (now - lastProgressAt < 110) return;
  lastProgressAt = now;
  parentPort.postMessage({
    type: 'progress',
    rootPath,
    currentPath,
    files: totalFiles,
    folders: Math.max(0, totalFolders),
    bytes: totalBytes,
    elapsedMs: now - startedAt,
  });
}

function scanDirectory(dirPath, dirId, isRoot) {
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch (err) {
    if (isRoot) rootReadError = err;
    recordError(dirPath, err);
    entries = [];
  }

  const childIds = [];

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const name = entry.name;

    if (entry.isSymbolicLink()) {
      skippedLinks += 1;
      continue;
    }

    const fullPath = path.join(dirPath, name);
    let isDir = entry.isDirectory();
    let isFile = entry.isFile();
    let st = null;
    let failed = false;

    if (!isDir && !isFile) {
      // Some filesystems do not fill in d_type; fall back to lstat.
      try {
        st = fs.lstatSync(fullPath);
      } catch (err) {
        recordError(fullPath, err);
        continue;
      }
      if (st.isSymbolicLink()) {
        skippedLinks += 1;
        continue;
      }
      isDir = st.isDirectory();
      isFile = st.isFile();
    }

    if (!isDir && !isFile) {
      skippedSpecial += 1;
      continue;
    }

    if (!st) {
      try {
        st = fs.lstatSync(fullPath);
      } catch (err) {
        recordError(fullPath, err);
        failed = true;
      }
    }
    if (failed || !st) continue;

    // Re-check after lstat: guards against links and items replaced mid-scan.
    if (st.isSymbolicLink()) {
      skippedLinks += 1;
      continue;
    }

    if (isDir && st.isDirectory()) {
      totalFolders += 1;
      const folderId = addNode(name, 0, dirId, 0, st.mtimeMs);
      childIds.push(folderId);
      scanDirectory(fullPath, folderId, false);
    } else if (isFile && st.isFile()) {
      const fileSize = Number.isFinite(st.size) && st.size > 0 ? st.size : 0;
      const fileId = addNode(name, 1, dirId, fileSize, st.mtimeMs);
      childIds.push(fileId);
      totalFiles += 1;
      totalBytes += fileSize;
    } else {
      skippedSpecial += 1;
    }

    entriesSeen += 1;
    if (entriesSeen % 8 === 0) postProgress(fullPath);
    if (smokeSleepCell) {
      const remaining = smokeDelayMs - (Date.now() - startedAt);
      if (remaining > 0) Atomics.wait(smokeSleepCell, 0, 0, Math.min(8, remaining));
    }
  }

  // Roll child totals into this directory.
  let sizeSum = 0;
  let filesSum = 0;
  let foldersSum = 0;
  let nodesSum = 1;
  for (let i = 0; i < childIds.length; i += 1) {
    const cid = childIds[i];
    sizeSum += sizes[cid];
    filesSum += fileCounts[cid];
    foldersSum += folderCounts[cid];
    nodesSum += subtreeSizes[cid];
  }

  sizes[dirId] = sizeSum;
  fileCounts[dirId] = filesSum;
  folderCounts[dirId] = foldersSum + 1; // include this folder itself
  subtreeSizes[dirId] = nodesSum;

  // Biggest children first — the UI relies on this ordering.
  childIds.sort((a, b) => {
    const diff = sizes[b] - sizes[a];
    if (diff !== 0) return diff;
    if (kinds[a] !== kinds[b]) return kinds[a] - kinds[b]; // folders before files on ties
    return names[a].localeCompare(names[b], undefined, { numeric: true, sensitivity: 'base' });
  });

  childCount[dirId] = childIds.length;
  if (childIds.length > 0) {
    firstChild[dirId] = childIds[0];
    for (let i = 0; i < childIds.length; i += 1) {
      nextSibling[childIds[i]] = i + 1 < childIds.length ? childIds[i + 1] : -1;
    }
  }

  postProgress(dirPath);
}

function finish() {
  if (rootReadError) {
    const code = rootReadError.code || 'EACCES';
    parentPort.postMessage({
      type: 'error',
      message: code === 'EACCES' || code === 'EPERM'
        ? `Access denied. Windows would not let SizeTree read "${rootPath}". Try a folder you own or run as administrator.`
        : `Could not read "${rootPath}" (${code}).`,
    });
    return;
  }

  const payload = {
    rootPath,
    rootName,
    scannedAt: Date.now(),
    durationMs: Date.now() - startedAt,
    skippedLinks,
    skippedSpecial,
    errorCount,
    errors,
    nodes: {
      names,
      kinds: Uint8Array.from(kinds),
      sizes: Float64Array.from(sizes),
      mtimes: Float64Array.from(mtimes),
      parents: Int32Array.from(parents),
      firstChild: Int32Array.from(firstChild),
      nextSibling: Int32Array.from(nextSibling),
      childCount: Uint32Array.from(childCount),
      fileCounts: Uint32Array.from(fileCounts),
      folderCounts: Uint32Array.from(folderCounts),
      subtreeSizes: Uint32Array.from(subtreeSizes),
    },
  };

  const transfer = Object.values(payload.nodes)
    .filter((value) => ArrayBuffer.isView(value))
    .map((value) => value.buffer);

  parentPort.postMessage({ type: 'done', payload }, transfer);
}

try {
  let rootMtime = 0;
  try {
    rootMtime = fs.lstatSync(rootPath).mtimeMs;
  } catch {
    rootMtime = 0;
  }
  const rootId = addNode(rootName, 0, -1, 0, rootMtime);
  lastProgressAt = 0;
  postProgress(rootPath);
  scanDirectory(rootPath, rootId, true);
  finish();
} catch (err) {
  parentPort.postMessage({
    type: 'error',
    message: err && err.message ? err.message : 'Unexpected scanner error.',
  });
}
