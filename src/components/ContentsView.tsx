import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUp,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  FolderOpen,
  Search,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  gradientCss,
  type CategoryId,
} from '../lib/categories';
import type { KindFilter, ScanModel } from '../lib/model';
import { formatBytes, formatCount, formatDate, formatPercent } from '../lib/format';
import CategoryIcon from './CategoryIcon';

interface ContentsViewProps {
  model: ScanModel;
  revision: number;
  currentFolder: number;
  selectedId: number | null;
  query: string;
  onSelect: (id: number) => void;
  onEnterFolder: (id: number) => void;
  onOpenFile: (id: number) => void;
  onOpenSearchResult: (id: number) => void;
  onReveal: (id: number) => void;
  onClearSearch: () => void;
}

type SortKey = 'name' | 'type' | 'size' | 'pct' | 'modified';
type SortDir = 'asc' | 'desc';

interface RowItem {
  id: number;
  name: string;
  size: number;
  pct: number;
  modified: number;
  folder: boolean;
  category: CategoryId;
  ext: string;
  typeLabel: string;
  parentPath: string;
  parentPathFull: string;
}

const MAX_ROWS = 500;
const SEARCH_LIMIT = 300;

function SortMark({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) return <ChevronsUpDown size={12} className="sort-mark" />;
  return dir === 'asc'
    ? <ChevronUp size={13} className="sort-mark is-active" />
    : <ChevronDown size={13} className="sort-mark is-active" />;
}

