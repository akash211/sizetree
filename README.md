# SizeTree

**See what’s eating your disk.**

SizeTree is a fast, local-first disk space analyzer for Windows. It scans any folder or drive in a background worker and turns it into an interactive treemap, a sortable file table, and a set of storage insights — so you can find the biggest space hogs in seconds and send them safely to the Recycle Bin.

[![Version](https://img.shields.io/badge/version-0.1.0-6366f1)](https://github.com/akash211/sizetree/releases)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0ea5e9)](#download--install)
[![Built with Electron](https://img.shields.io/badge/Electron-45-47848f)](https://www.electronjs.org/)
[![License](https://img.shields.io/badge/license-MIT-22c55e)](LICENSE)

![SizeTree home screen](docs/screenshots/home-dark.png)

## Why SizeTree?

Windows Explorer tells you how big a folder is, but not **where** the space went. SizeTree answers that in one glance:

- **Treemap first.** Every folder and file becomes a tile sized by how much space it uses. Click a folder tile and you’re inside it.
- **Beautiful in both themes.** A carefully tuned dark theme out of the box, plus a crisp light theme that’s one click away.
- **Safe by default.** Removing something moves it to the Windows Recycle Bin — never a permanent delete — behind a confirmation that shows exactly what will go.
- **Private by design.** No accounts, no telemetry, no network calls. Your file names and sizes never leave your PC.
- **Fast where it matters.** Scanning happens in a separate worker thread and results are streamed as a compact, columnar tree. A 17,000-file project folder scans in about half a second.

## A quick tour

| Treemap files | Contents table | Insights |
| --- | --- | --- |
| ![Treemap of a Videos folder](docs/screenshots/treemap-files-dark.png) | ![Contents table](docs/screenshots/contents-dark.png) | ![Storage insights](docs/screenshots/insights-dark.png) |
| Click folders to drill in, hover for details, click files to inspect them. | Sort, filter, and search everything in the scan. Double-click to open. | See storage by file type, biggest folders, top extensions, and the largest files. |

| Scanning | Root treemap | Light theme |
| --- | --- | --- |
| ![Scanning progress](docs/screenshots/scanning-dark.png) | ![Treemap at the root](docs/screenshots/treemap-root-dark.png) | ![Treemap in light theme](docs/screenshots/treemap-light.png) |

More views: [insights in light theme](docs/screenshots/insights-light.png).

## Features

### Visual analysis

- **Interactive treemap** built with squarified layout (`d3-hierarchy`). Tiles animate in, scale labels by available room, and use diagonal stripes for folders, vivid gradients for files, and vertical lettering for tall, narrow tiles.
- **Folder composition strips** — each folder tile carries a thin, multicolored strip at the bottom showing what kinds of files live inside, so even a folder-heavy root map tells a story.
- **Folder sidebar** with a virtualized tree, relative size bars, expand/collapse, and automatic scrolling to the active folder.
- **Contents table** with sortable Name, Type, Size, Share, and Modified columns, an All / Folders / Files filter, relative share bars, search match paths, and a “Show in Explorer” button on every row.
- **Insights** for the current folder: a hoverable donut chart of storage by category, the biggest subfolders, the top file extensions, and the largest files. Clicking a folder opens it; clicking a file jumps straight to it in Contents.
- **Inspector** that follows your selection: big size readout, share of scan and parent folder, type, item counts, modified date, a composition bar, and actions to open, reveal, copy the path, or move the item to the Recycle Bin.

### Finding things

- **Instant global search** across every folder in the scan (press `Ctrl + K`). Matches are ranked by size; double-click a result to jump to its folder, select the file, and open the Inspector. Folders can be opened directly from search results.
- **Drives, quick folders, and recent scans** on the home screen. Recent scans are remembered locally between launches.
- **One-click path picking** with the native folder dialog, or paste any path — quoted paths from Explorer’s “Copy as path” work too.

### Safe cleanup

- **Move to Recycle Bin** from the Inspector, with a confirmation dialog that names the item, shows its path, size and contents, and explains the impact.
- The treemap, folder tree, Contents table, Insights, and totals update **immediately** after an item is removed — no full rescan needed.
- Drive roots and the scanned root folder are protected from deletion.
- Open or reveal any file or folder in Windows Explorer. Use the **Open file** action to launch a file with its default app.

### Crafted details

- Native Windows title bar controls (Window Controls Overlay) blended into a custom app bar, with matching light and dark title bar themes.
- Bundled Inter and Manrope variable fonts — no network requests, crisp typography at any window size.
- Responsive layout down to 1120 × 700: panels collapse, table columns adapt through container queries, and the Insights grid reflows to a single column.
- Keyboard and screen-reader friendly controls, focus rings, tooltips, empty states, and error toasts that explain what happened.
- Scanning progress with an eased live size counter, ticking file/folder/elapsed counters, the current path, a cancel button, and rotating tips.

## Download & install

Grab the latest build from the [Releases page](https://github.com/akash211/sizetree/releases/latest).

| Asset | What it is |
| --- | --- |
| `SizeTree-Setup-0.1.0.exe` | **Recommended.** Per-user installer with desktop and Start-menu shortcuts. No administrator rights required. |
| `SizeTree-Portable-0.1.0.exe` | No installation. A self-extracting portable build — on first launch it unpacks the app to a temp folder before opening. |

**System requirements:** Windows 10 or Windows 11 (x64). Built and tested on Windows 11 with Electron 45.

> **A note on SmartScreen:** these builds are not code-signed (code signing certificates cost money). Windows may show a “Windows protected your PC” prompt the first time you run the installer or portable build. Choose **More info → Run anyway** if you trust the source. You can always build from source with the steps below.
>
> **Portable build:** because the portable executable extracts ~400 MB of app files on first run, it can take up to a minute to open the first time on machines with real-time antivirus scanning enabled. The installer is faster to launch.

## Using SizeTree

1. **Pick where to look.** On the home screen, click a drive or a quick folder (Desktop, Downloads, Documents, …), paste a path, or press **Browse** to pick any folder.
2. **Watch it scan.** SizeTree walks the folder in the background. You can cancel at any time; nothing is written to your drive.
3. **Explore the treemap.** The biggest items get the biggest tiles. Click a folder tile to go inside; use the breadcrumb, back/forward, or the up arrow to move around. Click a file tile to inspect it. Hover any tile for its name, full path, size, and share.
4. **Dig into the numbers.** Switch to **Contents** to sort and filter, or **Insights** to see storage by file type and the largest files at a glance.
5. **Make room.** Select an item and use **Move to Recycle Bin** in the Inspector. Confirm, and the map updates instantly with the space reclaimed.

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl + K` | Focus the global search box |
| `Ctrl + N` | Start a new scan (opens the home screen; ignored while a scan is running) |
| `Esc` (in search) | Clear the query, or leave the search box if it is already empty |
| `Esc` (in the Recycle Bin dialog) | Cancel |
| `Enter` (on home path field) | Start scanning the typed path |
| Double-click a folder row / tile | Open the folder |
| Double-click a file row | Open the file with its default app (Contents only) |

## Development

### Prerequisites

- Windows 10/11 (the UI and packaging target Windows; the renderer is plain web tech)
- Node.js 20 or newer (developed on Node 26)
- npm 10 or newer

### Run locally

```powershell
git clone https://github.com/akash211/sizetree.git
cd sizetree
npm install
npm run dev
```

`npm run dev` starts Vite on `http://localhost:5173` and launches Electron against it with hot reload.

To run the production build locally:

```powershell
npm start        # builds the renderer, then launches Electron
npm run build    # type-check + build the renderer into dist/
npm run launch   # launches Electron against the existing dist/
```

### Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server + Electron with hot reload |
| `npm run build` | `tsc --noEmit` + Vite production build into `dist/` |
| `npm start` | Production build, then launch Electron |
| `npm run dist` | Build the Windows installer and portable executable into `release/` |
| `npm run dist:dir` | Build only the unpacked app (`release/win-unpacked/`) |
| `npm run icons` | Regenerate `build/icon.ico`, PNG exports and sized icons from `build/icon.svg` |
| `npm run test:smoke` | Run the 50-check Playwright end-to-end smoke test |

### Smoke test

The smoke test drives the real Electron app end to end: home screen, bad-path errors, live scanning and cancel, scan results, treemap drill-down, tooltips, selection, sorting, filtering, search and search-jump, Insights navigation, light theme, panel toggles, Recycle Bin confirmation, deletion consistency, and recents persistence.

```powershell
# 1. Generate the deterministic sample folder (≈1.6 GB across 353 files)
node scripts/make-sample-data.mjs

# 2. Build and run the full UI test (captures screenshots to a temp folder)
npm run build
npm run test:smoke
```

The sample data lives in your temp folder (`sizetree-sample`). The smoke test creates its own disposable fixture (`sizetree-smoke-trash`) for the Recycle Bin flow.

Useful environment variables for `scripts/smoke-test.mjs`:

| Variable | Effect |
| --- | --- |
| `SMOKE_SAMPLE` | Path to the sample folder used for the scan flow |
| `SMOKE_OUT` | Folder where screenshots are written |
| `SMOKE_VISUAL=0` | Skip screenshots and run checks only (faster) |
| `SMOKE_EXE` | Launch a packaged executable instead of the dev tree, e.g. `release\win-unpacked\SizeTree.exe` |

The scan worker supports `SIZETREE_SMOKE_SCAN_DELAY_MS`, a test-only hook the smoke test toggles at runtime so it can screenshot and cancel a scan in progress. It is unset in normal use.

## Architecture at a glance

```
┌──────────────────────────────────────────────────────────────────────────┐
│  Renderer (sandboxed, contextIsolation, no Node.js)                      │
│  React 19 + TypeScript + Vite                                            │
│                                                                          │
│  App ── HomeView / ScanningView / ResultsView                            │
│                            │                                             │
│                            ├─ ScanModel (flat columnar tree + caches)    │
│                            ├─ TreemapView  (d3-hierarchy squarify)       │
│                            ├─ ContentsView (sortable / filterable table) │
│                            ├─ InsightsView (donut + rankings)            │
│                            ├─ FolderTree   (virtualized folder list)     │
│                            └─ Inspector + ConfirmDialog + Toasts         │
└───────────────────────────────▲──────────────────────────────────────────┘
                                │  contextBridge: window.sizeTree
┌───────────────────────────────┴──────────────────────────────────────────┐
│  Preload (sandboxed CJS) — narrow, typed IPC surface                     │
└───────────────────────────────▲──────────────────────────────────────────┘
                                │  ipcRenderer.invoke / ipcMain.handle
┌───────────────────────────────┴──────────────────────────────────────────┐
│  Main process (Electron)                                                 │
│  Window + native title bar overlay · folder picker · shell actions       │
│  clipboard · CSP · single instance lock · scan manager                   │
└───────────────────────────────▲──────────────────────────────────────────┘
                                │  worker_threads messages (buffers transferred)
┌───────────────────────────────┴──────────────────────────────────────────┐
│  Scan worker — synchronous fs walk, compact columnar output              │
│  names[] · kinds · sizes · mtimes · parents · firstChild · nextSibling   │
│  childCount · fileCounts · folderCounts · subtreeSizes                   │
└──────────────────────────────────────────────────────────────────────────┘
```

The long-form architecture, design decisions, invariants, data structures, and contributor guide live in **[AGENTS.md](AGENTS.md)**.

Quick facts:

- **Stack:** Electron 45, React 19, TypeScript 5, Vite 8, d3-hierarchy 3, lucide-react, Fontsource variable fonts.
- **Scanning:** one worker thread per scan. The UI stays at 60 fps and cancels instantly by terminating the worker. Synchronous `readdirSync` + `lstatSync` is faster than promise-per-entry for tens of thousands of files.
- **Data transfer:** the worker returns typed arrays with their buffers transferred to the main process and forwarded to the renderer — compact memory and fast structured clone.
- **Tree layout:** nodes are numbered depth-first, so a folder’s whole subtree is a contiguous index range. That makes aggregation and post-deletion bookkeeping simple and fast.
- **Removal:** the file system is changed only through `shell.trashItem` (Recycle Bin). The in-memory model then unlinks the subtree, rolls totals up through ancestors, flags descendants as removed, and invalidates caches so every view stays consistent.
- **Packaging:** electron-builder produces an NSIS installer and a portable executable. `asar` is disabled on purpose so the worker file is a real file on disk.

### Project structure

```
.
├── electron/
│   ├── main.js            # Electron main process: window, IPC, scan manager, shell bridge
│   ├── preload.cjs        # contextBridge API exposed as window.sizeTree
│   └── scan-worker.js     # background directory scanner (worker_threads)
├── src/
│   ├── main.tsx           # React entry point, fonts, global CSS
│   ├── App.tsx            # app phases, scan events, theme, recents, toasts
│   ├── index.css          # design tokens (dark + light), layout and component styles
│   ├── types.ts           # shared payload / progress / system-info types
│   ├── electron.d.ts      # typed window.sizeTree contract
│   ├── hooks/
│   │   └── useElementSize.ts
│   ├── lib/
│   │   ├── categories.ts  # file categories, gradients, extension map
│   │   ├── format.ts      # byte / count / percent / date / duration formatting
│   │   └── model.ts       # ScanModel: tree queries, aggregation, search, removal
│   └── components/
│       ├── TitleBar.tsx, Logo.tsx, CategoryIcon.tsx
│       ├── HomeView.tsx, ScanningView.tsx, ResultsView.tsx
│       ├── StatsStrip.tsx, FolderTree.tsx, TreemapView.tsx
│       ├── ContentsView.tsx, InsightsView.tsx, Inspector.tsx
│       └── ConfirmDialog.tsx, Toasts.tsx
├── build/                 # app icon source + generated .ico/.png
├── docs/screenshots/      # images used in this README
├── scripts/
│   ├── make-icons.mjs     # SVG → PNG/ICO icon pipeline (sharp + png-to-ico)
│   ├── make-sample-data.mjs
│   └── smoke-test.mjs     # Playwright end-to-end smoke test
├── index.html, vite.config.ts, tsconfig.json, package.json
├── AGENTS.md              # architecture, design reasoning, contributor guide
└── LICENSE
```

## Performance notes

- **Worker isolation:** scanning never blocks the renderer or the main process; progress is throttled to roughly every 110 ms.
- **Typed arrays end to end:** sizes (`Float64Array`), parents/links (`Int32Array`), counts (`Uint32Array`), kinds/removed flags (`Uint8Array`). The worker transfers buffers instead of copying objects.
- **Aggregations are memoized** per folder and only recomputed for affected folders after a deletion. Top-10 largest files are kept with a tiny insertion structure, avoiding a full sort on every file.
- **Search uses a bounded min-heap** to keep the 300 largest matches in a single pass, with results cached by query, filter, and limit.
- **Virtualized folder tree** renders only visible rows (34 px rows, overscan padding), handles thousands of folders smoothly, and flattens only expanded branches.
- **Treemap tile budget:** at most 260 tiles are drawn for a folder; the tail is grouped into an “Other items” tile. This keeps layout and rendering snappy on folders with thousands of entries.
- **Table cap:** Contents shows up to 500 rows and search up to 300 matches; deeper results are available by narrowing the search.

## Known limitations (v0.1.0)

- **Logical file sizes only.** Sizes are what Windows reports as the file size, not the allocated size on disk. Sparse, compressed, or cloud-placeholder files may use less physical space than shown.
- **No NTFS MFT fast path.** SizeTree walks directories like a normal program rather than reading the NTFS master file table, so scanning an entire multi-million-file drive takes longer than tools such as WizTree. Folders and user profiles are quick.
- **No elevation prompt.** Protected system folders that deny access are skipped and reported (“N items couldn’t be read”). Run the app as administrator if you need to read protected areas.
- **Symlinks and junctions are skipped** to avoid cycles and double counting; they are counted in the sidebar footer when present.
- **No hard-link deduplication.** Each path is counted like Windows Explorer does.
- **One-level treemap drill-down.** The map shows the immediate children of the current folder, not every descendant at once. A single huge subfolder can dominate the map until you click into it; the sidebar, Contents, and Insights give the wider picture.
- **Windows-focused packaging.** The renderer is platform-neutral, drive cards only appear on Windows, and installers are produced for Windows x64 only.
- **Builds are unsigned**, so SmartScreen may warn on first launch.
- **Not yet included:** exporting reports, scheduled scans, duplicating-file detection, age-based analysis, or a CLI.

## Roadmap

- Optional nested treemap mode (files across the whole subtree at once)
- Allocated size on disk (and a toggle between logical vs. on-disk size)
- Exclusions (skip `node_modules`, `.git`, custom folders)
- Saved scan snapshots and comparison over time
- CSV / JSON export and a CLI
- File age insights (“files not touched in 2 years”)
- Optional elevation helpers and faster NTFS scanning

## Privacy

SizeTree runs entirely on your PC. It does not include analytics, telemetry, auto-update pings, or any network code in the app. Scans, recent-scan history, and theme preference stay on your machine (recent scans and theme use Electron’s local storage). The only data that leaves your PC is what you explicitly upload yourself, such as a GitHub issue.

## License

[MIT](LICENSE) © 2027 Akash Kumar

## Acknowledgements

Built with [Electron](https://www.electronjs.org/), [React](https://react.dev/), [Vite](https://vite.dev/), [d3-hierarchy](https://github.com/d3/d3-hierarchy), [Lucide](https://lucide.dev/) icons, [Inter](https://rsms.me/inter/) and [Manrope](https://www.tunera.xyz/fonts/manrope/) via Fontsource. Icons generated with [sharp](https://sharp.pixelplumbing.com/) and [png-to-ico](https://github.com/steambap/png-to-ico). End-to-end checks run with [Playwright](https://playwright.dev/).
