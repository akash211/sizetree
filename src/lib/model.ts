import type { ScanPayload } from '../types';
import {
  CATEGORY_ORDER,
  type CategoryId,
  type FileCategoryId,
  categoryForName,
  extensionOf,
} from './categories';

export type KindFilter = 'all' | 'folder' | 'file';

export interface CategorySlice {
  category: FileCategoryId;
  size: number;
  count: number;
}

export interface ExtensionStat {
  ext: string;
  size: number;
  count: number;
  category: FileCategoryId;
}

export interface LargestFile {
  id: number;
  name: string;
  size: number;
  category: FileCategoryId;
  parentId: number;
}

export interface FolderAggregate {
  totalSize: number;
  totalFiles: number;
  totalFolders: number;
  categories: CategorySlice[];
  extensions: ExtensionStat[];
  largest: LargestFile[];
}

export interface SearchResult {
  ids: number[];
  totalMatches: number;
  truncated: boolean;
}

const TOP_LARGEST = 10;
const MAX_EXTENSIONS = 24;

/**
 * Read-only-ish view over one scan result. The only mutation is `removeNode`,
 * which keeps the tree consistent after an item is sent to the Recycle Bin.
 */
export class ScanModel {
  readonly rootPath: string;
  readonly rootName: string;
  readonly sep: string;
  readonly scannedAt: number;
  readonly durationMs: number;
  readonly skippedLinks: number;
  readonly skippedSpecial: number;
  readonly errorCount: number;
  readonly errors: ScanPayload['errors'];

  readonly names: string[];
  readonly kinds: Uint8Array;
  readonly sizes: Float64Array;
  readonly mtimes: Float64Array;
  readonly parents: Int32Array;
  readonly firstChild: Int32Array;
  readonly nextSibling: Int32Array;
  readonly childCount: Uint32Array;
  readonly fileCounts: Uint32Array;
  readonly folderCounts: Uint32Array;
  readonly subtreeSizes: Uint32Array;
  readonly removed: Uint8Array;

  readonly count: number;
  revision = 0;

  private childrenCache = new Map<number, number[]>();
  private pathCache = new Map<number, string>();
  private aggregateCache = new Map<number, FolderAggregate>();
  private searchCache = new Map<string, SearchResult>();

  constructor(payload: ScanPayload) {
    this.rootPath = payload.rootPath;
    this.rootName = payload.rootName;
    this.sep = payload.rootPath.includes('\\') ? '\\' : '/';
    this.scannedAt = payload.scannedAt;
    this.durationMs = payload.durationMs;
    this.skippedLinks = payload.skippedLinks;
    this.skippedSpecial = payload.skippedSpecial;
    this.errorCount = payload.errorCount;
    this.errors = payload.errors;

    const n = payload.nodes;
    this.names = n.names;
    this.kinds = n.kinds;
    this.sizes = n.sizes;
    this.mtimes = n.mtimes;
    this.parents = n.parents;
    this.firstChild = n.firstChild;
    this.nextSibling = n.nextSibling;
    this.childCount = n.childCount;
    this.fileCounts = n.fileCounts;
    this.folderCounts = n.folderCounts;
    this.subtreeSizes = n.subtreeSizes;
    this.removed = new Uint8Array(n.names.length);
    this.count = n.names.length;
    this.pathCache.set(0, this.rootPath);
  }

  get totalSize(): number {
    return this.sizes[0] ?? 0;
  }

  get totalFiles(): number {
    return this.fileCounts[0] ?? 0;
  }

  /** Number of subfolders inside the scanned root (root itself not counted). */
  get totalFolders(): number {
    return Math.max(0, (this.folderCounts[0] ?? 1) - 1);
  }

  isAlive(id: number): boolean {
    return id >= 0 && id < this.count && this.removed[id] === 0;
  }

  nameOf(id: number): string {
    return this.names[id] ?? '';
  }

  sizeOf(id: number): number {
    return this.sizes[id] ?? 0;
  }

  mtimeOf(id: number): number {
    return this.mtimes[id] ?? 0;
  }

  parentOf(id: number): number {
    if (id <= 0) return -1;
    return this.parents[id] ?? -1;
  }

  kindOf(id: number): 'folder' | 'file' {
    return this.kinds[id] === 0 ? 'folder' : 'file';
  }

  isFolder(id: number): boolean {
    return this.kinds[id] === 0;
  }

  categoryOf(id: number): CategoryId {
    if (this.kinds[id] === 0) return 'folder';
    return categoryForName(this.names[id] ?? '');
  }

  extensionOf(id: number): string {
    return extensionOf(this.names[id] ?? '');
  }

  childCountOf(id: number): number {
    return this.childCount[id] ?? 0;
  }

  fileCountOf(id: number): number {
    return this.fileCounts[id] ?? 0;
  }

  folderCountOf(id: number): number {
    return Math.max(0, (this.folderCounts[id] ?? 1) - 1);
  }

