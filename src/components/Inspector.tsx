import { useMemo } from 'react';
import {
  ArrowRight,
  Copy,
  ExternalLink,
  FolderOpen,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  gradientCss,
  type CategoryId,
} from '../lib/categories';
import type { ScanModel } from '../lib/model';
import {
  formatBytes,
  formatCount,
  formatDate,
  formatPercent,
} from '../lib/format';
import CategoryIcon from './CategoryIcon';

interface InspectorProps {
  model: ScanModel;
  revision: number;
  targetId: number;
  selected: boolean;
  onClearSelection: () => void;
  onEnterFolder: (id: number) => void;
  onOpen: (id: number) => void;
  onReveal: (id: number) => void;
  onRequestTrash: (id: number) => void;
  onCopyPath: (text: string) => void;
}

interface CompSlice {
  key: string;
  label: string;
  color: string;
  size: number;
  count: number;
}

export default function Inspector({
  model,
  revision,
  targetId,
  selected,
  onClearSelection,
  onEnterFolder,
  onOpen,
  onReveal,
  onRequestTrash,
  onCopyPath,
}: InspectorProps) {
  const folder = model.kindOf(targetId) === 'folder';
  const category: CategoryId = folder ? 'folder' : model.categoryOf(targetId);
  const def = CATEGORIES[category];
  const name = model.nameOf(targetId);
  const path = model.pathOf(targetId);
  const size = model.sizeOf(targetId);
  const ext = folder ? '' : model.extensionOf(targetId);
  const parentId = model.parentOf(targetId);
  const parentName = parentId <= 0 ? model.rootName : model.nameOf(parentId);
  const fileCount = model.fileCountOf(targetId);
  const folderCount = model.folderCountOf(targetId);
  const scanSize = Math.max(1, model.totalSize);
  const parentSize = parentId >= 0 ? model.sizeOf(parentId) : size;
  const shareOfScan = size / scanSize;
  const shareOfParent = parentSize > 0 ? size / parentSize : 0;

  const composition = useMemo<CompSlice[]>(() => {
    if (!folder) return [];
    const aggregate = model.aggregation(targetId);
    const positive = aggregate.categories.filter((slice) => slice.size > 0);
    if (positive.length === 0) return [];
    const head: CompSlice[] = positive.slice(0, 4).map((slice) => ({
      key: slice.category,
      label: CATEGORIES[slice.category].label,
      color: CATEGORIES[slice.category].color,
      size: slice.size,
      count: slice.count,
    }));
    const rest = positive.slice(4);
    if (rest.length > 0) {
      let restSize = 0;
      let restCount = 0;
      for (const slice of rest) {
        restSize += slice.size;
        restCount += slice.count;
      }
      head.push({
        key: 'other-types',
        label: 'Other types',
        color: '#64748b',
        size: restSize,
        count: restCount,
      });
    }
    return head;
  }, [model, targetId, folder, revision]);

  const compTotal = composition.reduce((sum, slice) => sum + slice.size, 0);
  const kindLabel = folder ? (selected ? 'Folder' : 'Current folder') : def.label;

  const handlePrimary = () => {
    if (folder && selected) onEnterFolder(targetId);
    else onOpen(targetId);
  };

  return (
    <aside className="inspector">
      <div className="insp-head">
        <span className="eyebrow">Inspector</span>
        {selected ? (
          <button
            type="button"
            className="icon-btn"
            onClick={onClearSelection}
            title="Back to folder summary"
            aria-label="Back to folder summary"
          >
            <X size={15} />
          </button>
        ) : (
          <span className="insp-head-tag">Folder summary</span>
        )}
      </div>

      <div className="insp-scroll">
        <div className="insp-hero">
          <span
            className={`insp-glyph${folder ? ' has-pattern' : ''}`}
            style={{ background: gradientCss(category) }}
          >
            <CategoryIcon category={category} size={25} />
          </span>
          <div className="insp-hero-text">
            <h3 title={name}>{name}</h3>
            <span className="insp-kind">
              <CategoryIcon category={category} size={12} />
              {kindLabel}
              {!folder && ext ? ` · .${ext}` : ''}
            </span>
          </div>
        </div>

        <div className="insp-path-row">
          <span className="insp-path selectable" title={path}>{path}</span>
          <button
            type="button"
            className="icon-btn insp-copy"
            onClick={() => onCopyPath(path)}
            title="Copy full path"
            aria-label="Copy full path"
          >
            <Copy size={13} />
          </button>
        </div>

        <div className="insp-size-card">
          <div className="insp-size-top">
            <span className="insp-label">Size</span>
            <span className="insp-size">{formatBytes(size)}</span>
          </div>
          <div className="insp-share-track">
            <span
              style={{
                width: `${size > 0 ? Math.max(1.5, Math.min(100, shareOfScan * 100)) : 0}%`,
                background: def.color,
              }}
            />
          </div>
          <div className="insp-size-caption">
            {folder
              ? targetId === 0
                ? `Everything inside ${model.rootName}`
                : `${formatPercent(shareOfParent)} of ${parentName} · ${formatPercent(shareOfScan)} of scan`
              : `${formatPercent(shareOfParent)} of its folder · ${formatPercent(shareOfScan)} of scan`}
          </div>
        </div>

        <div className="insp-facts">
          <div className="fact">
            <span className="fact-label">Type</span>
            <span className="fact-value">
              {folder ? 'Folder' : `${ext ? `${ext.toUpperCase()} · ` : ''}${def.label}`}
            </span>
          </div>
          {folder ? (
            <>
              <div className="fact">
                <span className="fact-label">Files</span>
                <span className="fact-value">{formatCount(fileCount)}</span>
              </div>
              <div className="fact">
                <span className="fact-label">Subfolders</span>
                <span className="fact-value">{formatCount(folderCount)}</span>
              </div>
            </>
          ) : (
            <div className="fact">
              <span className="fact-label">Located in</span>
              <span className="fact-value" title={parentId >= 0 ? model.pathOf(parentId) : undefined}>{parentName}</span>
            </div>
          )}
          <div className="fact">
            <span className="fact-label">Modified</span>
            <span className="fact-value">{formatDate(model.mtimeOf(targetId), 'medium')}</span>
          </div>
        </div>

        {folder && (
          <div className="insp-section">
            <div className="insp-section-head">
              <h4>What’s inside</h4>
              {compTotal > 0 && <span>{formatCount(fileCount)} files</span>}
            </div>
            {composition.length === 0 ? (
              <div className="insp-empty-comp">No sized files in this folder.</div>
            ) : (
              <>
                <div className="comp-bar" aria-hidden="true">
                  {composition.map((slice) => (
                    <span
                      key={slice.key}
                      style={{
                        width: `${(slice.size / compTotal) * 100}%`,
                        background: slice.color,
                      }}
                      title={`${slice.label} · ${formatBytes(slice.size)}`}
                    />
                  ))}
                </div>
                <div className="comp-list">
                  {composition.map((slice) => (
                    <div className="comp-row" key={slice.key}>
                      <span className="comp-dot" style={{ background: slice.color }} />
                      <span className="comp-label">{slice.label}</span>
                      <span className="comp-size">{formatBytes(slice.size)}</span>
                      <span className="comp-pct">{formatPercent(slice.size / Math.max(1, compTotal))}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        <div className="insp-actions">
          <div className="insp-action-row">
            <button type="button" className="btn btn-primary btn-grow" onClick={handlePrimary}>
              {folder && selected ? <ArrowRight size={15} /> : <ExternalLink size={15} />}
              {folder && selected ? 'Open folder' : folder ? 'Open in Explorer' : 'Open file'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onReveal(targetId)}
              title="Show this item in File Explorer"
            >
              <FolderOpen size={15} />
              Reveal
            </button>
          </div>

          {targetId !== 0 ? (
            <>
              <button
                type="button"
                className="btn btn-danger-ghost btn-block"
                onClick={() => onRequestTrash(targetId)}
              >
                <Trash2 size={15} />
                Move to Recycle Bin
              </button>
              <p className="insp-danger-note">
                Frees {formatBytes(size)} once the Recycle Bin is emptied.
              </p>
            </>
          ) : (
            <p className="insp-protected">
              <ShieldCheck size={13} />
              Drive and scan roots are protected from deletion.
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
