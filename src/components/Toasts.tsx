import { Check, Info, TriangleAlert, X } from 'lucide-react';
import type { ToastItem, ToastKind } from '../types';

function ToastIcon({ kind }: { kind: ToastKind }) {
  if (kind === 'success') return <Check size={15} />;
  if (kind === 'info') return <Info size={15} />;
  return <TriangleAlert size={15} />;
}

interface ToastsProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

export default function Toasts({ toasts, onDismiss }: ToastsProps) {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.kind}`}>
          <span className="toast-icon">
            <ToastIcon kind={toast.kind} />
          </span>
          <span className="toast-message">{toast.message}</span>
          <button
            type="button"
            className="toast-close"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
