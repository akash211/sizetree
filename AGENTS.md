# AGENTS.md — SizeTree engineering guide

This document is the long-form memory of the project: what SizeTree is, how it is put
together, why the pieces are shaped the way they are, and how to change them safely.
It is written for future coding agents and human maintainers. Read it before making
non-trivial changes.

- **Repository:** <https://github.com/akash211/sizetree>
- **Current version:** `0.1.0` (first public alpha, tag `v0.1.0`)
- **Platform target:** Windows 10 / 11 x64 (Electron desktop app)
- **License:** MIT

---

## 1. What SizeTree is

SizeTree is a visual disk space analyzer. You point it at a folder or drive; it walks
the tree in a background worker, builds a compact in-memory model, and then lets you
explore the result in four ways:

1. **Treemap** — the current folder's children as squarified tiles, sized by bytes.
   Folders are indigo striped tiles with a small composition strip showing the kinds
   of files inside; files are colored by category. Click a folder to drill in, click a
   file to inspect it.
2. **Contents** — the current folder's immediate children as a sortable, filterable
   table, or global search results across the whole scan.
3. **Insights** — storage by file category (interactive donut), biggest subfolders,
   top extensions, and largest files for the current folder's whole subtree.
4. **Inspector** — always-on details for the selected item or the current folder,
   with open / reveal / copy-path / move-to-Recycle-Bin actions.

The product deliberately feels like a polished desktop tool rather than a web page
wrapped in Electron: native window controls overlaid on a custom dark/light app bar,
bundled fonts, fast interactions, no network access, and clear feedback for every
action.

### Product principles

- **Local-first and private.** No accounts, telemetry, update pings, or network code.
  Everything happens on the user's machine.
- **Visual first, numbers always available.** The treemap is the hero, but every tile
  has a tooltip, every list is sortable, and exact sizes/percentages/dates are one
  click away.
- **Safe by default.** The only mutating file operation is moving an item to the
  Windows Recycle Bin, and only after a confirmation dialog. Drive/share roots and the
  scanned root are protected. The UI updates instantly after removal.
- **Fast and honest.** Scanning runs off the UI thread. Sizes are real logical file
  sizes. Errors are counted and surfaced; symlinks are skipped and disclosed. No fake
  progress bars or fabricated numbers.
- **Crafted, not decorated.** A small, coherent palette; one accent; typography with
  hierarchy; consistent radii and spacing; motion that explains state changes and is
  disabled under `prefers-reduced-motion`.

---

## 2. Commands

| Command | Purpose |
| --- | --- |
| `npm install` | Install dependencies (Node ≥ 20; developed on Node 26) |
| `npm run dev` | Vite dev server on port 5173 + Electron with hot reload |
| `npm run build` | `tsc --noEmit` followed by `vite build` into `dist/` |
| `npm start` | `npm run build` then launch Electron against `dist/` |
| `npm run launch` | Launch Electron against existing `dist/` (no rebuild) |
| `npm run dist` | Build renderer + electron-builder `nsis` and `portable` Windows x64 artifacts in `release/` |
| `npm run dist:dir` | Build renderer + unpacked app only (`release/win-unpacked/`) |
| `npm run icons` | Regenerate `build/icon.ico`, `build/icon.png`, `build/icon-512.png`, `build/icons/*` |
| `npm run test:smoke` | Run the 50-check Playwright end-to-end smoke test |
| `node scripts/make-sample-data.mjs [dir]` | Generate the deterministic 353-file sample tree |

Useful smoke-test env vars are documented in §11 and in `README.md`.

---

## 3. Repository map

```
electron/
  main.js            Electron main process (ESM)
  preload.cjs        Sandboxed preload; contextBridge API as window.sizeTree
  scan-worker.js     worker_threads scanner (ESM)
src/
  main.tsx           React root, imports fonts + index.css
  App.tsx            App phases, IPC event wiring, theme, recents, toasts
  index.css          All styles, tokens and themes (single stylesheet on purpose)
  types.ts           Shared TS types for IPC payloads, system info, UI toasts
  electron.d.ts      SizeTreeApi interface + Window.sizeTree declaration
  hooks/useElementSize.ts   ResizeObserver-backed callback-ref hook
  lib/
    categories.ts    Category definitions, gradients, extension → category map
    format.ts        Byte/count/percent/date/duration/relative-time formatters
    model.ts         ScanModel: the read model over one scan + removal mutation
  components/        Presentational + feature components (see §7–§8)
build/
  icon.svg           Icon source of truth (512×512)
  icon.ico/.png      Generated, committed (needed by electron-builder and dev window)
  icons/             Generated intermediate PNGs (gitignored)
docs/
  screenshots/       README images (taken from the real app via the smoke test)
scripts/
  make-icons.mjs     sharp + png-to-ico pipeline
  make-sample-data.mjs  Deterministic sample directory generator
  smoke-test.mjs     Playwright Electron end-to-end checks + screenshots
index.html           Renderer HTML shell
vite.config.ts       Vite config + production-only CSP injection plugin
tsconfig.json        Strict TS config for src/
package.json         Scripts, dependencies, electron-builder config
```

`dist/` and `release/` are generated and ignored. `package-lock.json` is committed.
`build/icons/` is regenerated by `npm run icons` and ignored.

---

## 4. Runtime architecture

Four processes/contexts, with strict boundaries:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ Renderer (Chromium, sandboxed, contextIsolation, no Node integration)       │
│ React 19 + TypeScript. Owns all UI state and the ScanModel after a scan.    │
│ Talks to the OS only through window.sizeTree (preload bridge).             │
└──────────────────────────────▲──────────────────────────────────────────────┘
                               │ contextBridge (structured-clone-safe values)
┌──────────────────────────────┴──────────────────────────────────────────────┐
│ Preload (sandboxed CommonJS)                                                │
│ Wraps ipcRenderer.invoke / ipcRenderer.on; exposes callbacks + unsubscribe. │
└──────────────────────────────▲──────────────────────────────────────────────┘
                               │ IPC (structured clone; typed arrays preserved)
┌──────────────────────────────┴──────────────────────────────────────────────┐
│ Main process (Node, Electron)                                               │
│ Owns BrowserWindow, menu, native dialogs, shell, clipboard, window controls │
│ overlay, single-instance lock, and the active scan worker lifecycle.        │
└──────────────────────────────▲──────────────────────────────────────────────┘
                               │ worker_threads messages (transferList buffers)
