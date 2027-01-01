# SizeTree v0.1.0

**First public alpha — see what’s eating your disk, visually.**

SizeTree is a local-first visual disk space analyzer for Windows. Point it at a folder or drive and it turns the scan into an interactive treemap, a sortable contents table, and storage insights — with safe Recycle Bin cleanup built in.

![SizeTree home screen](https://raw.githubusercontent.com/akash211/sizetree/v0.1.0/docs/screenshots/home-dark.png)

## Highlights

- **Interactive treemap** — squarified tiles sized by bytes, folders with diagonal stripes and composition strips, file tiles colored by category, zoom-in navigation via breadcrumbs, hover tooltips with full path and share, and labels that adapt to tile size (including vertical labels for tall, narrow tiles).
- **Contents table** — sort by name, type, size, share, or modified date; filter to folders or files; color-coded share bars; responsive columns via container queries.
- **Insights** — hoverable donut chart of storage by file type, biggest subfolders, top extensions, and largest files. Click a folder to open it or jump straight to a file in Contents.
- **Global search** (`Ctrl + K`) — finds files and folders across the whole scan, ranked by size, with side-effect-free navigation to matches.
- **Folder sidebar** — virtualized folder tree with expand/collapse, relative size bars, and auto-scroll to the active folder.
- **Inspector** — size, share of scan and parent, type, item counts, modified date, composition breakdown, and actions to open, reveal, copy the path, or move the item to the Recycle Bin.
- **Safe cleanup** — confirmation dialog with item details; moves to the Windows Recycle Bin only; drive/share roots and the scanned root are protected; the whole UI updates instantly without rescanning.
- **Background scanning** — worker-thread scanner with live progress, eased byte counter, current path, elapsed time, rotating tips, and instant cancel.
- **Home screen** — drive cards with free/used space, quick folders, native folder picker, path paste (including Explorer’s quoted “Copy as path”), and recent scans remembered locally.
- **Dark and light themes** — crafted dark theme by default, one-click light theme, native Windows title bar controls blended into the app bar.
- **Private and offline** — no accounts, telemetry, update pings, or network calls. Fonts are bundled.

## Screenshots

| Treemap | Contents | Insights |
| --- | --- | --- |
| ![Treemap](https://raw.githubusercontent.com/akash211/sizetree/v0.1.0/docs/screenshots/treemap-files-dark.png) | ![Contents](https://raw.githubusercontent.com/akash211/sizetree/v0.1.0/docs/screenshots/contents-dark.png) | ![Insights](https://raw.githubusercontent.com/akash211/sizetree/v0.1.0/docs/screenshots/insights-dark.png) |

More screenshots are in [`docs/screenshots`](https://github.com/akash211/sizetree/tree/v0.1.0/docs/screenshots).

## Downloads

| Asset | Size | SHA-256 |
| --- | --- | --- |
| `SizeTree-Setup-0.1.0.exe` (recommended) | 126 MB | `df4c69451fded828a3b21b22992014102470918e0e398859588a9ae0c648cf1e` |
| `SizeTree-Portable-0.1.0.exe` | 109 MB | `29e1cb330e36a3a3cafaddb729b470e449f9c1274cd8b92238ae7571b2452f34` |

- **System requirements:** Windows 10/11 x64.
- **Installer:** per-user install (no administrator rights required), lets you choose the install folder, creates Desktop and Start-menu shortcuts.
- **Portable:** no installation. The portable build unpacks ~400 MB of app files to a temp folder on launch, so the first start can take up to a minute on machines with real-time antivirus scanning. The installer is faster.
- **Unsigned build:** no code-signing certificate is configured, so Windows SmartScreen may warn on first run. Choose **More info → Run anyway** if you trust the source, or build from source with the steps in the README.

## Verification

- `tsc --noEmit` and Vite production build pass.
- Playwright smoke test: **50/50 checks passed** on the dev tree and again on the packaged `release/win-unpacked/SizeTree.exe`.
- The test covers home, error handling, delayed scanning + cancel, treemap drill-down/tooltips/selection, Contents sorting/filtering/navigation, Insights navigation, search and jump-to-result, light theme, panel toggles, Recycle Bin confirmation + deletion consistency, and recents persistence.
- Responsive layout spot-checked at 1120 × 720 (minimum) and 1480 × 940.
- Real-world scan check: 17,156 files / 1,395 folders scanned in ~0.5 s on the development machine.

## Known limitations in 0.1.0

- Sizes are logical file sizes, not allocated-on-disk size (sparse, compressed, and cloud-placeholder files may use less physical space).
- No NTFS MFT scanner yet; scanning entire multi-million-file drives is slower than MFT-based tools.
- No elevation prompt; protected folders that deny access are skipped and counted in the UI.
- Symlinks and junctions are skipped to avoid cycles and double counting. Hard links are counted per path.
- One-level treemap drill-down: a single dominant subfolder can fill the map until you click into it. Contents, Insights, and the sidebar provide the wider view.
- Contents displays up to 500 rows; search returns up to 300 of the largest matches.
- Not yet included: export, scheduled scans, duplicate detection, age analysis, nesting/exclusion settings, CLI.
- Windows is the only packaging target in this release.

## Running from source

```powershell
git clone https://github.com/akash211/sizetree.git
cd sizetree
npm install
npm run dev
```

See the [README](https://github.com/akash211/sizetree#readme) for usage, architecture overview, and development commands, and [AGENTS.md](https://github.com/akash211/sizetree/blob/main/AGENTS.md) for the full architecture and design notes.

## Feedback

Found a bug or have an idea? [Open an issue](https://github.com/akash211/sizetree/issues). Please don’t attach personal file names or paths you don’t want public — a description or a screenshot of the synthetic sample data is usually enough.