  childrenOf(id: number): number[] {
    const cached = this.childrenCache.get(id);
    if (cached) return cached;
    const out: number[] = [];
    if (this.removed[id] === 0) {
      let cur = this.firstChild[id] ?? -1;
      let guard = 0;
      while (cur !== -1 && guard < this.count + 4) {
        if (this.removed[cur] === 0) out.push(cur);
        cur = this.nextSibling[cur] ?? -1;
        guard += 1;
      }
    }
    this.childrenCache.set(id, out);
    return out;
  }

  /** [root, ..., id] */
  pathIds(id: number): number[] {
    const chain: number[] = [];
    let cur = id;
    let guard = 0;
    while (cur >= 0 && guard < this.count + 4) {
      chain.push(cur);
      if (cur === 0) break;
      cur = this.parents[cur] ?? -1;
      guard += 1;
    }
    chain.reverse();
    if (chain[0] !== 0) chain.unshift(0);
    return chain;
  }

  pathOf(id: number): string {
    if (id === 0) return this.rootPath;
    const cached = this.pathCache.get(id);
    if (cached !== undefined) return cached;
    const parts: string[] = [];
    let cur = id;
    let guard = 0;
    while (cur > 0 && guard < this.count + 4) {
      parts.push(this.names[cur] ?? '');
      cur = this.parents[cur] ?? 0;
      guard += 1;
    }
    parts.reverse();
    const base = this.rootPath;
    const joined = parts.join(this.sep);
    const full = base.endsWith(this.sep) ? `${base}${joined}` : `${base}${this.sep}${joined}`;
    this.pathCache.set(id, full);
    return full;
  }

  /** Path relative to an ancestor folder. Direct children return just their name. */
  relativePathFrom(ancestorId: number, id: number): string {
    const parts: string[] = [];
    let cur = id;
    let guard = 0;
    while (cur !== ancestorId && cur > 0 && guard < this.count + 4) {
      parts.push(this.names[cur] ?? '');
      cur = this.parents[cur] ?? 0;
      guard += 1;
    }
    if (cur !== ancestorId) return this.pathOf(id);
    parts.reverse();
    return parts.join(this.sep);
  }

  /** True when `nodeId` is `ancestorId` itself or lives inside it. */
  covers(ancestorId: number, nodeId: number): boolean {
    let cur = nodeId;
    let guard = 0;
    while (cur >= 0 && guard < this.count + 4) {
      if (cur === ancestorId) return true;
      if (cur === 0) return false;
      cur = this.parents[cur] ?? -1;
      guard += 1;
    }
    return false;
  }

  /**
   * Aggregates every file inside a folder (the whole subtree). Memoized until
   * the tree changes; folder nodes occupy a contiguous id range thanks to the
   * worker's depth-first creation order.
   */
  aggregation(scopeId: number): FolderAggregate {
    const cached = this.aggregateCache.get(scopeId);
    if (cached) return cached;

    const empty: FolderAggregate = {
      totalSize: 0,
      totalFiles: 0,
      totalFolders: 0,
      categories: [],
      extensions: [],
      largest: [],
    };
    if (!this.isAlive(scopeId)) {
      this.aggregateCache.set(scopeId, empty);
      return empty;
    }

    const start = scopeId;
    const end = Math.min(this.count, scopeId + (this.subtreeSizes[scopeId] ?? 1));
    const catMap = new Map<FileCategoryId, { size: number; count: number }>();
    const extMap = new Map<string, { size: number; count: number; category: FileCategoryId }>();
    const largest: LargestFile[] = [];
    let totalSize = 0;
    let totalFiles = 0;

    for (let i = start; i < end; i += 1) {
      if (this.removed[i] !== 0) continue;
      if (this.kinds[i] !== 1) continue;

      const name = this.names[i];
      const size = this.sizes[i];
      const ext = extensionOf(name) || '(none)';
      const category = categoryForName(name);

      totalSize += size;
      totalFiles += 1;

      const cat = catMap.get(category);
      if (cat) {
        cat.size += size;
        cat.count += 1;
      } else {
        catMap.set(category, { size, count: 1 });
      }

      const extStat = extMap.get(ext);
      if (extStat) {
        extStat.size += size;
        extStat.count += 1;
      } else {
        extMap.set(ext, { size, count: 1, category });
      }

      if (i !== scopeId) {
        if (largest.length < TOP_LARGEST) {
          largest.push({ id: i, name, size, category, parentId: this.parents[i] });
          if (largest.length === TOP_LARGEST) largest.sort((a, b) => b.size - a.size);
        } else if (size > largest[TOP_LARGEST - 1].size) {
          largest[TOP_LARGEST - 1] = { id: i, name, size, category, parentId: this.parents[i] };
          let k = TOP_LARGEST - 1;
          while (k > 0 && largest[k].size > largest[k - 1].size) {
            const tmp = largest[k - 1];
            largest[k - 1] = largest[k];
            largest[k] = tmp;
            k -= 1;
          }
        }
      }
    }

    if (largest.length > 1) largest.sort((a, b) => b.size - a.size);

    const categories: CategorySlice[] = [...catMap.entries()]
      .map(([category, value]) => ({ category, size: value.size, count: value.count }))
      .sort((a, b) => b.size - a.size || CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category));