┌──────────────────────────────┴──────────────────────────────────────────────┐
│ Scan worker (Node worker thread)                                            │
│ Synchronous DFS; builds columnar arrays; posts throttled progress; returns  │
│ one payload with typed arrays whose buffers are transferred.                │
└─────────────────────────────────────────────────────────────────────────────┘
```

Why this split:

- The **worker** keeps multi-second scans off both the UI thread and the main process.
  Terminating a worker cancels a scan instantly even inside a blocking syscall loop.
- The **main process** is a thin privileged broker. It never touches scan results
  after forwarding them, so large payloads are not retained twice.
- The **preload** exposes only named functions — never raw `ipcRenderer` — so the
  renderer cannot reach arbitrary channels.
- The **renderer** remains a normal React app. `ScanModel` is plain TypeScript, making
  layout, aggregation, sorting and deletion logic easy to reason about and test.

---

## 5. End-to-end scan lifecycle

1. **Start.** `HomeView` (or a recent card / quick folder / drive card) calls
   `onStartScan(path)`. `App.startScan` sets `phase = 'scanning'`, clears progress,
   stores the raw target (for the scanning header), and awaits
   `window.sizeTree.startScan(target)`.
2. **Validate (main).** `handleScanStart` trims, strips one pair of surrounding double
   quotes (for Explorer's “Copy as path”), expands `~` / `~/` to the user's home
   directory, and resolves with `path.resolve`. It `statSync`s the target:
   - missing → `{ ok: false, error: "We couldn't find …" }` (renderer returns to the
     previous phase and shows an error toast);
   - file → `{ ok: false, error: "That path points to a file…" }`;
   - directory → stop any active worker silently, spawn a new `Worker` with
     `workerData.rootPath`, store it as `activeWorker`, wire message/error/exit
     handlers, and return `{ ok: true }` immediately.
3. **Scan (worker).** See §6. Progress messages are throttled to ≥110 ms. On
   completion the worker posts `{ type: 'done', payload }` with all typed-array
   buffers in the transfer list.
4. **Forward (main).** `done` → renderer event `scan:complete` with the payload.
   `error` → `scan:error` with `{ message }`. Worker listeners are removed and the
   worker is terminated/released. Cancellation (`scan:cancel`) removes listeners,
   terminates the worker, and sends `scan:cancelled`. Starting a new scan silently
   stops the previous one.
5. **Consume (renderer).** `App`'s `onScanComplete` creates `new ScanModel(payload)`,
   stores it in state and `modelRef`, bumps `revision` and `scanNonce`, sets
   `phase = 'results'`. `scanNonce` is used as the React `key` of `ResultsView`, so
   every new scan remounts the results UI at the root folder with clean local state.
   The root is added to recents (deduped case-insensitively, max 5). If the scan
   recorded inaccessible items, a warning toast reports the count.
6. **Cancel / error while scanning from existing results.** `ResultsView` unmounts
   during scanning, but `App` keeps the previous `modelRef`. On cancel or error the
   app returns to `phase = 'results'` with the old model (remounted fresh) and shows
   an info/error toast. If there was no previous model, it returns to `home`.
7. **Scan menu shortcut.** The hidden application menu binds `Ctrl+N` → sends
   `app:new-scan` → renderer sets `phase = 'home'` only if not currently scanning
   (checked via `phaseRef`). New scan button in results does the same.

---

## 6. Scanner deep dive (`electron/scan-worker.js`)

### Algorithm

- Depth-first traversal using synchronous `fs.readdirSync(dir, { withFileTypes: true })`
  and `fs.lstatSync(fullPath)` for file sizes/mtimes and folder mtimes. Synchronous
  calls are intentional: for tens of thousands of entries they avoid millions of
  promise allocations and keep the worker self-contained. (17,156 files / 1,395
  folders scanned in ~0.5 s on the dev machine.)
- **Symlinks and junctions are skipped** (`dirent.isSymbolicLink()` and a second
  `lstat.isSymbolicLink()` check after stat to guard against races and reparse
  points). This prevents cycles and double counting. Skipped links are counted in
  `skippedLinks`.
- Entries that are neither files nor directories (devices, sockets, etc.) are counted
  in `skippedSpecial` and ignored.
- If `readdirSync` fails, the error is recorded and the folder is treated as empty.
  If the **root** cannot be read, the worker sends `{ type: 'error', message }`
  instead of a partial result. Other per-entry `lstat` failures are counted and
  skipped.
- `errors[]` stores the first 50 failures (`{ path, message }`); `errorCount` counts
  all of them. `message` prefers `err.code` (e.g. `EACCES`, `EPERM`).

### Node table (columnar / structure-of-arrays)

Every node gets an incrementing numeric id. All arrays are aligned by index.

| Array | Runtime type | Meaning |
| --- | --- | --- |
| `names` | `string[]` | Base name (not full path). Full paths are reconstructed lazily in the renderer. |
| `kinds` | `Uint8Array` | `0` = folder, `1` = file |
| `sizes` | `Float64Array` | Logical bytes. For folders: sum of all files in subtree. |
| `mtimes` | `Float64Array` | Last-modified time (ms since epoch), `0` if unknown |
| `parents` | `Int32Array` | Parent node id; root is `-1` |
| `firstChild` | `Int32Array` | First child in size-sorted child chain, `-1` if leaf |
| `nextSibling` | `Int32Array` | Next sibling in the parent's child chain, `-1` if last |
| `childCount` | `Uint32Array` | Number of direct children (files + folders) |
| `fileCounts` | `Uint32Array` | Files in subtree (file node = 1; folder = sum of children) |
| `folderCounts` | `Uint32Array` | Folders in subtree **including the folder itself** (file = 0) |
| `subtreeSizes` | `Uint32Array` | Total node count in subtree including self |

### Invariants (rely on these!)

1. **Root is id `0`** and is always a folder (`kinds[0] === 0`, `parents[0] === -1`).
2. **Parent ids are smaller than child ids.**
3. **Pre-order contiguity:** a folder is created immediately before its descendants
   are scanned, so the ids `[id, id + subtreeSizes[id])` are exactly that folder's
   subtree in the original discovery order. Child-chain reordering does **not** move
   ids, so contiguity survives. This is what powers fast subtree aggregation and
   deletion.
4. **Children are linked largest-first.** After a directory's children are scanned,
   its local `childIds` array is sorted by size descending; ties put folders before
   files, then natural name order (`localeCompare(..., { numeric: true })`). Links
   are written only after every child's totals are final.
5. **Counts include descendants:** `folderCounts[id]` always includes `id` itself, so
   subfolders shown in UI are `folderCounts[id] - 1`. Root displayed folder total is
   `folderCounts[0] - 1`.
6. **`subtreeSizes`** = 1 + Σ children subtree sizes.

### Payload

```ts
interface ScanPayload {
  rootPath: string;       // absolute, resolved
  rootName: string;       // basename, or "C:\" / "/" for a drive/fs root
  scannedAt: number;      // Date.now() at finish
  durationMs: number;
  skippedLinks: number;
  skippedSpecial: number;
  errorCount: number;
  errors: { path: string; message: string }[];
  nodes: { /* the 11 arrays above */ };
}
```

Root naming: `path.parse(rootPath).root === rootPath ? rootPath : path.basename(rootPath)`.

### Progress & test hook

- Progress message: `{ type: 'progress', rootPath, currentPath, files, folders, bytes, elapsedMs }`.
  `folders` here counts non-root folders discovered so far. Posting is attempted every
  8 processed entries but gated to at most every 110 ms, checked at directory end too.
- **Test hook:** if `process.env.SIZETREE_SMOKE_SCAN_DELAY_MS` is set to a positive
  number, the worker sleeps (using `Atomics.wait` on a `SharedArrayBuffer`) up to 8 ms
  per entry until that much elapsed scan time has passed. This lets the smoke test
  screenshot the progress UI and test cancellation. It is never set in normal use;
  do not remove it unless the smoke test is updated. The smoke test toggles it at
  runtime via `electronApp.evaluate` on the main process.

---

## 7. IPC, preload & main process

### Channels

| Channel | Direction | Payload → Result | Notes |
| --- | --- | --- | --- |
| `app:get-system-info` | invoke | `()` → `SystemInfo` | Home screen data |
| `app:pick-folder` | invoke | `(defaultPath?)` → `string \| null` | Native directory picker |
| `scan:start` | invoke | `(rawTarget)` → `{ ok, error? }` | Validation; completion arrives via event |
| `scan:cancel` | invoke | `()` → `void` | Kills active worker; emits `scan:cancelled` if one existed |
| `app:copy-text` | invoke | `(text)` → `boolean` | Uses Electron `clipboard` (more reliable than web clipboard on `file://`) |
| `shell:open` | invoke | `(path)` → `string` | `shell.openPath`; empty string = success, else error message |
| `shell:reveal` | invoke | `(path)` → `void` | `shell.showItemInFolder` |
| `shell:trash` | invoke | `(path)` → `{ ok, error? }` | `shell.trashItem`; rejects drive/share roots |
| `window:set-titlebar-theme` | send | `{ color, symbolColor }` | Validated hex colors; `win.setTitleBarOverlay({ height: 48 })` |
| `scan:progress` | event | `ScanProgress` | Main → renderer |
| `scan:complete` | event | `ScanPayload` | Main → renderer |
| `scan:error` | event | `{ message }` | Main → renderer |
| `scan:cancelled` | event | `undefined` | Main → renderer |
| `app:new-scan` | event | `undefined` | From menu `Ctrl+N` / File → New scan |

### `window.sizeTree` (preload.cjs)

`getSystemInfo`, `pickFolder`, `startScan`, `cancelScan`, `copyText`, `openPath`,
`revealItem`, `trashItem`, `setTitleBarTheme` plus event subscriptions
`onScanProgress`, `onScanComplete`, `onScanError`, `onScanCancelled`, `onNewScan`.
Each `on*` returns an unsubscribe function. Listener callbacks are wrapped in
try/catch so a renderer bug never breaks the IPC listener cleanup. The full TS
contract lives in `src/electron.d.ts`. If you add a channel, update: main handler,
preload method, `electron.d.ts`, and this table.

### Main window & system info

- `BrowserWindow`: 1480×940 default, clamped to the primary display's work area minus
  48 px; minimum 1120×700. Hidden title bar with `titleBarOverlay` height 48:
  dark `#0a0f1c` / `#cbd5e1`, light `#f4f6fb` / `#334155`. Background `#070b14`.
