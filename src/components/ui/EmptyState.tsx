import React from 'react';
import { FileText } from 'lucide-react';

interface EmptyStateProps {
  icon?: React.ComponentType<{ className?: string }>;
  message: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon = FileText,
  message,
  action,
}) => (
  <div className="flex flex-col items-start gap-3 px-4 py-6 sm:px-6">
    <div className="flex items-start gap-3">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />
      <p className="body-base max-w-prose text-ink-secondary">{message}</p>
    </div>
    {action && <div className="ps-7">{action}</div>}
  </div>
);
