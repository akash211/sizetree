import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ChevronRight, Clock, Folder, FolderOpen, PanelLeftClose, TriangleAlert } from 'lucide-react';
import type { ScanModel } from '../lib/model';
import { formatBytes, formatCount, formatDuration } from '../lib/format';

interface FolderTreeProps {
  model: ScanModel;
  revision: number;
  currentFolder: number;
  onNavigate: (id: number) => void;
  onCollapse: () => void;
}

interface TreeRow {
  id: number;
  depth: number;
  hasChildren: boolean;
}

const ROW_H = 34;

export default function FolderTree({
  model,
  revision,
  currentFolder,
  onNavigate,
  onCollapse,
}: FolderTreeProps) {
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set([0]));
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(420);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastScrolledRef = useRef(-1);

  // Keep every ancestor of the active folder open so it is always visible.
  useEffect(() => {
    const ancestors = model.pathIds(currentFolder).slice(0, -1);
    if (ancestors.length === 0) return;
    setExpanded((prev) => {
      let changed = false;
      for (const id of ancestors) {
        if (!prev.has(id)) {
          changed = true;
          break;
        }
      }
      if (!changed) return prev;
      const next = new Set(prev);
      for (const id of ancestors) next.add(id);
      return next;
    });
  }, [currentFolder, model, revision]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const update = () => setViewportH(el.clientHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const rows = useMemo<TreeRow[]>(() => {
    const out: TreeRow[] = [];
    const visit = (id: number, depth: number) => {
      const hasChildren = model.folderCountOf(id) > 0;
      out.push({ id, depth, hasChildren });
      if (hasChildren && expanded.has(id)) {
        const kids = model.childrenOf(id);
        for (let i = 0; i < kids.length; i += 1) {
          const child = kids[i];
          if (model.kindOf(child) === 'folder') visit(child, depth + 1);
        }
      }
    };
    visit(0, 0);
    return out;
  }, [model, expanded, revision]);

  useEffect(() => {
    if (lastScrolledRef.current === currentFolder) return;
    const index = rows.findIndex((row) => row.id === currentFolder);
    if (index === -1) return;
    const el = scrollRef.current;
    lastScrolledRef.current = currentFolder;
    if (!el) return;
    const top = index * ROW_H;
    const viewTop = el.scrollTop;
    const viewBottom = viewTop + el.clientHeight;
    if (top < viewTop + 6 || top + ROW_H > viewBottom - 6) {
      el.scrollTop = Math.max(0, top - el.clientHeight / 2 + ROW_H / 2);
    }
  }, [currentFolder, rows]);

  const toggle = (id: number, event?: MouseEvent) => {
    event?.stopPropagation();
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const start = Math.max(0, Math.floor(scrollTop / ROW_H) - 6);
  const end = Math.min(rows.length, Math.ceil((scrollTop + viewportH) / ROW_H) + 8);
  const visible = rows.slice(start, end);
  const totalHeight = rows.length * ROW_H;

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <div className="sidebar-title">
          <span className="eyebrow">Folders</span>
          <span className="count-pill">{formatCount(model.totalFolders)}</span>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={onCollapse}
          title="Collapse folder sidebar"
          aria-label="Collapse folder sidebar"
        >
          <PanelLeftClose size={16} />
        </button>
      </div>

      <div
        className="tree-scroll"
        ref={scrollRef}
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        role="tree"
        aria-label="Folder tree"
      >
        <div className="tree-canvas" style={{ height: totalHeight }}>
          {visible.map((row, idx) => {
            const active = row.id === currentFolder;
            const isOpen = expanded.has(row.id);
            const size = model.sizeOf(row.id);
            const parent = model.parentOf(row.id);
            const parentSize = parent >= 0 ? model.sizeOf(parent) : 0;
            const ratio = parentSize > 0 ? Math.min(1, size / parentSize) : 0;
            return (
              <div
                key={row.id}
                role="treeitem"
                aria-selected={active}
                aria-expanded={row.hasChildren ? isOpen : undefined}
                className={`tree-row${active ? ' is-active' : ''}`}
                style={{
                  height: ROW_H,
                  transform: `translateY(${(start + idx) * ROW_H}px)`,
                  paddingLeft: 8 + row.depth * 14,
                }}
                onClick={() => onNavigate(row.id)}
                onDoubleClick={() => row.hasChildren && toggle(row.id)}
                title={`${model.pathOf(row.id)}\n${formatBytes(size)}${row.hasChildren ? ' · double-click to expand' : ''}`}
              >
                {row.hasChildren ? (
                  <button
                    type="button"
                    className={`tree-chevron${isOpen ? ' is-open' : ''}`}
                    onClick={(event) => toggle(row.id, event)}
                    tabIndex={-1}
                    aria-label={isOpen ? 'Collapse folder' : 'Expand folder'}
                  >
                    <ChevronRight size={13} />
                  </button>
                ) : (
                  <span className="tree-chevron-placeholder" />
                )}
                <span className={`tree-folder-icon${active ? ' is-active' : ''}`}>
                  {row.hasChildren && isOpen ? <FolderOpen size={15} /> : <Folder size={15} />}
                </span>
                <span className="tree-name">{model.nameOf(row.id)}</span>
                <span className="tree-size">{formatBytes(size)}</span>
                {row.id !== 0 && ratio > 0 && (
                  <span className="tree-usage" aria-hidden="true">
                    <span style={{ width: `${Math.max(2, ratio * 100)}%` }} />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="sidebar-foot">
        <div className="foot-row">
          <Clock size={12} />
          <span>Scanned in {formatDuration(model.durationMs)}</span>
        </div>
        {model.errorCount > 0 && (
          <div className="foot-row foot-warn" title={`${model.errorCount} inaccessible items were skipped`}>
            <TriangleAlert size={12} />
            <span>{formatCount(model.errorCount)} item{model.errorCount === 1 ? '' : 's'} couldn’t be read</span>
          </div>
        )}
        {model.skippedLinks > 0 && (
          <div className="foot-row" title="Symbolic links and junctions are skipped so nothing is counted twice">
            <span className="foot-dot" />
            <span>{formatCount(model.skippedLinks)} link{model.skippedLinks === 1 ? '' : 's'} skipped</span>
          </div>
        )}
      </div>
    </aside>
  );
}