- `show: false` until `ready-to-show`. In production loads `dist/index.html`; in dev
  loads `VITE_DEV_SERVER_URL`. `setWindowOpenHandler` denies new windows;
  `will-navigate` blocks navigation except the dev origin (dev) or `file://` (prod).
- Single-instance lock; a second launch restores and focuses the first window.
- `listDrives()` (Windows only): iterates letters in order `C…Z, A, B`, calls
  `fs.statfsSync('X:\\')`, computes `total = blocks * bsize`, `free = bavail * bsize`.
  Missing/not-ready drives and zero-size results are skipped.
- `getQuickFolders()`: `app.getPath()` for desktop, downloads, documents, pictures,
  videos, music; keeps existing directories, dedupes case-insensitively, preserves
  order. Missing folders are omitted so home adapts to the machine.
- Hidden application menu (auto-hidden, `setMenuBarVisibility(false)`) is kept so
  native accelerators for Edit roles (copy/paste etc.) and `Ctrl+N` work. `File → New
  scan`, `Edit` roles, `View` roles.
- Icon: `build/icon.ico` (fallback `build/icon.png`) if present; packaged exe uses the
  embedded icon.

### Security posture

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`,
  `webSecurity: true`, `spellcheck: false`.
- Preload never exposes `ipcRenderer`; only fixed methods.
- Main validates/normalizes every path argument before use. `shell:trash` resolves
  the path and refuses anything whose `path.dirname(resolved) === resolved` (drive or
  UNC share root). The renderer *also* refuses to request trashing the scan root or
  any node with id 0.
- Production CSP is injected at build time by a Vite plugin in `vite.config.ts`
  (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src
  'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none';
  base-uri 'self'`). `style-src` needs `'unsafe-inline'` because tiles rely on inline
  CSS custom properties/positions. Dev mode deliberately has no CSP meta because
  Vite/React Refresh inject inline scripts for HMR.
- Renderer never fetches external URLs; fonts are bundled.

---

## 8. Renderer data layer — `ScanModel` (`src/lib/model.ts`)

A single `ScanModel` wraps one `ScanPayload` and owns all read logic plus the one
mutation (`removeNode`). Views must go through its methods rather than poking arrays
directly, so caches and invariants stay consistent.

### Public surface

| Method / getter | Behavior |
| --- | --- |
| `totalSize`, `totalFiles`, `totalFolders` | Root totals (`totalFolders = folderCounts[0] - 1`). Dynamic after removal. |
| `isAlive(id)` | Not flagged removed |
| `nameOf`, `sizeOf`, `mtimeOf`, `parentOf`, `kindOf`, `isFolder`, `categoryOf`, `extensionOf` | Node accessors |
| `childCountOf(id)`, `fileCountOf(id)`, `folderCountOf(id)` | Direct child count / descendant files / descendant folders (excluding self) |
| `childrenOf(id)` | Direct children in chain order, skipping removed; cached |
| `pathIds(id)` | `[0, …, id]` root-to-node chain (for breadcrumbs, ancestors) |
| `pathOf(id)` | Full absolute path, reconstructed lazily and cached (root special-cased) |
| `relativePathFrom(ancestor, id)` | Path relative to an ancestor, e.g. `Projects\app\dist` (direct child → name) |
| `covers(ancestor, node)` | True if `node` is `ancestor` or inside its subtree |
| `aggregation(scopeId)` | Subtree aggregate for the folder: categories, extensions, largest files, totals; cached |
| `search(query, filter, limit)` | Ranked name matches; cached |
| `removeNode(id)` | Unlink subtree after a successful trash; root (`0`) cannot be removed |

`separator` (`sep`) is inferred from `rootPath.includes('\\') ? '\\' : '/'`;
`pathOf` handles drive roots ending in a separator.

### Aggregation

`aggregation(scopeId)` scans the contiguous id range
`[scopeId, scopeId + subtreeSizes[scopeId])` — every descendant exactly once.

- Files only (`kinds[i] === 1`, not removed).
- Category totals via `categoryForName`, which caches extension → category through a
  module-level `Map` in `categories.ts`.
- Extension totals (empty extension stored as `'(none)'`), capped at 24 entries.
- **Largest files:** top 10 by size, kept in a sorted 10-element array; new candidates
  larger than the current 10th replace it and bubble up. No full sort.
- `categories` sorted by size descending; `totalFolders = folderCountOf(scopeId)`.
- Result object is cached per `scopeId` until invalidation. Work is O(subtree), and
  because treemap composition strips call `aggregation()` on each direct child folder,
  the union of those calls is O(descendants of current folder) — no repeated work.

### Search

- Input lowercased/trimmed; empty returns no results.
- Iterates every non-removed node (optional folder/file filter), substring match on a
  lowercased name.
- Keeps the **largest `limit` matches** using a binary min-heap keyed by node size;
  counts `totalMatches`; returns ids sorted descending by size plus
  `truncated = totalMatches > ids.length`. Complexity O(N log limit). UI asks for 300.
- Cached by `query|filter|limit`; caches cleared whenever the tree changes.

### Removal (`removeNode(id)`)

1. Reject `id <= 0`, dead nodes, or nodes without a parent.
2. Unlink `id` from its parent's `firstChild`/`nextSibling` chain; decrement the
   parent's `childCount`.
3. Walk ancestors to the root subtracting `sizes`, `fileCounts`, `folderCounts`.
4. Mark `removed[i] = 1` for `i ∈ [id, id + subtreeSizes[id])` (entire subtree;
   pre-order contiguity makes this O(subtree size) and exact).
5. Bump `revision`, clear `childrenCache`, `pathCache` (re-seed root), `aggregateCache`,
   `searchCache`.

It does **not** touch the filesystem. `ResultsView` calls `shell.trash` first and only
calls `model.removeNode(id)` after `{ ok: true }`. The caches and `revision` prop
ensure every view recomputes when React re-renders.

### Categories (`src/lib/categories.ts`)

Nine ids: `folder`, `documents`, `images`, `videos`, `audio`, `archives`, `code`,
`apps`, `other`. Each has a display label, a bright `color` (dots, bars, donut) and a
two-stop `gradient` (tiles, glyphs). Extension lists live in `EXTENSIONS` and are
compiled into `EXT_TO_CATEGORY` once at module load. `extensionOf` ignores leading-dot
files (`.env`, `.gitignore`) and trailing-dot names. To add an extension, add it to
the relevant list — nothing else needs to change. Labels are intentionally short
(“Archives”, “Apps”, “Other”) so table, donut and inspector layouts stay compact.

---

## 9. App shell & state flow (`src/App.tsx`)

- **Phase:** `home | scanning | results`. `ResultsView` is keyed by `scanNonce` so a
  new scan gives a fresh navigation state; cancel/error paths reuse the previous
  model.
- **Refs:** `modelRef` (current model for async event handlers), `phaseRef` (current
  phase for menu events), `toastIdRef`, `toastTimersRef`.
- **Theme:** `'dark'` default (or stored `sizetree.theme`). Effect writes
  `document.documentElement.dataset.theme`, persists, and calls
  `window.sizeTree.setTitleBarTheme` with the matching title bar color/symbol color.
- **Recents:** stored as `sizetree.recent.v1` JSON (`RecentScan[]`), max 5, deduped by
  lowercased path, updated on scan completion; loaded defensively (invalid entries
  dropped).
- **Toasts:** `{ id, kind, message }`; kinds `success | error | info | warning`;
  auto-dismiss in 4.6 s (errors 6.5 s); stack keeps at most 4 (drops oldest). Rendered
  app-wide by `Toasts`.
- **Event subscriptions:** one effect registers all `window.sizeTree.on*` listeners
  and gets `getSystemInfo()`; cleanup unsubscribes. Missing `window.sizeTree` (opening
  the renderer in a plain browser) renders a friendly `MissingShell` screen instead
  of crashing.
- **Theme choice:** dark is the default regardless of OS preference — it is the
  designed first impression. Toggle lives in the title bar on every screen.

---

## 10. Results view (`src/components/ResultsView.tsx`)

The orchestrator for everything after a scan. Its local state:

- `currentFolder` (starts at `0`)
- `nav: { stack: number[], index: number }` — browser-style back/forward history;
  `navigateTo(id, select?)` truncates forward entries, pushes, clears/sets selection
- `selectedId` — a file (or a folder chosen from the table); `null` means the
  Inspector shows the current folder summary
- `tab: 'treemap' | 'contents' | 'insights'`; `activeTab` is forced to `contents`
  while there is search text
