export type CategoryId =
  | 'folder'
  | 'documents'
  | 'images'
  | 'videos'
  | 'audio'
  | 'archives'
  | 'code'
  | 'apps'
  | 'other';

export type FileCategoryId = Exclude<CategoryId, 'folder'>;

export interface CategoryDef {
  id: CategoryId;
  label: string;
  /** Bright accent used for dots, bars and charts. */
  color: string;
  /** Gradient used for treemap tiles and icon tiles. */
  gradient: [string, string];
}

export const CATEGORIES: Record<CategoryId, CategoryDef> = {
  folder: {
    id: 'folder',
    label: 'Folders',
    color: '#8b9aff',
    gradient: ['#3730a3', '#5b63e8'],
  },
  documents: {
    id: 'documents',
    label: 'Documents',
    color: '#38bdf8',
    gradient: ['#0369a1', '#0ea5e9'],
  },
  images: {
    id: 'images',
    label: 'Images',
    color: '#f472b6',
    gradient: ['#be185d', '#ec4899'],
  },
  videos: {
    id: 'videos',
    label: 'Videos',
    color: '#fb923c',
    gradient: ['#c2410c', '#f97316'],
  },
  audio: {
    id: 'audio',
    label: 'Audio',
    color: '#c084fc',
    gradient: ['#7e22ce', '#a855f7'],
  },
  archives: {
    id: 'archives',
    label: 'Archives',
    color: '#facc15',
    gradient: ['#854d0e', '#ca8a04'],
  },
  code: {
    id: 'code',
    label: 'Code',
    color: '#34d399',
    gradient: ['#047857', '#10b981'],
  },
  apps: {
    id: 'apps',
    label: 'Apps',
    color: '#fb7185',
    gradient: ['#9f1239', '#e11d48'],
  },
  other: {
    id: 'other',
    label: 'Other',
    color: '#94a3b8',
    gradient: ['#475569', '#64748b'],
  },
};

export const CATEGORY_ORDER: CategoryId[] = [
  'documents',
  'images',
  'videos',
  'audio',
  'archives',
  'code',
  'apps',
  'other',
];

const EXTENSIONS: Record<Exclude<CategoryId, 'folder' | 'other'>, string[]> = {
  documents: [
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'xlsm', 'ppt', 'pptx', 'txt', 'md', 'markdown',
    'rtf', 'odt', 'ods', 'odp', 'csv', 'tsv', 'epub', 'mobi', 'pages', 'numbers', 'key',
    'log', 'tex', 'nfo',
  ],
  images: [
    'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'tif', 'tiff', 'heic', 'heif',
    'avif', 'raw', 'cr2', 'cr3', 'nef', 'arw', 'dng', 'psd', 'ai', 'eps', 'sketch', 'fig',
    'xcf', 'ico',
  ],
  videos: [
    'mp4', 'mkv', 'avi', 'mov', 'wmv', 'flv', 'webm', 'm4v', 'mpg', 'mpeg', '3gp', 'ts',
    'm2ts', 'vob', 'ogv', 'rm', 'rmvb', 'mxf', 'f4v',
  ],
  audio: [
    'mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma', 'opus', 'mid', 'midi', 'aiff', 'aif',
    'alac', 'ape', 'amr', 'mka',
  ],
  archives: [
    'zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'zst', 'iso', 'img', 'dmg', 'cab',
    'lz', 'lzma', 'arj', 'wim', 'vhd', 'vhdx', 'zipx', 'jar', 'war', 'ear', 'nupkg', 'vsix',
  ],
  code: [
    'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'json', 'jsonc', 'json5', 'html', 'htm', 'css',
    'scss', 'sass', 'less', 'py', 'pyc', 'pyw', 'java', 'class', 'kt', 'kts', 'c', 'cc',
    'cpp', 'cxx', 'h', 'hpp', 'cs', 'go', 'rs', 'rb', 'php', 'swift', 'm', 'mm', 'sh',
    'bash', 'zsh', 'fish', 'bat', 'cmd', 'ps1', 'psm1', 'yml', 'yaml', 'toml', 'ini', 'cfg',
    'conf', 'xml', 'sql', 'vue', 'svelte', 'astro', 'dart', 'lua', 'r', 'pl', 'ipynb',
    'gradle', 'cmake', 'wasm', 'map', 'lock', 'proto', 'graphql', 'gql', 'tf', 'hcl', 'asm',
    's', 'vb', 'fs', 'fsx', 'jl', 'ex', 'exs', 'erl', 'hs', 'clj', 'sol',
  ],
  apps: [
    'exe', 'msi', 'msix', 'msixbundle', 'appx', 'dll', 'sys', 'com', 'ocx', 'cpl', 'scr',
    'drv', 'efi', 'so', 'dylib', 'apk', 'ipa', 'deb', 'rpm', 'pkg', 'app', 'bin', 'mui',
    'msp', 'mst', 'node', 'pyd', 'pak', 'bundle',
  ],
};

const EXT_TO_CATEGORY = new Map<string, FileCategoryId>();
for (const [category, list] of Object.entries(EXTENSIONS) as [Exclude<CategoryId, 'folder' | 'other'>, string[]][]) {
  for (const ext of list) EXT_TO_CATEGORY.set(ext, category);
}

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return '';
  return name.slice(dot + 1).toLowerCase();
}

export function categoryForExtension(ext: string): FileCategoryId {
  if (!ext) return 'other';
  return EXT_TO_CATEGORY.get(ext.toLowerCase()) ?? 'other';
}

export function categoryForName(name: string): FileCategoryId {
  return categoryForExtension(extensionOf(name));
}

export function gradientCss(category: CategoryId): string {
  const [from, to] = CATEGORIES[category].gradient;
  return `linear-gradient(135deg, ${from}, ${to})`;
}
