import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

interface ModalSideControls {
  onPrev: () => void;
  onNext: () => void;
  hasPrev: boolean;
  hasNext: boolean;
  prevLabel?: string;
  nextLabel?: string;
}

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidthClass?: string;
  sideControls?: ModalSideControls;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  maxWidthClass = 'max-w-2xl',
  sideControls,
  children,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement;
    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(trigger)) dialog.focus();
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      const dialog = dialogRef.current;
      const dialogs = document.querySelectorAll('[aria-modal="true"]');
      if (!dialog || dialogs[dialogs.length - 1] !== dialog) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
      if (e.altKey && e.key === 'ArrowLeft' && sideControls?.hasPrev) {
        e.preventDefault();
        sideControls.onPrev();
        return;
      }
      if (e.altKey && e.key === 'ArrowRight' && sideControls?.hasNext) {
        e.preventDefault();
        sideControls.onNext();
        return;
      }
      if (e.key !== 'Tab') return;
      const controls = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), iframe, summary, [tabindex="0"]'
      )).filter(el => el.getClientRects().length);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose, sideControls]);

  if (!open) return null;

  return (
    <div
      className="dialog-backdrop fixed inset-0 z-50 flex items-center justify-center gap-2 sm:gap-4 p-2 sm:p-6"
      onClick={onClose}
    >
      {sideControls && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            sideControls.onPrev();
          }}
          disabled={!sideControls.hasPrev}
          aria-label={sideControls.prevLabel ?? 'Sebelumnya'}
          title={sideControls.prevLabel ?? 'Sebelumnya'}
          className="h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-full border border-border-strong bg-surface text-ink shadow-sm hover:bg-surface-subtle hover:text-navy cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-5 h-5 stroke-[1.75]" aria-hidden="true" />
        </button>
      )}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`flex w-full min-w-0 ${maxWidthClass} max-h-[90dvh] flex-col overflow-hidden rounded-lg border border-border bg-surface focus:outline-none`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
          <h3 className="headline-sm min-w-0 break-words">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 cursor-pointer rounded-md p-2 text-ink-secondary hover:bg-surface-subtle hover:text-ink"
            aria-label="Tutup dialog"
          >
            <X className="w-5 h-5 stroke-[1.5]" />
          </button>
        </div>
        <div className="overflow-y-auto p-4 sm:p-6">{children}</div>
      </div>
      {sideControls && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            sideControls.onNext();
          }}
          disabled={!sideControls.hasNext}
          aria-label={sideControls.nextLabel ?? 'Berikutnya'}
          title={sideControls.nextLabel ?? 'Berikutnya'}
          className="h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-full border border-border-strong bg-surface text-ink shadow-sm hover:bg-surface-subtle hover:text-navy cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
        >
          <ChevronRight className="w-5 h-5 stroke-[1.75]" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