- `sidebarOpen`, `inspectorOpen` (both default true; toggles live in the title bar;
  `FolderTree` also has a collapse button)
- `query` (immediate input value) + `deferredQuery = useDeferredValue(query)` passed
  to `ContentsView` so heavy searches do not block typing
- `pendingTrash` (node id in confirm dialog) and `trashing` (busy flag)

Search state rules:

- Typing the first non-whitespace character stores the previous tab
  (`tabBeforeSearchRef`) and switches to Contents. Clearing the query restores that
  tab. Clicking any tab while a query is active clears the query and activates the
  clicked tab. Clicking the already-active Contents tab while searching simply exits
  search within Contents.
- `ContentsView` decides “search mode” from `deferredQuery.trim()`, so there can be a
  frame where the toolbar says search but the table still shows folder contents; that
  is harmless.
- **Opening a search result** (double-click): clears query without restoring the
  previous tab first; for a folder, navigates into it using the previous tab if it was
  Treemap/Insights, otherwise Treemap; for a file, navigates to its parent, selects the
  file, and shows Contents + Inspector.
- **Insights → largest file** clears search, switches to Contents, navigates to the
  file's parent, selects it, opens Inspector.
- **Breadcrumbs** come from `model.pathIds(currentFolder)`; the crumbs container
  scrolls to the right end on navigation. Back/Forward/Up buttons live in the toolbar.
  History entries are filtered if deletion removes nodes.

Other callbacks:

- Selecting anything sets `selectedId` and auto-opens the Inspector if it was hidden.
- `handleReveal` → `shell.revealItem(pathOf(id))`; `handleOpen` → `shell.openPath`
  with an error toast if a non-empty error string returns; `handleCopyPath` →
  `copyText` + toast.
- **Trash flow:** `handleConfirmTrash` → `shell.trashItem(path)`. On failure: toast,
  close dialog, keep state. On success: compute whether the current folder or the
  selection is inside the removed subtree (`model.covers`), call `model.removeNode`,
  notify App (`revision++`), then:
  - if the current folder was removed: jump to its parent (or root), clear selection,
    reset history to `[target]`;
  - else clear selection if it was inside; filter dead entries out of history while
    preserving the current position.
  Finally close dialog and show `Moved “name” to the Recycle Bin · N reclaimed`.

Layout: title bar (search + panel toggles + theme + New scan) → `.results-body`
containing `FolderTree` (conditional) / `.workspace` / `Inspector` (conditional).
Workspace contains `StatsStrip` and `.work-panel` (tabs, toolbar, view). The confirm
dialog is rendered last as an overlay.

---

## 11. View components

### `TreemapView.tsx`

- **Data:** `items` memo over `[model, currentFolder, revision]`. Children with
  `size <= 0` are skipped. Up to `MAX_TILES = 260` tiles; the overflow is aggregated
  into a non-interactive pseudo tile named “Other items” (`category: 'other'`,
  `pseudo: true`). Each folder tile also computes its subtree aggregation once to
  attach `comp` (top 5 category colors with percentage widths) and `folderFiles` for
  the tooltip. Pseudo tiles get none.
- **Layout:** `d3-hierarchy` `hierarchy` with a synthetic root and `.sum(item.size)`,
  sorted by value descending; `treemap().tile(treemapSquarify.ratio(1)).size([w,h])
  .round(true).paddingInner(4).paddingOuter(4)`. Stage dimensions come from
  `useElementSize` (ResizeObserver callback ref), so layout reflows on window/panel
  resize. `leaf.x0..y1` are cast via `HierarchyRectangularNode` (type definitions
  return base nodes from `.leaves()`).
- **Tile tiers** by pixel size: `xl` (w≥168, h≥90), `lg` (w≥112, h≥60), `md`
  (w≥82, h≥46), `sm` (w≥54, h≥25), `tall` (w≥20, h≥72 and h≥2w), else `xs` (no
  label). `tall` renders a rotated vertical spine label (name + size) with
  `writing-mode: vertical-rl; rotate(180deg)`. `xl` shows icon, name, big size, % pill;
  `lg`/`md` show name + size; `sm` shows name only.
- **Folder styling:** indigo gradient + repeating diagonal stripe overlay.
  `.tile-comp` is a 4px-tall stacked bar at the bottom of folder tiles (hidden on
  `xs`/`tall`). Tiles with composition get extra bottom padding so text clears it.
- **Rendering:** each tile is an absolutely positioned `<button>` inside
  `.treemap-layer` (keyed by `currentFolder` for a subtle enter animation).
  `Tile` is wrapped in `React.memo`; the parent passes stable callbacks
  (`useCallback`) and the tile object from the layout memo, so tooltip mouse-moves do
  not re-render all tiles.
- **Interaction:** folder tile click → `onNavigate(id)`; file click → `onSelect(id)`;
  pseudo tile click → no-op; blank layer mousedown clears selection. Clicking any tile
  clears hover state so the tooltip does not linger. Hover state carries the tile +
  pointer coordinates; the tooltip is rendered through `createPortal` to
  `document.body` to escape overflow clipping, positioned fixed and clamped to the
  viewport. It shows name/“N smaller items”, full path, size, share of current folder,
  and a hint (folder shows file count + “click to open”; files show category +
  extension + “click to inspect”).
- **Legend:** categories present among the rendered items (folders as “Folders”, files
  by category, pseudo tail counted under “Other”) with dots and totals.
- **Empty states:** no children → “This folder is empty”; only zero-byte items →
  “No space used here”; both offer “Go up one level” when not at root.
- **Known tradeoff:** this is a one-level drill-down treemap. If one subfolder owns
  99% of a directory, the map shows one big folder tile (its strip hints at content);
  the sidebar/Contents/Insights show the rest. A nested treemap mode is on the roadmap.
  Do not try to “fix” this by skewing sizes.

### `ContentsView.tsx`

- Container element with `container-type: inline-size`; column visibility responds to
  its own width via `@container` (type hidden ≤760px, share ≤580px, modified ≤480px).
  Use the container width, not just window media queries, because sidebars toggle.
- **Two modes:** search (`query.trim()` non-empty) uses `model.search(term, filter,
  300)` and shows paths as subtext; normal mode lists `model.childrenOf(currentFolder)`
  filtered by `filter` (`all | folder | file`).
- **Sorting:** `sort { key: 'name' | 'type' | 'size' | 'pct' | 'modified', dir }`.
  Default size descending. Clicking a new column picks a sensible default direction
  (name/type asc, others desc); clicking again flips. Tie-break by natural name.
  Search results are ranked top-300 by size first, then re-sorted locally.
- **Rows:** `RowItem` precomputes category, ext, typeLabel, pct (basis = current folder
  size, or root size in search) and search parent paths. Search subtext uses
  `relativePathFrom(0, parent)` (root name for direct children); full path is in the
  title tooltip.
- **Caps:** normal mode shows at most 500 rows; search shows up to 300. A footnote
  explains truncation (“Showing the first 500 of N items…”; “Showing the 300 largest
  matches…”). The table scrolls independently; scroll resets on folder/query/filter/
  sort change.
- **Interactions:** single click selects (folder or file); double-click opens: in
  normal mode folder → `onEnterFolder`, file → `onOpenFile`; in search mode both go
  through `onOpenSearchResult`. The trailing hover button (FolderOpen icon) reveals
  in Explorer for any row; stopPropagation prevents selection/double-click side
  effects.
- **Empty states:** differentiate search no-results, search with filter mismatch, truly
  empty folder, and filter-hides-everything; actions are offered inline (“Clear
  search”, “Show all items”, “Search all item types”, “Go up one level”). The meta
  row and filter control remain visible even when empty so the user can recover.
- **Type column:** category label + small uppercase extension chip. Extensions are
  shown in full (CSS/column width handles overflow); no truncation in JS.

### `InsightsView.tsx`

- Container-scrolls (`insights-wrap` has `container-type: inline-size`). Grid shows
  2 columns above 720px container width and 1 column below. Cards stretch to equal
  height per row; donut content centers vertically.
- **Scope = current folder subtree.** Calls `model.aggregation(currentFolder)`.
- **Card 1 — Storage by type:** SVG donut with `R = 64` in a 180 viewBox, gap 2.5px
  between segments when more than one slice. Each `<circle>` uses
  `strokeDasharray = [len, C-len]` and `strokeDashoffset = -(start + gap/2)` inside a
  `rotate(-90)` group. Hovering a segment or legend row sets `active`: that segment
  thickens (21→27), others dim to 0.3, center text swaps from total to that
  category's size/label. Empty state shows a neutral ring and “0 B / no files”.
  `CategoryDonut` is local to this file.
