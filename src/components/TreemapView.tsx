import { memo, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { hierarchy, treemap, treemapSquarify, type HierarchyRectangularNode } from 'd3-hierarchy';
import { ArrowUp, FolderOpen } from 'lucide-react';
import {
  CATEGORIES,
  type CategoryId,
  extensionOf,
} from '../lib/categories';
import type { ScanModel } from '../lib/model';
import { formatBytes, formatCount, formatPercent } from '../lib/format';
import { useElementSize } from '../hooks/useElementSize';
import CategoryIcon from './CategoryIcon';

interface TreemapViewProps {
  model: ScanModel;
  revision: number;
  currentFolder: number;
  selectedId: number | null;
  onNavigate: (id: number) => void;
  onSelect: (id: number | null) => void;
}

interface TileItem {
  key: string;
  id: number;
  name: string;
  size: number;
  folder: boolean;
  category: CategoryId;
  childCount: number;
  pseudo?: boolean;
  /** For folders: a tiny stacked bar showing what kinds of files live inside. */
  comp?: { color: string; pct: number }[];
  folderFiles?: number;
}

interface LaidTile {
  item: TileItem;
  x: number;
  y: number;
  w: number;
  h: number;
  pct: number;
}

interface TreeInput {
  item?: TileItem;
  children?: TreeInput[];
}

const MAX_TILES = 260;

type TileTier = 'xl' | 'lg' | 'md' | 'sm' | 'tall' | 'xs';

function tierFor(w: number, h: number): TileTier {
  if (w >= 168 && h >= 90) return 'xl';
  if (w >= 112 && h >= 60) return 'lg';
  if (w >= 82 && h >= 46) return 'md';
  if (w >= 54 && h >= 25) return 'sm';
  if (w >= 20 && h >= 72 && h >= w * 2) return 'tall';
  return 'xs';
}

interface TileProps {
  tile: LaidTile;
  selected: boolean;
  onActivate: (item: TileItem) => void;
  onHover: (tile: LaidTile | null, x: number, y: number) => void;
}

const Tile = memo(function Tile({ tile, selected, onActivate, onHover }: TileProps) {
  const { item, x, y, w, h, pct } = tile;
  const tier = tierFor(w, h);
  const def = CATEGORIES[item.category];
  const style = {
    left: x,
    top: y,
    width: w,
    height: h,
    '--tile-from': def.gradient[0],
    '--tile-to': def.gradient[1],
  } as CSSProperties;

  const hasComp = Boolean(item.comp && item.comp.length > 0 && tier !== 'xs' && tier !== 'tall');
  const className = [
    'tile',
    `tile-${tier}`,
    item.folder ? 'tile-folder' : 'tile-file',
    item.pseudo ? 'is-pseudo' : '',
    selected ? 'is-selected' : '',
    hasComp ? 'has-comp' : '',
  ].filter(Boolean).join(' ');

  const showIcon = tier === 'xl' || tier === 'lg' || tier === 'md';

  return (
    <button
      type="button"
      className={className}
      style={style}
      onClick={() => onActivate(item)}
      onMouseMove={(event) => onHover(tile, event.clientX, event.clientY)}
      onMouseLeave={() => onHover(null, 0, 0)}
      aria-label={`${item.pseudo ? item.name : item.name}, ${formatBytes(item.size)}${item.folder ? ', folder' : ''}`}
    >
      {tier === 'tall' ? (
        <span className="tall-text">
          <span className="tile-name">{item.name}</span>
          <span className="tile-size">{formatBytes(item.size)}</span>
        </span>
      ) : tier !== 'xs' ? (
        <>
          <span className="tile-top">
            {showIcon && (
              <span className="tile-ico">
                <CategoryIcon category={item.category} size={tier === 'xl' ? 17 : 14} />
              </span>
            )}
            <span className="tile-name">{item.name}</span>
          </span>
          {tier === 'xl' ? (
            <span className="tile-bottom">
              <span className="tile-size">{formatBytes(item.size)}</span>
              <span className="tile-pct">{formatPercent(pct)}</span>
            </span>
          ) : tier !== 'sm' ? (
            <span className="tile-size">{formatBytes(item.size)}</span>
          ) : null}
        </>
      ) : null}
      {hasComp && item.comp && (
        <span className="tile-comp" aria-hidden="true">
          {item.comp.map((segment, index) => (
            <span key={index} style={{ width: `${segment.pct * 100}%`, background: segment.color }} />
          ))}
        </span>
      )}
    </button>
  );
});

export default function TreemapView({
  model,
  revision,
  currentFolder,
  selectedId,
  onNavigate,
  onSelect,
}: TreemapViewProps) {
  const [stageRef, size] = useElementSize<HTMLDivElement>();
  const [hover, setHover] = useState<{ tile: LaidTile; x: number; y: number } | null>(null);

  useEffect(() => {
    setHover(null);
  }, [currentFolder]);

  const { items, rawCount } = useMemo(() => {
    const kids = model.childrenOf(currentFolder);
    const list: TileItem[] = [];
    let tailSize = 0;
    let tailCount = 0;

    for (let i = 0; i < kids.length; i += 1) {
      const id = kids[i];
      const bytes = model.sizeOf(id);
      if (bytes <= 0) continue;
      const folder = model.kindOf(id) === 'folder';
      if (list.length < MAX_TILES) {
        let comp: TileItem['comp'];
        let folderFiles = 0;
        if (folder) {
          const aggregate = model.aggregation(id);
          folderFiles = aggregate.totalFiles;
          if (aggregate.totalSize > 0) {
            comp = aggregate.categories
              .filter((slice) => slice.size > 0)
              .slice(0, 5)
              .map((slice) => ({
                color: CATEGORIES[slice.category].color,
                pct: slice.size / aggregate.totalSize,
              }));
          }
        }
        list.push({
          key: `n${id}`,
          id,
          name: model.nameOf(id),
          size: bytes,
          folder,
          category: folder ? 'folder' : model.categoryOf(id),
          childCount: folder ? model.childCountOf(id) : 0,
          comp,
          folderFiles: folder ? folderFiles : undefined,
        });
      } else {
        tailSize += bytes;
        tailCount += 1;
      }
    }

    if (tailCount > 0 && tailSize > 0) {
      list.push({
        key: 'tail',
        id: -1,
        name: 'Other items',
        size: tailSize,
        folder: false,
        category: 'other',
        childCount: tailCount,
        pseudo: true,
      });
    }

    return { items: list, rawCount: kids.length };
  }, [model, currentFolder, revision]);

  const total = Math.max(0, model.sizeOf(currentFolder));

  const laid = useMemo<LaidTile[]>(() => {
    if (items.length === 0 || size.width < 24 || size.height < 24) return [];
    const input: TreeInput = { children: items.map((item) => ({ item })) };
    const root = hierarchy<TreeInput>(input)
      .sum((d) => (d.item ? d.item.size : 0))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    treemap<TreeInput>()
      .tile(treemapSquarify.ratio(1))
      .size([size.width, size.height])
      .round(true)
      .paddingInner(4)
      .paddingOuter(4)(root);

    return root
      .leaves()
      .map((leafNode) => {
        const leaf = leafNode as HierarchyRectangularNode<TreeInput>;
        const item = leaf.data.item as TileItem;
        return {
          item,
          x: leaf.x0,
          y: leaf.y0,
          w: leaf.x1 - leaf.x0,
          h: leaf.y1 - leaf.y0,
          pct: total > 0 ? item.size / total : 0,
        };
      })
      .filter((tile) => tile.w > 1 && tile.h > 1);
  }, [items, size.width, size.height, total]);

  const legend = useMemo(() => {
    const map = new Map<CategoryId, number>();
    for (const item of items) {
      map.set(item.category, (map.get(item.category) ?? 0) + item.size);
    }
    return [...map.entries()]
      .map(([category, bytes]) => ({ category, bytes }))
      .sort((a, b) => b.bytes - a.bytes);
  }, [items]);

  const handleHover = useCallback((tile: LaidTile | null, x: number, y: number) => {
    setHover(tile ? { tile, x, y } : null);
  }, []);

  const handleActivate = useCallback(
    (item: TileItem) => {
      setHover(null);
      if (item.pseudo) return;
      if (item.folder) onNavigate(item.id);
      else onSelect(item.id);
    },
    [onNavigate, onSelect],
  );

  const parentId = currentFolder === 0 ? -1 : model.parentOf(currentFolder);
  const hoverItem = hover?.tile.item;
  const tooltipLeft = hover ? Math.max(8, Math.min(hover.x + 16, window.innerWidth - 332)) : 0;
  const tooltipTop = hover ? Math.max(8, Math.min(hover.y + 18, window.innerHeight - 196)) : 0;

  return (
    <div className="treemap-view">
      {items.length === 0 ? (
        <div className="treemap-canvas">
          <div className="empty-state">
            <span className="empty-icon"><FolderOpen size={26} /></span>
            <h3>{rawCount === 0 ? 'This folder is empty' : 'No space used here'}</h3>
            <p>
              {rawCount === 0
                ? 'There is nothing inside this folder to chart. Pick another folder from the sidebar, or head back up a level.'
                : 'Everything in this folder is empty (0 bytes), so there is nothing to chart.'}
            </p>
            {parentId >= 0 && (
              <button type="button" className="btn btn-secondary" onClick={() => onNavigate(parentId)}>
                <ArrowUp size={15} />
                Go up one level
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="treemap-canvas">
            <div className="treemap-stage" ref={stageRef}>
              <div className="treemap-layer" key={currentFolder} onMouseDown={(event) => {
                if (event.target === event.currentTarget) onSelect(null);
              }}>
                {laid.map((tile) => (
                  <Tile
                    key={tile.item.key}
                    tile={tile}
                    selected={tile.item.id === selectedId}
                    onActivate={handleActivate}
                    onHover={handleHover}
                  />
                ))}
              </div>
            </div>
          </div>
          {legend.length > 0 && (
            <div className="treemap-legend" aria-label="Legend">
              {legend.map(({ category, bytes }) => (
                <span className="legend-chip" key={category}>
                  <span className="legend-dot" style={{ background: CATEGORIES[category].color }} />
                  <span className="legend-label">{CATEGORIES[category].label}</span>
                  <span className="legend-size">{formatBytes(bytes)}</span>
                </span>
              ))}
            </div>
          )}
        </>
      )}

      {hover && hoverItem && createPortal(
        <div className="map-tooltip" style={{ left: tooltipLeft, top: tooltipTop }} role="tooltip">
          <div className="mt-head">
            <span className="mt-dot" style={{ background: CATEGORIES[hoverItem.category].color }} />
            <span className="mt-name">{hoverItem.pseudo ? `${formatCount(hoverItem.childCount)} smaller items` : hoverItem.name}</span>
          </div>
          {!hoverItem.pseudo && <div className="mt-path">{model.pathOf(hoverItem.id)}</div>}
          <div className="mt-stats">
            <div>
              <span>Size</span>
              <strong>{formatBytes(hoverItem.size)}</strong>
            </div>
            <div>
              <span>Share of folder</span>
              <strong>{formatPercent(hover.tile.pct)}</strong>
            </div>
          </div>
          <div className="mt-hint">
            {hoverItem.pseudo
              ? 'Grouped to keep the map readable — open Contents to see them all.'
              : hoverItem.folder
                ? `Folder · ${formatCount(hoverItem.folderFiles ?? 0)} ${hoverItem.folderFiles === 1 ? 'file' : 'files'} · click to open`
                : `${CATEGORIES[hoverItem.category].label}${extensionOf(hoverItem.name) ? ` · ${extensionOf(hoverItem.name).toUpperCase()}` : ''} · click to inspect`}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
