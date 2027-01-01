import { useMemo, useState } from 'react';
import {
  ChevronRight,
  FileBox,
  FileText,
  FolderOpen,
  FolderTree,
  Layers,
} from 'lucide-react';
import {
  CATEGORIES,
  gradientCss,
  type CategoryId,
} from '../lib/categories';
import type { CategorySlice, ScanModel } from '../lib/model';
import { formatBytes, formatCount, formatPercent } from '../lib/format';
import CategoryIcon from './CategoryIcon';

interface InsightsViewProps {
  model: ScanModel;
  revision: number;
  currentFolder: number;
  onNavigateFolder: (id: number) => void;
  onOpenLargest: (id: number) => void;
}

function CategoryDonut({ slices, total }: { slices: CategorySlice[]; total: number }) {
  const [active, setActive] = useState<CategoryId | null>(null);
  const positive = slices.filter((slice) => slice.size > 0);
  const R = 64;
  const C = 2 * Math.PI * R;
  const gap = positive.length > 1 ? 2.5 : 0;
  const activeSlice = positive.find((slice) => slice.category === active) ?? null;

  let offset = 0;
  const arcs = positive.map((slice) => {
    const frac = total > 0 ? slice.size / total : 0;
    const rawLen = frac * C;
    const len = Math.max(rawLen - gap, 0.6);
    const start = offset;
    offset += rawLen;
    return { slice, len, start };
  });

  if (total <= 0 || positive.length === 0) {
    return (
      <div className="donut-wrap">
        <div className="donut-box">
          <svg viewBox="0 0 180 180" className="donut-svg" role="img" aria-label="Storage by file type">
            <circle cx="90" cy="90" r={R} fill="none" stroke="var(--surface-3)" strokeWidth="22" />
          </svg>
          <div className="donut-center">
            <strong>0 B</strong>
            <span>no files</span>
          </div>
        </div>
        <div className="donut-legend">
          <div className="donut-empty">No sized files in this folder yet.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="donut-wrap">
      <div className="donut-box" onMouseLeave={() => setActive(null)}>
        <svg viewBox="0 0 180 180" className="donut-svg" role="img" aria-label="Storage by file type">
          <circle cx="90" cy="90" r={R} fill="none" stroke="var(--surface-3)" strokeWidth="22" />
          <g transform="rotate(-90 90 90)">
            {arcs.map(({ slice, len, start }) => {
              const isActive = active === slice.category;
              const dimmed = active !== null && !isActive;
              return (
                <circle
                  key={slice.category}
                  cx="90"
                  cy="90"
                  r={R}
                  fill="none"
                  stroke={CATEGORIES[slice.category].color}
                  strokeWidth={isActive ? 27 : 21}
                  strokeDasharray={`${len} ${Math.max(C - len, 0.01)}`}
                  strokeDashoffset={-(start + gap / 2)}
                  className="donut-seg"
                  style={{ opacity: dimmed ? 0.3 : 1 }}
                  onMouseEnter={() => setActive(slice.category)}
                />
              );
            })}
          </g>
        </svg>
        <div className="donut-center">
          <strong>{formatBytes(activeSlice ? activeSlice.size : total)}</strong>
          <span>{activeSlice ? CATEGORIES[activeSlice.category].label : 'total size'}</span>
        </div>
      </div>
      <div className="donut-legend">
        {positive.map((slice) => {
          const pct = total > 0 ? slice.size / total : 0;
          return (
            <div
              key={slice.category}
              className={`donut-legend-row${active === slice.category ? ' is-active' : ''}`}
              onMouseEnter={() => setActive(slice.category)}
              onMouseLeave={() => setActive(null)}
            >
              <span className="donut-dot" style={{ background: CATEGORIES[slice.category].color }} />
              <span className="donut-label">{CATEGORIES[slice.category].label}</span>
              <span className="donut-size">{formatBytes(slice.size)}</span>
              <span className="donut-pct">{formatPercent(pct)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function InsightsView({
  model,
  revision,
  currentFolder,
  onNavigateFolder,
  onOpenLargest,
}: InsightsViewProps) {
  const aggregate = useMemo(() => model.aggregation(currentFolder), [model, currentFolder, revision]);

  const folderKids = useMemo(
    () => model.childrenOf(currentFolder).filter((id) => model.kindOf(id) === 'folder').slice(0, 6),
    [model, currentFolder, revision],
  );

  const scopeName = currentFolder === 0 ? model.rootName : model.nameOf(currentFolder);
  const scopePath = model.pathOf(currentFolder);
  const scopeSize = Math.max(1, model.sizeOf(currentFolder));
  const topExtensions = aggregate.extensions.slice(0, 8);
  const largestFiles = aggregate.largest.slice(0, 8);
  const maxExtSize = topExtensions.length > 0 ? topExtensions[0].size : 1;

  return (
    <div className="insights-wrap">
      <div className="insights-inner">
        <div className="insights-head">
          <div>
            <h2>Storage insights</h2>
            <p>
              What’s taking up space in <strong title={scopePath}>{scopeName}</strong>
            </p>
          </div>
          <span className="insights-scope-pill">
            {formatBytes(aggregate.totalSize)} · {formatCount(aggregate.totalFiles)} files
          </span>
        </div>

        <div className="insights-grid">
          <section className="insight-card">
            <div className="ic-head">
              <span className="ic-icon tone-indigo"><Layers size={15} /></span>
              <div>
                <h3>Storage by type</h3>
                <p>How files in this folder split up</p>
              </div>
            </div>
            <CategoryDonut slices={aggregate.categories} total={aggregate.totalSize} />
          </section>

          <section className="insight-card">
            <div className="ic-head">
              <span className="ic-icon tone-sky"><FolderTree size={15} /></span>
              <div>
                <h3>Biggest folders</h3>
                <p>Subfolders ranked by total size</p>
              </div>
            </div>
            {folderKids.length === 0 ? (
              <div className="mini-empty">
                <FolderOpen size={18} />
                <span>No subfolders here — this folder contains files only.</span>
              </div>
            ) : (
              <div className="rank-list">
                {folderKids.map((id) => {
                  const bytes = model.sizeOf(id);
                  const ratio = Math.min(1, bytes / scopeSize);
                  return (
                    <button
                      key={id}
                      type="button"
                      className="rank-row folder-rank"
                      onClick={() => onNavigateFolder(id)}
                      title={`Open ${model.nameOf(id)}`}
                    >
                      <span className="rank-glyph" style={{ background: gradientCss('folder') }}>
                        <CategoryIcon category="folder" size={15} />
                      </span>
                      <span className="rank-body">
                        <span className="rank-line">
                          <span className="rank-name">{model.nameOf(id)}</span>
                          <span className="rank-value">
                            {formatBytes(bytes)}
                            <em>{formatPercent(bytes / scopeSize)}</em>
                          </span>
                        </span>
                        <span className="rank-track">
                          <span style={{ width: `${Math.max(2, ratio * 100)}%`, background: CATEGORIES.folder.color }} />
                        </span>
                      </span>
                      <ChevronRight size={15} className="rank-arrow" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="insight-card">
            <div className="ic-head">
              <span className="ic-icon tone-emerald"><FileText size={15} /></span>
              <div>
                <h3>Top extensions</h3>
                <p>File formats using the most space</p>
              </div>
            </div>
            {topExtensions.length === 0 ? (
              <div className="mini-empty">
                <FileText size={18} />
                <span>No files with a measurable size in this folder.</span>
              </div>
            ) : (
              <div className="ext-list">
                {topExtensions.map((ext) => {
                  const ratio = Math.min(1, ext.size / Math.max(1, maxExtSize));
                  return (
                    <div className="ext-row" key={ext.ext}>
                      <div className="ext-top">
                        <span className="ext-name">{ext.ext === '(none)' ? 'No extension' : `.${ext.ext}`}</span>
                        <span className="ext-count">{formatCount(ext.count)} {ext.count === 1 ? 'file' : 'files'}</span>
                        <span className="ext-size">{formatBytes(ext.size)}</span>
                      </div>
                      <div className="rank-track">
                        <span style={{ width: `${Math.max(2, ratio * 100)}%`, background: CATEGORIES[ext.category].color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="insight-card">
            <div className="ic-head">
              <span className="ic-icon tone-amber"><FileBox size={15} /></span>
              <div>
                <h3>Largest files</h3>
                <p>Click a file to jump straight to it</p>
              </div>
            </div>
            {largestFiles.length === 0 ? (
              <div className="mini-empty">
                <FileBox size={18} />
                <span>No files in this folder yet.</span>
              </div>
            ) : (
              <div className="rank-list">
                {largestFiles.map((file, index) => {
                  const relative = model.relativePathFrom(currentFolder, file.id);
                  const inSubfolder = relative !== file.name;
                  const sub = inSubfolder
                    ? model.relativePathFrom(currentFolder, file.parentId)
                    : CATEGORIES[file.category].label;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      className="rank-row file-rank"
                      onClick={() => onOpenLargest(file.id)}
                      title={`Show ${file.name} in its folder`}
                    >
                      <span className="rank-num">{String(index + 1).padStart(2, '0')}</span>
                      <span className="rank-glyph" style={{ background: gradientCss(file.category) }}>
                        <CategoryIcon category={file.category} size={15} />
                      </span>
                      <span className="rank-body">
                        <span className="rank-name">{file.name}</span>
                        <span className="rank-sub" title={sub}>{sub}</span>
                      </span>
                      <span className="rank-file-size">{formatBytes(file.size)}</span>
                      <ChevronRight size={15} className="rank-arrow" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