- **Card 2 — Biggest folders:** up to 6 immediate child folders; row button shows
  icon, name, size + share of scope, proportional bar; click navigates into the folder
  (stays in Insights so you can keep digging). Empty state explains there are no
  subfolders.
- **Card 3 — Top extensions:** first 8 entries of `aggregate.extensions`, bar scaled
  relative to the largest extension, colored by category, with file count and size.
- **Card 4 — Largest files:** first 8 entries of `aggregate.largest`; shows rank `01…`,
  category glyph, name, relative path (or category label when the file is a direct
  child), size, hover arrow. Click jumps to Contents with that file selected/open in
  Inspector (`handleOpenLargest` in ResultsView). Empty state when no files.
- Relative paths use `model.relativePathFrom` and are truncation-safe (`title` often
  carries extra context on the source cards).

### `FolderTree.tsx`

- Renders only **folders**, starting at root. `expanded: Set<number>` starts `{0}`.
- Whenever `currentFolder` changes, all of its ancestors are added to `expanded` so
  the active row can be shown; the active row is scrolled into view when outside the
  viewport (centered), tracked by `lastScrolledRef` so manual scrolling isn't fought.
- Flattening is recursive DFS from root over `childrenOf(id)` filtered to folders,
  only descending into expanded folders. A folder has a chevron iff
  `folderCountOf(id) > 0` (any descendant folder implies at least one immediate
  folder child).
- **Virtualization:** fixed `ROW_H = 34`; rows are absolutely positioned via
  `transform: translateY(index * 34px)` inside a spacer of total height. Visible
  window = scrollTop/height ± overscan (6 above, 8 below). A ResizeObserver keeps
  viewport height current.
