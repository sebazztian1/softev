import React from 'react';
import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';

export const Toast: React.FC = () => {
  const { toast, dismissToast } = usePortal();
  if (!toast) return null;

  const styles =
    toast.type === 'error'
      ? 'border-danger-border bg-danger-soft text-danger'
      : toast.type === 'info'
        ? 'border-info-border bg-info-soft text-info'
        : 'border-success-border bg-success-soft text-success';

  const Icon =
    toast.type === 'error'
      ? AlertCircle
      : toast.type === 'info'
        ? Info
        : CheckCircle2;

  return (
    <div className="fixed inset-x-4 bottom-4 z-50 ms-auto w-fit max-w-[calc(100%-2rem)] sm:max-w-sm">
      <div
        className={`flex items-center gap-3 rounded-lg border px-4 py-2 ${styles}`}
        role="status"
        aria-atomic="true"
      >
        <Icon className="w-4 h-4 shrink-0 stroke-[1.75]" />
        <p className="body-medium flex-1">{toast.message}</p>
        <button
          type="button"
          onClick={dismissToast}
          className="p-2 rounded-md hover:bg-surface cursor-pointer"
          aria-label="Tutup pemberitahuan"
        >
          <X className="w-4 h-4 stroke-[1.5]" />
        </button>
      </div>
    </div>
  );
};