    const extensions: ExtensionStat[] = [...extMap.entries()]
      .map(([ext, value]) => ({ ext, size: value.size, count: value.count, category: value.category }))
      .sort((a, b) => b.size - a.size || b.count - a.count || a.ext.localeCompare(b.ext))
      .slice(0, MAX_EXTENSIONS);

    const result: FolderAggregate = {
      totalSize,
      totalFiles,
      totalFolders: this.folderCountOf(scopeId),
      categories,
      extensions,
      largest,
    };
    this.aggregateCache.set(scopeId, result);
    return result;
  }

  /** Finds the largest files matching a name query, using a bounded min-heap. */
  search(query: string, filter: KindFilter = 'all', limit = 300): SearchResult {
    const q = query.trim().toLowerCase();
    if (!q) return { ids: [], totalMatches: 0, truncated: false };
    const cacheKey = `${q}|${filter}|${limit}`;
    const cached = this.searchCache.get(cacheKey);
    if (cached) return cached;

    const heap: number[] = [];
    let totalMatches = 0;
    const sizes = this.sizes;

    const siftUp = (index: number) => {
      let i = index;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (sizes[heap[i]] >= sizes[heap[parent]]) break;
        const tmp = heap[parent];
        heap[parent] = heap[i];
        heap[i] = tmp;
        i = parent;
      }
    };
    const siftDown = (index: number) => {
      let i = index;
      const length = heap.length;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < length && sizes[heap[left]] < sizes[heap[smallest]]) smallest = left;
        if (right < length && sizes[heap[right]] < sizes[heap[smallest]]) smallest = right;
        if (smallest === i) break;
        const tmp = heap[smallest];
        heap[smallest] = heap[i];
        heap[i] = tmp;
        i = smallest;
      }
    };

    for (let i = 0; i < this.count; i += 1) {
      if (this.removed[i] !== 0) continue;
      if (filter === 'folder' && this.kinds[i] !== 0) continue;
      if (filter === 'file' && this.kinds[i] !== 1) continue;
      if (!this.names[i].toLowerCase().includes(q)) continue;

      totalMatches += 1;
      if (heap.length < limit) {
        heap.push(i);
        siftUp(heap.length - 1);
      } else if (sizes[i] > sizes[heap[0]]) {
        heap[0] = i;
        siftDown(0);
      }
    }

    const ids = heap.sort((a, b) => sizes[b] - sizes[a]);
    const result: SearchResult = { ids, totalMatches, truncated: totalMatches > ids.length };
    this.searchCache.set(cacheKey, result);
    return result;
  }

  /**
   * Removes a node (and, for folders, its whole subtree) from the in-memory
   * tree after it was successfully moved to the Recycle Bin.
   */
  removeNode(id: number): boolean {
    if (id <= 0 || !this.isAlive(id)) return false;
    const parent = this.parents[id];
    if (parent < 0) return false;

    const nodeSize = this.sizes[id];
    const nodeFiles = this.fileCounts[id];
    const nodeFolders = this.folderCounts[id];

    // Unlink from the parent's child chain.
    let prev = -1;
    let cur = this.firstChild[parent];
    let guard = 0;
    while (cur !== -1 && cur !== id && guard < this.count + 4) {
      prev = cur;
      cur = this.nextSibling[cur];
      guard += 1;
    }
    if (cur === id) {
      if (prev === -1) this.firstChild[parent] = this.nextSibling[id];
      else this.nextSibling[prev] = this.nextSibling[id];
      this.nextSibling[id] = -1;
      if (this.childCount[parent] > 0) this.childCount[parent] -= 1;
    }

    // Roll the removed totals up through every ancestor.
    let ancestor = parent;
    guard = 0;
    while (ancestor >= 0 && guard < this.count + 4) {
      this.sizes[ancestor] -= nodeSize;
      this.fileCounts[ancestor] -= nodeFiles;
      this.folderCounts[ancestor] -= nodeFolders;
      ancestor = this.parents[ancestor];
      guard += 1;
    }

    // Descendants occupy a contiguous id range.
    const end = Math.min(this.count, id + (this.subtreeSizes[id] ?? 1));
    for (let i = id; i < end; i += 1) this.removed[i] = 1;

    this.revision += 1;
    this.childrenCache.clear();
    this.pathCache.clear();
    this.pathCache.set(0, this.rootPath);
    this.aggregateCache.clear();
    this.searchCache.clear();
    return true;
  }
}