- Row shows chevron (rotates 90° when open; `stopPropagation` so it doesn't navigate),
  open/closed folder icon, name, formatted size, and a 2px usage bar relative to the
  parent folder's size. Active row gets accent inset bar + soft accent background.
  Single click navigates; double-click toggles children. **No files are listed.**
- Header shows folder count pill and a collapse-sidebar button. Footer shows scan
  duration, inaccessible-item warning, and skipped-link note when relevant.

### `Inspector.tsx`

- Target = `selectedId` if alive, else `currentFolder`. `selected` controls whether
  a close (X) button appears and whether the tag reads “Folder summary”. Selection
  state lives in `ResultsView`; Inspector is purely presentational and calls back.
- Identity block (gradient glyph with folder pattern, name clamped to 2 lines, kind).
  Path row with copy-to-clipboard button. Size card with large number, share-of-scan
  bar, and caption (`x% of parent · y% of scan` for folders; `share of folder · share
  of scan` for files).
- Facts: folders show Type, Files, Subfolders, Modified; files show Type (EXT ·
  Category), Located in (parent name), Modified; an odd last fact spans both columns.
- Folders also get “What's inside”: `aggregation(targetId).categories` top 4 + one
  “Other types” slice; stacked bar and rows with color dot, label, size, percentage.
  No sized files → explanatory placeholder.
- Actions: primary button is contextual — selected folder → “Open folder”
  (navigates in-app); current folder → “Open in Explorer”; file → “Open file”. Second
  button always “Reveal” in Explorer. Below: “Move to Recycle Bin” (hidden for node 0,
  replaced by a protection note) and a small caption about reclaiming space once the
  Recycle Bin is emptied. `margin-top: auto` pins actions to the bottom when content
  is short.

### `HomeView.tsx`

- Hero copy + command bar (path input with FolderOpen icon, Browse button calling
  `pickFolder(pathInput || defaultPath)`, Analyze submit button). Empty submit focuses
  the input and shows an inline error + hint; hint otherwise explains “Copy as path”.
- Hero preview art on the right is decorative CSS grid tiles in a hardcoded dark
  “window” with two floating chips; hidden below 980px. It intentionally stays dark
  in both themes as a product illustration.
- “This PC” drive cards: free/total, used bar with tone thresholds (`critical` ≥ 88%,
  `warn` ≥ 72%, else `ok`). Click scans the drive root.
- “Jump to a folder” quick cards from `systemInfo.quickFolders` with icon + tone map
  (`desktop` indigo/Monitor, `downloads` sky/Download, `documents` teal/FileText,
  `pictures` pink/Image, `videos` orange/Film, `music` violet/Music). Fallback icon
  FolderOpen/indigo.
- “Recent scans” cards (if any): name, size, files, relative time; click rescans.
- Footer privacy note. If a result model exists, a “Back to last scan” link appears in
  the hero topline.

### `ScanningView.tsx`

- Mounted fresh per scan (`phase === 'scanning'`), so its `startRef = Date.now()` and
  local 100ms elapsed timer start at zero. Props: raw target path, latest
  `ScanProgress | null`, theme handlers, cancel callback.
- `useEasedNumber(bytes, 260)` eases the big byte counter with
  `1 - (1-t)^3` over rAF whenever progress updates; the ref holds the current display
  value so retargeting mid-animation starts smoothly from where it is.
- Shows orb with two counter-rotating conic-gradient rings + gradient core, eyebrow,
  basename title, monospace root path, “Discovered so far” big counter, three stats
  (Files, Folders, Elapsed), indeterminate shimmer progress bar, current path tail
  (tail-truncated to 92 chars in JS + CSS ellipsis), Cancel button, and a rotating tip
  every 4.6s (5 tips; fade/slide keyed by index). `title` attributes keep full paths.

### `StatsStrip.tsx`

Four cards over whole-scan totals: Total size (+ root name), Files (+ average file
size), Folders (+ scan duration), Largest file (+ file name, computed from
`aggregation(0).largest[0]`). The strip is a container query context: below 680px
icons and font sizes shrink; below 560px icons hide so numbers still fit. After
deletion, `revision` recomputes the aggregate, so the largest file and totals update.

### `ConfirmDialog.tsx`

Overlay with blurred backdrop; `role="alertdialog"`, `aria-modal`, labelled by the
title. Shows icon, title “Move to Recycle Bin?”, explanation, item card (gradient
glyph, name, detail line), path, and an amber note for folders about contents being
removed from the map immediately and reclaimed when the bin is emptied. Focus goes to
Cancel on mount; Escape cancels unless busy; backdrop click cancels unless busy;
buttons disabled while busy; confirm button shows a spinner and “Moving…”. The helper
`categoryDetailLine(...)` builds the “2 files · 1 subfolder · 6.01 MB” /
“MP4 · Videos · 38.0 MB” detail line (omits zero subfolders). It is exported from this
file and used by `ResultsView`.

### `Toasts.tsx`, `TitleBar.tsx`, `Logo.tsx`, `CategoryIcon.tsx`

- `Toasts` renders the fixed bottom-right stack with kind icons (Check, Info,
  TriangleAlert), message, close button; `role="status" aria-live="polite"`.
- `TitleBar` is the drag region (`-webkit-app-region: drag`; interactive children are
  no-drag) with brand mark/name on the left, flexible center slot, and actions on the
  right. Right padding reserves room for the native window controls
  (`--wco-w: 142px`). `ThemeToggle` is a named export.
- `Logo` is an inline SVG mark whose gradient id is derived from `useId()` so multiple
  logos never collide.
- `CategoryIcon` maps category ids to Lucide icons (Folder, FileText, Image, Film,
  Music, Archive, Code2, Package, File).

---

## 12. Design system & CSS

All styling lives in `src/index.css` (one stylesheet, roughly grouped by feature and
heavily commented with section banners). Tokens are defined on
`[data-theme='dark']` / `[data-theme='light']` and the attribute is set on
`<html>`.

### Tokens (high level)

- **Surfaces:** `--bg-top` title bar, `--bg` workspace/screen background, `--surface`
  panels/cards, `--surface-2` nested cards/inputs/headers, `--surface-3` tracks/chips,
  `--surface-4` hover chips, `--panel` sidebar/inspector, `--tab-active`.
- **Text:** `--text` primary, `--text-2` secondary, `--text-3` muted.
- **Accent:** `--accent` indigo (`#7c8cff` dark / `#4f46e5` light), `--accent-soft`,
  `--accent-text`; primary buttons use gradient `--btn-primary-from/to`.
- **Status/semantic:** `--green`, `--amber`, `--sky`, `--violet`, `--danger-text/bg/border`.
- **Elevation:** three shadows from tiny card to modal. Dark shadows are deep and
  soft; light shadows are low-opacity slate.
- **Treemap surface:** `--treemap-bg` dark navy `#070d19` / light `#e7ecf5`; tile
  gradients themselves are theme-independent (white text everywhere).
- **Tones:** `.tone-indigo`, `.tone-sky`, `.tone-violet`, `.tone-amber`, `.tone-teal`,
  `.tone-pink`, `.tone-orange`, `.tone-emerald` define soft icon-tile pairs, with
  light-theme overrides. Note: drive cards reuse `.tone-ok`, `.tone-warn`,
  `.tone-critical` with different semantics (progress color); don't mix those names
  with the icon tones.

### Typography

- Body: `Inter Variable`; headings, big numbers, brand, card titles: `Manrope
  Variable`; code/paths: `Cascadia Code` with Consolas/ui-monospace fallbacks.
- Font files are bundled via `@fontsource-variable/inter` and
  `@fontsource-variable/manrope` (imported in `main.tsx`). No network fonts.
- Numbers use `font-variant-numeric: tabular-nums` wherever values tick or align.

### Visual language

- Radii: 7–11px controls/tiles, 13–18px cards/panels, 20–24px dialogs/cards on hero.
- Primary buttons/toggles: indigo→violet gradient, subtle inset highlight + colored
  glow shadow. Danger: rose gradient (confirm) or soft danger ghost (inspector).
- Treemap tiles: category gradients `135deg`, inset top highlight, hover brightness +
  inset ring via `::after`, selected white inset ring + outer glow; folder tiles add
  repeating diagonal stripes.
- Folder category gradient `#3730a3 → #5b63e8` with pattern is reused for the
  inspector glyph (`.has-pattern`). The icon tiles in tables/legends reuse the same
  gradients and bright category colors so a color always means the same category.
- Background atmosphere: home and scanning screens layer radial glows over `--bg`;
  home adds a faint blueprint grid masked to the top area. Panels in results are
  opaque surfaces with 1px borders for legibility while scanning through data.

### Layout & responsiveness

- App uses a column flexbox: title bar (48px) + screen content. Every scroll area is
  `min-height: 0` + `overflow: auto` as needed.
- Results grid: sidebar 284px + flexible workspace + inspector 304px, separated by
  1px borders. Hiding a panel removes it from layout; workspace and tables expand.
- `ContentsView` and `InsightsView` are **size containers** (`container-type:
  inline-size`) driving column visibility and grid collapse; `StatsStrip` is a
  container for its card compaction. These react to panel toggles, not just window
  size. Window media queries hide the tab hint under 1320px, hide the scope-pill
  suffix under 1360px, and stack/reflow home below 980/720px.
- Titlebar reserves `--wco-w + 6px` on the right for native controls and avoids
  overlapping hit areas (drag region vs. no-drag controls).

### Motion

- Short, purposeful transitions (0.12–0.2s) on hover/border/background; treemap layer
  fade/scale-in 0.28s; card stagger 0.35s; dialog/toast slide-in; scan orb spin and
  progress shimmer; floating preview chips. `prefers-reduced-motion: reduce` collapses
  all CSS animation/transition durations to effectively zero. The JS byte counter
  still eases (it is data feedback, not decoration).

### CSS gotchas

- `.tile-comp` (composition strip) is positioned inside the tile; padding-bottom is
  adjusted per tier via `.tile-*.has-comp`. If you change tier padding, check the
  strip doesn't collide with text.
- Hidden `<col>` elements and matching `th`/`td` are toggled via `.col-type`,
  `.col-share`, `.col-modified` classes inside `@container` rules. All three must
  carry the class.
- `.map-tooltip` is portaled to `body`; keep it out of transformed/animated ancestors
  and keep `pointer-events: none`.
- Inline CSS custom properties on tiles (`--tile-from`, `--tile-to`) drive gradient
  backgrounds; folder stripes layer a repeating gradient in CSS.
- The app disables text selection globally for an app-like feel; paths and dialog
  paths opt back in with `.selectable` (and inspector/dialog path classes). Inputs
  remain selectable by default.

---

## 13. Build, packaging & icons

### Vite (`vite.config.ts`)

- `base: './'` so the production build works from `file://` inside Electron.
- `build.outDir = 'dist'`, `emptyOutDir: true`, `target: 'chrome130'` (Electron 45's
  Chromium is newer; this keeps output modern).
- `sizetree-prod-csp` plugin (`apply: 'build'`) injects the CSP `<meta>` into
  `dist/index.html` only. Dev has no CSP because React Refresh needs inline scripts.
- Output observed: `dist/index.html`, one CSS bundle (~69 kB), one JS bundle
  (~308 kB), and font woff2 subsets (~16 files). Build takes under a second.

### electron-builder (in `package.json` → `build`)

- `appId: com.sizetree.app`, `productName: SizeTree`, output directory `release/`,
  build resources `build/`, license MIT, copyright “Copyright © 2027 SizeTree”.
- `files`: `dist/**/*`, `electron/**/*`, `package.json`.
- **`asar: false`** deliberately: worker_threads starts `electron/scan-worker.js`
  from `new URL('./scan-worker.js', import.meta.url)`, and keeping files on disk
  avoids any asar loader edge cases. electron-builder logs a warning about asar being
  disabled — that is expected and accepted; revisit only if you also configure
  `asarUnpack` and verify the packaged scan flow.
- Windows targets: `nsis` x64 (assisted installer, choosable directory, desktop +
  Start-menu shortcuts, artifact `SizeTree-Setup-${version}.exe`) and `portable` x64
  (`SizeTree-Portable-${version}.exe`). Icon: `build/icon.ico`.
- No code signing configured; builds are unsigned. Do not add certificates/secrets to
  the repo.
- `release/win-unpacked/SizeTree.exe` is the unpacked app (useful for testing with
  `SMOKE_EXE`).

### Known packaging note: portable startup

The portable executable is an NSIS self-extractor: it unpacks ~404 MB of app files
into `%TEMP%\<random>\` and then runs `SizeTree.exe`. On the dev machine this first
launch took roughly 50–55 seconds (likely real-time antivirus scanning hundreds of
new files); subsequent launches still re-extract. It is functional (verified with a
manual launch and window title check) but slow, which is why the README recommends the
installer. Playwright cannot attach to the NSIS stub with `_electron.launch`
(connection times out before a window appears), so automated packaged testing uses
`release/win-unpacked/SizeTree.exe`.

### Icons

- Source: `build/icon.svg` (rounded-square indigo→cyan gradient, three white rounded
  treemap tiles with a drop shadow). Keep the logo mark consistent with
  `src/components/Logo.tsx` (same tile geometry).
- `npm run icons` uses `sharp` at density 384 to rasterize SVG → PNG sizes
  `[256, 128, 64, 48, 32, 24, 16]` into `build/icons/`, writes `build/icon.png`
  (256) and `build/icon-512.png`, then `png-to-ico` creates a multi-size
  `build/icon.ico`. Commit `icon.ico`, `icon.png`, `icon.svg`; `build/icons/` is
  ignored.

---

## 14. Testing & QA

### Automated smoke test (`scripts/smoke-test.mjs`)

- Launches the Electron app with Playwright's `_electron` (dev tree `args: ['.']`, or
  a packaged exe when `SMOKE_EXE` is set), with `VITE_DEV_SERVER_URL` and
  `ELECTRON_RUN_AS_NODE` removed from the env so production `dist/` is loaded.
- Collects `pageerror` and console `error` messages — any makes the run fail.
- Uses `scripts/make-sample-data.mjs`'s output (default
  `%TEMP%/sizetree-sample`, override with `SMOKE_SAMPLE`) and creates/deletes its own
  fixture `%TEMP%/sizetree-smoke-trash` each run.
- Screenshots go to `SMOKE_OUT` (or `%TEMP%/sizetree-smoke`); old PNGs there are
  deleted at start. `SMOKE_VISUAL=0` skips screenshots.
- Currently **50 checks** across these flows:
  1. Home: drive cards, quick cards, theme toggle to light and back.
  2. Bad path: error toast, stays on home.
  3. Delayed scan via `app.evaluate` setting `SIZETREE_SMOKE_SCAN_DELAY_MS=4500`:
     scanning UI shows, cancel returns home + info toast. Hook is reset to 0 after.
  4. Sample scan: tile render, total statistic, drill into Videos, tooltip on hover
     (via explicit two-step mouse move; avoid `.hover()` flake when the pointer is
     already over the tile), tooltip hides after click, file selection updates
     inspector + size, back to root, Contents counts (16 items at root: 9 folders,
     7 files), sort toggle, folder/file filters, extension chip, double-click folder
     navigation.
  5. Insights: four cards, donut legend, largest file ordering, folder row navigates,
     largest-file row jumps to Contents with the file selected.
  6. Search: query `tutorial` finds two files with relative parent “Videos”; opening a
     result navigates and selects, clears query; no-match empty state and its Clear
     button restore folder view.
  7. Light theme screenshots for Treemap/Contents/Insights; toggle back.
  8. Sidebar collapse and inspector hide/show.
  9. New scan button → home with recents; scan trash fixture; fold “remove-me” (top
     level in fixture) selected in Inspector; confirm dialog shows name; confirm →
     folder gone on disk, row disappears, success toast reports 6.01 MB, total stat
     updates 10.53 → 4.52 MB, inspector falls back to root folder; recent scans
     persisted in localStorage.
- Run:
  ```powershell
  node scripts/make-sample-data.mjs
  npm run build
  npm run test:smoke
  ```
- Packaged verification performed for v0.1.0:
  `SMOKE_EXE=release\win-unpacked\SizeTree.exe SMOKE_VISUAL=0 npm run test:smoke`
  → 50/50 passed.

### Sample data generator

`scripts/make-sample-data.mjs` recreates `sizetree-sample` deterministically (fixed
PRNG seed) with common folders: Videos, Photos (years, raw CR2, PSD/AI, screenshots),
Downloads (ISO, EXE, MSI, archives, VHDX), Music (FLAC/MP3/WAV + cover art), Documents
(Office, PDF, CSV, EPUB, Markdown), Projects (many small code files, dist bundles,
docs, node_modules package folders, old prototype, designs), Cache (data blobs,
browser caches, logs), Archive (zero-byte files, nested empty folders), empty-folder,
and loose files at root (ZIP, parquet, unknown ext, no extension, dotfiles). Files are
created via `ftruncate` to target byte sizes and assigned deterministic mtimes.
Totals: 353 files, 1.63 GB (as formatted), 48 subfolders. Real files with actual data
are only written for small text/code entries; the rest are zero-extended. Delete the
temp folder when done.

### Manual checks worth repeating for UI changes

- Launch `npm run dev`; confirm hot reload and no CSP errors.
- 1120×720 minimum window: both panels open; check no horizontal body overflow,
  StatsStrip compaction, toolbar scope pill truncation, Contents columns hiding,
  Insights single-column reflow, treemap tile legibility.
- Theme toggle on every screen; title bar native controls stay legible on Windows
  (colors come from `setTitleBarTheme`).
- Tooltip near right/bottom edges clamps on screen.
- Empty folders, zero-byte folders, deeply nested folders, very long names, Unicode
  names, permission-denied folders.
- Row reveal button opens Explorer at the item; Open on folders/files works; copy path
  puts the full path on the clipboard.
- Recycle Bin restore (outside the app) for a deleted test file.

### Debugging tips

- Renderer-only errors show in Playwright's console capture or DevTools
  (`SIZETREE_DEVTOOLS=1 npm run dev` opens detached DevTools via main.js).
- If a scan appears to hang, check `activeWorker` logic in `electron/main.js`: a
  worker's `error`/`exit` events are ignored when `activeWorker !== worker` or
  `settled` is already true (intentional, so replaced/cancelled workers don't emit
  bogus errors).
- Typed arrays across contextBridge: works in Electron 45; `ScanPayload` objects
  arrive in the renderer with real `Float64Array`/etc. If a future Electron version
  changes this, `new ScanModel(payload)` will fail on `.length` — verify early.

---

## 15. Design decisions & reasoning log

**D1 — Worker thread with synchronous FS calls over async main-process scanning.**
Promise-per-entry (`fs.promises.readdir/stat`) allocates heavily and interleaves
with IPC. A worker using `readdirSync(withFileTypes)` + `lstatSync` is compact, fast
enough (~17k files in 0.5 s), easy to cancel by termination, and keeps both UI and
main responsive. Tradeoff: blocks the worker thread, so cancellation is via
`worker.terminate()`.

**D2 — Columnar typed-array tree over JSON objects.** 100k–1M nodes as nested objects
would be slow to serialize and memory-hungry. Parallel arrays with transferred buffers
keep IPC cheap and memory predictable. Names stay a string array because JS strings
dominate anyway. Full paths are reconstructed lazily in the renderer and cached.

**D3 — Pre-order ids for contiguous subtrees.** Assigning a folder's id before
recursing makes `[id, id + subtreeSizes[id])` exact. This turns aggregation into a
linear scan over a range (no recursion), simplifies removal flagging, and means
`aggregation(childFolder)` calls are disjoint and cheap. Sibling chains are sorted
by size after subtree totals exist.

**D4 — Drill-down treemap instead of a fully nested map in v0.1.**
A nested/flattened treemap with all descendant files looks impressive on small trees
but needs careful pruning, label collision handling, and either thousands of DOM nodes
or a canvas renderer for real drives. A one-level drill-down is legible, fast, and
predictable; composition strips + folder sidebar + Insights provide at-a-glance
context. A nested mode is a roadmap item, not an oversight. We chose 260 tiles as the
cap and group the tail into “Other items” to protect frame rate and label quality.

**D5 — Deleting updates the model in place rather than rescanning.**
Rescanning after every Recycle Bin move could take seconds to minutes. Unlinking the
node, rolling totals up ancestors, marking the contiguous subtree removed, and
clearing caches gives instant feedback with simple, testable logic. Invariants
(contiguity, folderCounts including self, caches invalidated, revision bump) are what
make it safe. Physical deletion still goes through the OS Recycle Bin first; the
model never lies about what is on disk because the operation only proceeds on success.

**D6 — Recycle Bin only, no permanent delete.** Safety. A disk analyzer encourages
removing large things; mistakes should be recoverable. Drive/share roots and the
scanned root are protected in both renderer and main. The confirm dialog explains the
two-step reclamation (removed from map immediately, disk space freed when the bin is
emptied).

**D7 — Hidden native menu retained.** Even though the app bar has no menu, Electron
needs menu roles/accelerators for copy/paste and Ctrl+N on Windows. The menu is hidden
with `setMenuBarVisibility(false)` + `autoHideMenuBar`; Alt may reveal it briefly, an
acceptable tradeoff for correct clipboard shortcuts.

**D8 — Custom title bar with native Window Controls Overlay.** Frameless windows
often lose native snap/menu behaviors; WCO keeps real Windows controls while letting
the app bar blend with the brand. Colors are synced via IPC on theme change, and CSS
reserves 142px so actions never sit under the controls. Playwright screenshots do not
include OS-drawn controls, which is expected.

**D9 — Single CSS file with custom properties and container queries.** Keeps the
styling model easy for agents to search (one file, section banners) while still
supporting two themes through tokens. Container queries were chosen over JS resize
logic for hiding table columns and collapsing Insights because panels toggle
independently of window size. Tradeoff: large file (~1500 lines) and some shared
class names need care (`.tone-*`, `.col-*`).

**D10 — Default dark theme.** The product is presented dark-first; both themes share
the same layout and tokens. The toggle is on every screen and persisted in
localStorage. Hardcoded dark illustration cards (home preview, tooltips) are
intentional: they read as product imagery over either page theme.

**D11 — `asar: false` for packaging.** Simplest reliable path for worker file
resolution in v0.1; packaging log warns but artifacts work. Cost: slower install
copy / slightly larger file count. Future: try `asar: true` + `asarUnpack:
['electron/scan-worker.js']` and resolve the unpacked path explicitly, then verify
packaged smoke.

**D12 — Bundled variable fonts.** Inter + Manrope via Fontsource; no external font
requests, works offline, consistent metrics across machines. Build includes multiple
unicode-range subsets; browsers load only needed subsets.

**D13 — Playwright smoke test instead of unit tests in v0.1.** The riskiest parts are
cross-process (IPC payload shape, scanning, deletion UI consistency) and visual. An
end-to-end Electron test catches real integration regressions (and produced the
screenshots used in docs). Pure functions (formatting, categories, model) are prime
candidates for unit tests next. The `SIZETREE_SMOKE_SCAN_DELAY_MS` hook exists solely
to make scanning/cancel states testable without flakiness; it is sandboxed behind an
unset env var and adds negligible overhead when unset.

**D14 — Search result ranking by size with a bounded heap.** Users search for files
to find big ones. Keeping the largest 300 instead of the first 300 avoids missing a
huge file whose name matches late in the id order, while staying O(N log 300) and
bounded in memory.

---

## 16. Known limitations & sharp edges

- Logical sizes only; no allocated-size, sparse-file, or compression accounting.
- No MFT scanner; whole-drive scans with millions of files will be slower than MFT
  tools. No elevation helper; protected directories yield skipped errors.
- Symlinks/junctions skipped (no follow option). Hard links double-counted like
  Explorer.
- One-level treemap (see D4); a dominant folder can produce a single-tile map.
- Contents shows at most 500 rows in folder mode; search shows 300. There is no “load
  more” or virtualized table yet.
- Folder tree virtualizes rows but expands all ancestors; a single folder with tens of
  thousands of immediate subfolders still flattens a large array on expand (layout
  cost, though rendering is virtualized).
- Path reconstruction `pathOf` caches strings; searching and rendering largest files
  resolves many paths. Memory grows with distinct paths touched, acceptable for
  typical scans.
- `Uint32Array` counts cap at ~4.29 B nodes and `Int32Array` ids at ~2.1 B; far beyond
  realistic desktop trees.
- Deletion assumes filesystem state has not changed since the scan. If the file was
  already moved/deleted externally, `shell.trashItem` fails and an error toast is
  shown; the model is left untouched. If items were added/changed externally, map
  sizes reflect scan time until rescan.
- Removing a folder whose contents include files locked by another process (or too
  large for Recycle Bin) fails with a Windows error toast; partial Recycle Bin results
  are handled by Windows/Electron, not individually reconciled.
- Window Controls Overlay is Windows-oriented; on non-Windows the app still renders
  but reserves title bar space and hides drive cards.
- Portable launcher is slow on first/extraction launches (see §13).
- No auto-update, installer signing, or crash reporting.
- `release/` artifacts are rebuilt locally; not committed.

---

## 17. Conventions for contributors & agents

### Code style

- TypeScript strict (`noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`);
  `tsc --noEmit` must pass before any commit (`npm run build` does this).
- React function components with hooks; no class components. Keep derived lists in
  `useMemo` when they scan large arrays; keep callbacks passed to memoized tile
  components stable with `useCallback`.
- Styling: extend `src/index.css` using existing tokens and section placement. Avoid
  adding a CSS-in-JS library or Tailwind. Respect both themes (add explicit overrides
  where hardcoded colors are used).
- Icons: `lucide-react` only, imported by name. Keep category→icon mapping in
  `CategoryIcon.tsx`.
- Formatting values only through `src/lib/format.ts` so units/percent/date styles stay
  consistent across views.
- No new runtime dependencies without a clear reason; renderer deps are bundled, so
  prefer small focused libraries. Electron main should stay dependency-free beyond
  Electron + Node built-ins.
- Comments explain non-obvious constraints (contiguity, cache invalidation, quirky
  layout), not line-by-line narration.

### Behavioral guardrails

- **Never** add telemetry, remote logging, update checks, or external font/icon CDN
  requests. The app must work fully offline.
- **Never** add permanent file deletion or bypass the confirmation dialog. New
  mutating operations must go through a validated IPC channel and an explicit user
  confirmation.
- Scanning must never run on the renderer or main thread.
- `ScanModel` invariants in §8 are load-bearing. Any new mutation must maintain
  parent<child ids, contiguous subtrees, count semantics, sorted sibling chains, and
  cache invalidation, and must be reflected in the smoke test.
- Do not send full paths for every node from the worker; keep payloads columnar and
  bounded.
- Keep window-close/cancel cleanup intact: `stopActiveWorker`, listener cleanup,
  `onScanCancelled` event. New async work should follow the existing generation/guard
  pattern (`activeWorker === worker`, `settled`).
- UI copy uses typographic apostrophes/quotes in visible text (’ “ ”), consistent
  with existing components. Error toasts are plain and actionable.
- When touching a visible flow, re-run the smoke test and (for significant UI
  changes) regenerate `docs/screenshots` and update README references.

### Recipes

- **Add a file extension/category mapping:** edit `EXTENSIONS` in
  `src/lib/categories.ts`. New category: extend `CategoryId`, `CATEGORIES`,
  `CATEGORY_ORDER`, `EXTENSIONS` type, and `CategoryIcon.tsx` switch. Check Insights
  legend and Contents type column for label width.
- **Add an IPC capability:** add handler in `electron/main.js` (`registerIpc`),
  preload method in `electron/preload.cjs`, TS signature in `src/electron.d.ts`, and
  table row in §7. Validate all arguments in main.
- **Add a tab:** extend `TabId`, `TABS` in `ResultsView.tsx`, `activeTab` rendering,
  tab hint copy, and tab icon. If it is folder-scoped, pass `currentFolder`,
  `revision`, `model` and handle deletion invalidation. Update `handleQueryChange`
  previous-tab logic implicitly (it stores any TabId).
- **Bump the version:** set the same semver in `package.json` and refresh the lock with
  `npm install --package-lock-only --ignore-scripts`; update version mentions in
  README/AGENTS; rebuild; run smoke (dev + packaged); tag and release.
- **Regenerate docs screenshots:** run the smoke test with `SMOKE_OUT` pointing at a
  temp folder, then copy selected PNGs into `docs/screenshots/` (names: `home-dark`,
  `scanning-dark`, `treemap-root-dark`, `treemap-files-dark`, `contents-dark`,
  `insights-dark`, `treemap-light`, `insights-light`). Keep images from the real app.

---

## 18. Release process (used for v0.1.0)

1. Ensure `package.json` and `package-lock.json` versions match (`0.1.0`); update
   README badges/asset names and AGENTS version/status.
2. Run `npm run build` and the full smoke test with screenshots; copy any refreshed
   screenshots into `docs/screenshots/`.
3. Remove `release/` if present; run `npm run dist` to produce
   `release/SizeTree-Setup-<version>.exe`, `release/SizeTree-Portable-<version>.exe`,
   and `release/win-unpacked/`. Confirm artifact names/sizes.
4. Verify the packaged app:
   ```powershell
   $env:SMOKE_EXE = "C:\Projects\size_tree\release\win-unpacked\SizeTree.exe"
   $env:SMOKE_VISUAL = "0"
   npm run test:smoke
   ```
   (50/50 checks expected). Manually spot-check the portable exe if practical (allow
   up to a minute for extraction).
5. Commit with a clear message; push `main` to
   `https://github.com/akash211/sizetree`.
6. Create an annotated tag (`git tag -a v0.1.0 -m "SizeTree v0.1.0"`) and push it.
7. Create the GitHub release and upload installer + portable exe:
   ```powershell
   gh release create v0.1.0 release\SizeTree-Setup-0.1.0.exe release\SizeTree-Portable-0.1.0.exe `
     --title "SizeTree v0.1.0" --notes-file docs\RELEASE_NOTES_v0.1.0.md
   ```
8. Verify the release page, asset list, and `git status` (clean working tree; `dist/`,
   `release/`, `node_modules/` ignored).

Release notes for the first release live in `docs/RELEASE_NOTES_v0.1.0.md`.

---

## 19. Roadmap

- Nested treemap mode (render files across the whole subtree, with pruning)
- On-disk allocated size toggle (compression, sparse files, cloud placeholders)
- Exclusion rules and saved filters
- Unit tests for `ScanModel`, formatting, categories, and scanner fixtures
- File age / “untouched in N years” analysis, duplicate finder
- Scan comparison over time and exported reports (CSV/JSON)
- CLI and faster NTFS scanning
- Optional elevation flow for protected system folders
- Auto-update + code signing when distribution warrants it

---

## 20. Glossary

- **Scan**: one result of walking a target folder, represented by `ScanPayload` and
  wrapped by `ScanModel`.
- **Node id**: numeric index into the columnar arrays; root is 0.
- **Subtree range**: `[id, id + subtreeSizes[id])` — every descendant of a folder.
- **Tile / treemap**: rectangle proportional to a child's logical size.
- **Composition strip**: 4px multi-color bar at the bottom of folder tiles showing the
  top categories inside the folder.
- **Pseudo tile (“Other items”)**: non-interactive tile aggregating children beyond
  the 260-tile budget.
- **Revision**: integer bumped whenever the model mutates, passed to views as a memo
  dependency.
- **Tone**: soft color pair classes used for icon tiles, drive progress, and insights
  icon headers.
- **WCO**: Windows Window Controls Overlay (`titleBarStyle: 'hidden'` +
  `titleBarOverlay`).
