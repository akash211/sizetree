import { useEffect, useRef } from 'react';
import { Trash2 } from 'lucide-react';
import { CATEGORIES, gradientCss, type CategoryId } from '../lib/categories';
import CategoryIcon from './CategoryIcon';

interface ConfirmDialogProps {
  name: string;
  path: string;
  category: CategoryId;
  isFolder: boolean;
  detailLine: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function ConfirmDialog({
  name,
  path,
  category,
  isFolder,
  detailLine,
  busy,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [busy, onCancel]);

  return (
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-desc"
      >
        <div className="confirm-icon">
          <Trash2 size={21} />
        </div>
        <h3 id="confirm-title" className="confirm-title">Move to Recycle Bin?</h3>
        <p id="confirm-desc" className="confirm-text">
          This moves the {isFolder ? 'folder and everything inside it' : 'file'} to the Windows
          Recycle Bin. You can restore it later if you change your mind.
        </p>

        <div className="confirm-item">
          <span className="confirm-glyph" style={{ background: gradientCss(category) }}>
            <CategoryIcon category={category} size={18} />
          </span>
          <div className="confirm-item-text">
            <span className="confirm-item-name" title={name}>{name}</span>
            <span className="confirm-item-meta">{detailLine}</span>
          </div>
        </div>
        <div className="confirm-path selectable" title={path}>{path}</div>

        {isFolder && (
          <div className="confirm-note">
            <Trash2 size={13} />
            <span>
              Its contents will be removed from the SizeTree map right away and reclaimed from the
              drive once the Recycle Bin is emptied.
            </span>
          </div>
        )}

        <div className="confirm-actions">
          <button
            ref={cancelRef}
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? <span className="spinner" aria-hidden="true" /> : <Trash2 size={15} />}
            {busy ? 'Moving…' : 'Move to Recycle Bin'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function categoryDetailLine(category: CategoryId, extLabel: string, sizeLabel: string, fileCount?: number, folderCount?: number, isFolder?: boolean): string {
  if (isFolder) {
    const parts: string[] = [];
    if (typeof fileCount === 'number') {
      parts.push(`${fileCount.toLocaleString()} ${fileCount === 1 ? 'file' : 'files'}`);
    }
    if (typeof folderCount === 'number' && folderCount > 0) {
      parts.push(`${folderCount.toLocaleString()} ${folderCount === 1 ? 'subfolder' : 'subfolders'}`);
    }
    parts.push(sizeLabel);
    return parts.join(' · ');
  }
  return `${extLabel ? `${extLabel.toUpperCase()} · ` : ''}${CATEGORIES[category].label} · ${sizeLabel}`;
}
