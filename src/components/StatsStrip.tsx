import { useMemo } from 'react';
import { FileBox, Files, FolderTree, Layers } from 'lucide-react';
import type { ScanModel } from '../lib/model';
import { formatBytes, formatCount, formatDuration } from '../lib/format';

interface StatsStripProps {
  model: ScanModel;
  revision: number;
}

export default function StatsStrip({ model, revision }: StatsStripProps) {
  const aggregate = useMemo(() => model.aggregation(0), [model, revision]);
  const largest = aggregate.largest[0];
  const totalSize = model.totalSize;
  const totalFiles = model.totalFiles;
  const totalFolders = model.totalFolders;
  const avgFile = totalFiles > 0 ? totalSize / totalFiles : 0;

  return (
    <section className="stats-strip" aria-label="Scan summary">
      <div className="stat-card">
        <span className="stat-icon tone-indigo"><Layers size={17} /></span>
        <div className="stat-body">
          <span className="stat-label">Total size</span>
          <span className="stat-value">{formatBytes(totalSize)}</span>
          <span className="stat-sub" title={model.rootPath}>in {model.rootName}</span>
        </div>
      </div>

      <div className="stat-card">
        <span className="stat-icon tone-sky"><Files size={17} /></span>
        <div className="stat-body">
          <span className="stat-label">Files</span>
          <span className="stat-value">{formatCount(totalFiles)}</span>
          <span className="stat-sub">
            {totalFiles > 0 ? `avg ${formatBytes(avgFile)} per file` : 'No files found'}
          </span>
        </div>
      </div>

      <div className="stat-card">
        <span className="stat-icon tone-violet"><FolderTree size={17} /></span>
        <div className="stat-body">
          <span className="stat-label">Folders</span>
          <span className="stat-value">{formatCount(totalFolders)}</span>
          <span className="stat-sub">scanned in {formatDuration(model.durationMs)}</span>
        </div>
      </div>

      <div className="stat-card">
        <span className="stat-icon tone-amber"><FileBox size={17} /></span>
        <div className="stat-body">
          <span className="stat-label">Largest file</span>
          <span className="stat-value">{largest ? formatBytes(largest.size) : '—'}</span>
          <span className="stat-sub" title={largest ? model.pathOf(largest.id) : undefined}>
            {largest ? largest.name : 'Nothing here yet'}
          </span>
        </div>
      </div>
    </section>
  );
}
