import type { ScanPayload, ScanProgress, SystemInfo } from './types';

export interface SizeTreeApi {
  getSystemInfo(): Promise<SystemInfo>;
  pickFolder(defaultPath?: string): Promise<string | null>;
  startScan(targetPath: string): Promise<{ ok: boolean; error?: string }>;
  cancelScan(): Promise<void>;
  onScanProgress(callback: (progress: ScanProgress) => void): () => void;
  onScanComplete(callback: (payload: ScanPayload) => void): () => void;
  onScanError(callback: (payload: { message: string }) => void): () => void;
  onScanCancelled(callback: () => void): () => void;
  onNewScan(callback: () => void): () => void;
  copyText(text: string): Promise<boolean>;
  openPath(targetPath: string): Promise<string>;
  revealItem(targetPath: string): Promise<void>;
  trashItem(targetPath: string): Promise<{ ok: boolean; error?: string }>;
  setTitleBarTheme(theme: { color: string; symbolColor: string }): void;
}

declare global {
  interface Window {
    sizeTree?: SizeTreeApi;
  }
}

export {};
