export type Theme = 'dark' | 'light';

export interface DriveInfo {
  path: string;
  letter: string;
  total: number;
  free: number;
  used: number;
}

export interface QuickFolder {
  id: string;
  name: string;
  icon: string;
  path: string;
}

export interface SystemInfo {
  platform: string;
  homeDir: string;
  userName: string;
  defaultPath: string;
  drives: DriveInfo[];
  quickFolders: QuickFolder[];
  appVersion: string;
}

export interface ScanError {
  path: string;
  message: string;
}

export interface ScanNodeTable {
  names: string[];
  /** 0 = folder, 1 = file */
  kinds: Uint8Array;
  sizes: Float64Array;
  mtimes: Float64Array;
  parents: Int32Array;
  firstChild: Int32Array;
  nextSibling: Int32Array;
  childCount: Uint32Array;
  fileCounts: Uint32Array;
  folderCounts: Uint32Array;
  subtreeSizes: Uint32Array;
}

export interface ScanPayload {
  rootPath: string;
  rootName: string;
  scannedAt: number;
  durationMs: number;
  skippedLinks: number;
  skippedSpecial: number;
  errorCount: number;
  errors: ScanError[];
  nodes: ScanNodeTable;
}

export interface ScanProgress {
  type: 'progress';
  rootPath: string;
  currentPath: string;
  files: number;
  folders: number;
  bytes: number;
  elapsedMs: number;
}

export interface RecentScan {
  path: string;
  name: string;
  size: number;
  files: number;
  at: number;
}

export type ToastKind = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}