export default function ContentsView({
  model,
  revision,
  currentFolder,
  selectedId,
  query,
  onSelect,
  onEnterFolder,
  onOpenFile,
  onOpenSearchResult,
  onReveal,
  onClearSearch,
}: ContentsViewProps) {
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'size', dir: 'desc' });
  const [filter, setFilter] = useState<KindFilter>('all');
  const scrollRef = useRef<HTMLDivElement>(null);
  const searchTerm = query.trim();
  const searchActive = searchTerm.length > 0;

  const raw = useMemo(() => {
    const basisId = searchActive ? 0 : currentFolder;
    const basisSize = Math.max(1, model.sizeOf(basisId));
    let counts = { folderTotal: 0, fileTotal: 0, totalKids: 0 };
    let ids: number[] = [];
    let totalMatches = 0;

    if (searchActive) {
      const result = model.search(searchTerm, filter, SEARCH_LIMIT);
      ids = result.ids;
      totalMatches = result.totalMatches;
    } else {
      const kids = model.childrenOf(currentFolder);
      let folderTotal = 0;
      let fileTotal = 0;
      for (let i = 0; i < kids.length; i += 1) {
        if (model.kindOf(kids[i]) === 'folder') folderTotal += 1;
        else fileTotal += 1;
      }
      counts = { folderTotal, fileTotal, totalKids: kids.length };
      ids = filter === 'all'
        ? kids
        : kids.filter((id) => (filter === 'folder') === (model.kindOf(id) === 'folder'));
      totalMatches = ids.length;
    }

    const mapped: RowItem[] = ids.map((id) => {
      const folder = model.kindOf(id) === 'folder';
      const category: CategoryId = folder ? 'folder' : model.categoryOf(id);
      const size = model.sizeOf(id);
      let parentPath = '';
      let parentPathFull = '';
      if (searchActive) {
        const parent = model.parentOf(id);
        parentPathFull = parent <= 0 ? model.rootPath : model.pathOf(parent);
        parentPath = parent <= 0 ? model.rootName : model.relativePathFrom(0, parent);
      }
      return {
        id,
        name: model.nameOf(id),
        size,
        pct: size / basisSize,
        modified: model.mtimeOf(id),
        folder,
        category,
        ext: folder ? '' : model.extensionOf(id),
        typeLabel: folder ? 'Folder' : CATEGORIES[category].label,
        parentPath,
        parentPathFull,
      };
    });

    return { mapped, totalMatches, counts };
  }, [model, revision, currentFolder, searchTerm, filter, searchActive]);

  const sorted = useMemo(() => {
    const dir = sort.dir === 'asc' ? 1 : -1;
    const items = [...raw.mapped];
    items.sort((a, b) => {
      let cmp = 0;
      switch (sort.key) {
        case 'name':
          cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
          break;
        case 'size':
          cmp = a.size - b.size;
          break;
        case 'pct':
          cmp = a.pct - b.pct;
          break;
        case 'modified':
          cmp = a.modified - b.modified;
          break;
        case 'type':
          cmp = a.typeLabel.localeCompare(b.typeLabel) || a.ext.localeCompare(b.ext);
          break;
        default:
          break;
      }
      if (cmp === 0) {
        cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
      }
      return cmp * dir;
    });
    return items;
  }, [raw.mapped, sort]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [currentFolder, searchTerm, filter, sort.key, sort.dir]);

  const maxRows = searchActive ? sorted.length : Math.min(sorted.length, MAX_ROWS);
  const shown = sorted.slice(0, maxRows);
  const truncated = raw.totalMatches > shown.length;

  const toggleSort = (key: SortKey) => {
    setSort((prev) => {
      if (prev.key === key) return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      return { key, dir: key === 'name' || key === 'type' ? 'asc' : 'desc' };
    });
  };

  const parentId = currentFolder === 0 ? -1 : model.parentOf(currentFolder);
  const filterLabel = filter === 'folder' ? 'folders' : 'files';

  let emptyTitle = '';
  let emptyText = '';
  let emptyActions: ReactNode = null;

  if (shown.length === 0) {
    if (searchActive) {
      if (filter !== 'all' && raw.totalMatches === 0) {
        emptyTitle = `No ${filterLabel} match “${searchTerm}”`;
        emptyText = 'Try including the other item types in your search.';
        emptyActions = (
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setFilter('all')}>
              Search all item types
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClearSearch}>
              <X size={15} /> Clear search
            </button>
          </>
        );
      } else {
        emptyTitle = `No matches for “${searchTerm}”`;
        emptyText = 'Try a shorter name, check the spelling, or search for a file extension like “.mp4”.';
        emptyActions = (
          <button type="button" className="btn btn-secondary" onClick={onClearSearch}>
            <X size={15} /> Clear search
          </button>
        );
      }
    } else if (raw.counts.totalKids === 0) {
      emptyTitle = 'This folder is empty';
      emptyText = 'There are no files or subfolders in here. Pick another folder from the sidebar, or go up a level.';
      emptyActions = parentId >= 0 ? (
        <button type="button" className="btn btn-secondary" onClick={() => onEnterFolder(parentId)}>
          <ArrowUp size={15} /> Go up one level
        </button>
      ) : null;
    } else {
      emptyTitle = filter === 'folder' ? 'No folders in this folder' : 'No files in this folder';
      emptyText = `This folder only contains ${filter === 'folder' ? 'files' : 'subfolders'}.`;
      emptyActions = (
        <button type="button" className="btn btn-secondary" onClick={() => setFilter('all')}>
          Show all items
        </button>
      );
    }
  }

  const metaMain = searchActive
    ? `${formatCount(raw.totalMatches)} ${raw.totalMatches === 1 ? 'match' : 'matches'} for “${searchTerm}”`
    : `${formatCount(raw.counts.totalKids)} ${raw.counts.totalKids === 1 ? 'item' : 'items'}`;
  const metaSub = searchActive
    ? (truncated ? 'Showing the largest matches first' : 'Across every folder in this scan')
    : `${formatCount(raw.counts.folderTotal)} folders · ${formatCount(raw.counts.fileTotal)} files`;

  const noteText = searchActive
    ? `Showing the ${shown.length} largest of ${formatCount(raw.totalMatches)} matches. Keep typing to narrow things down.`
    : `Showing the first ${shown.length} of ${formatCount(raw.totalMatches)} items${filter !== 'all' ? ` (${filterLabel} only)` : ''}. Use search to find something specific.`;

  return (
    <div className="contents-view">
      <div className="table-meta">
        <div className="table-meta-text">
          {searchActive && <Search size={15} className="table-meta-ico" />}
          <div>
            <span className="table-meta-main">{metaMain}</span>
            <span className="table-meta-sub">{metaSub}</span>
          </div>
        </div>
        <div className="segmented" role="group" aria-label="Filter by item type">
          <button
            type="button"
            className={filter === 'all' ? 'is-active' : ''}
            onClick={() => setFilter('all')}
            aria-pressed={filter === 'all'}
          >
            All
          </button>
          <button
            type="button"
            className={filter === 'folder' ? 'is-active' : ''}
            onClick={() => setFilter('folder')}
            aria-pressed={filter === 'folder'}
          >
            Folders
          </button>
          <button
            type="button"
            className={filter === 'file' ? 'is-active' : ''}
            onClick={() => setFilter('file')}
            aria-pressed={filter === 'file'}
          >
            Files
          </button>
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="empty-state table-empty">
          <span className="empty-icon"><FolderOpen size={26} /></span>
          <h3>{emptyTitle}</h3>
          <p>{emptyText}</p>
          <div className="empty-actions">{emptyActions}</div>
        </div>
      ) : (
        <>
          <div className="table-scroll" ref={scrollRef}>
            <table className="data-table">
              <colgroup>
                <col className="col-name" />
                <col className="col-type" />
                <col className="col-size" />
                <col className="col-share" />
                <col className="col-modified" />
                <col className="col-actions" />
              </colgroup>
              <thead>
                <tr>
                  <th className="th-name">
                    <button type="button" className={`th-btn${sort.key === 'name' ? ' is-active' : ''}`} onClick={() => toggleSort('name')}>
                      Name <SortMark active={sort.key === 'name'} dir={sort.dir} />
                    </button>
                  </th>
                  <th className="th-type col-type">
                    <button type="button" className={`th-btn${sort.key === 'type' ? ' is-active' : ''}`} onClick={() => toggleSort('type')}>
                      Type <SortMark active={sort.key === 'type'} dir={sort.dir} />
                    </button>
                  </th>
                  <th className="th-size">
                    <button type="button" className={`th-btn is-right${sort.key === 'size' ? ' is-active' : ''}`} onClick={() => toggleSort('size')}>
                      Size <SortMark active={sort.key === 'size'} dir={sort.dir} />
                    </button>
                  </th>
                  <th className="th-share col-share">
                    <button type="button" className={`th-btn${sort.key === 'pct' ? ' is-active' : ''}`} onClick={() => toggleSort('pct')}>
                      Share <SortMark active={sort.key === 'pct'} dir={sort.dir} />
                    </button>
                  </th>
                  <th className="th-modified col-modified">
                    <button type="button" className={`th-btn${sort.key === 'modified' ? ' is-active' : ''}`} onClick={() => toggleSort('modified')}>
                      Modified <SortMark active={sort.key === 'modified'} dir={sort.dir} />
                    </button>
                  </th>
                  <th className="th-actions"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((item) => {
                  const selected = selectedId === item.id;
                  const isSearchRow = searchActive;
                  const handleOpen = () => {
                    if (isSearchRow) onOpenSearchResult(item.id);
                    else if (item.folder) onEnterFolder(item.id);
                    else onOpenFile(item.id);
                  };
                  return (
                    <tr
                      key={item.id}
                      className={`data-row${selected ? ' is-selected' : ''}`}
                      onClick={() => onSelect(item.id)}
                      onDoubleClick={handleOpen}
                      title={item.folder ? 'Click to inspect · double-click to open' : 'Click to inspect · double-click to open file'}
                    >
                      <td className="td-name">
                        <div className="name-cell">
                          <span className="row-glyph" style={{ background: gradientCss(item.category) }}>
                            <CategoryIcon category={item.category} size={14} />
                          </span>
                          <span className="name-text">
                            <span className="name-main">{item.name}</span>
                            {isSearchRow && (
                              <span className="name-sub" title={item.parentPathFull}>{item.parentPath}</span>
                            )}
                          </span>
                        </div>
                      </td>
                      <td className="td-type col-type">
                        <span className="type-main">{item.typeLabel}</span>
                        {item.ext && <span className="ext-chip" title={`.${item.ext}`}>{item.ext}</span>}
                      </td>
                      <td className="td-size">{formatBytes(item.size)}</td>
                      <td className="td-share col-share">
                        <div className="share-cell">
                          <span className="share-track">
                            <span
                              className="share-fill"
                              style={{
                                width: `${item.size > 0 ? Math.max(2, Math.min(100, item.pct * 100)) : 0}%`,
                                background: CATEGORIES[item.category].color,
                              }}
                            />
                          </span>
                          <span className="share-num">{formatPercent(item.pct)}</span>
                        </div>
                      </td>
                      <td className="td-modified col-modified">{formatDate(item.modified, 'short')}</td>
                      <td className="td-actions">
                        <button
                          type="button"
                          className="row-action"
                          title="Show in Explorer"
                          aria-label={`Show ${item.name} in Explorer`}
                          onClick={(event) => {
                            event.stopPropagation();
                            onReveal(item.id);
                          }}
                          onDoubleClick={(event) => event.stopPropagation()}
                        >
                          <FolderOpen size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {truncated && <div className="table-footnote">{noteText}</div>}
        </>
      )}
    </div>
  );
}
