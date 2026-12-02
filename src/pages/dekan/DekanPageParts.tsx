import React from 'react';
import { EmptyState } from '../../components/ui/EmptyState';

export const DekanPanel: React.FC<{
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, action, children, className = '' }) => (
  <section className={`overflow-hidden min-w-0 rounded-lg border border-border bg-surface ${className}`}>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-[var(--panel-inset)] py-4">
      <h2 className="headline-sm text-ink">{title}</h2>
      {action}
    </div>
    {children}
  </section>
);

export const DekanEmpty: React.FC<{ message: string }> = ({ message }) => (
  <EmptyState message={message} />
);

export const DekanError: React.FC<{ message: string; onRetry?: () => void }> = ({
  message,
  onRetry,
}) => (
  <div role="alert" className="m-5 rounded-lg border border-danger-border bg-danger-soft p-4 text-danger">
    <p className="body-medium">{message}</p>
    {onRetry && <button type="button" className="btn-secondary mt-3" onClick={onRetry}>Coba Lagi</button>}
  </div>
);

export const DekanPill: React.FC<{ children: React.ReactNode; tone?: string }> = ({
  children,
  tone,
}) => (
  <span className={`inline-flex items-center rounded-full border px-3 py-1 label-md ${tone ?? 'border-border bg-surface-subtle text-ink-secondary'}`}>
    {children}
  </span>
);
