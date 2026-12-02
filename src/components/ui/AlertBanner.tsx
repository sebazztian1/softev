import React from 'react';
import { Clock, Info } from 'lucide-react';

interface AlertBannerProps {
  variant: 'warning' | 'info';
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({
  variant,
  title,
  description,
  action,
}) => {
  const isWarning = variant === 'warning';
  const Icon = isWarning ? Clock : Info;

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border px-4 py-3 ${
        isWarning
          ? 'border-warning-border bg-warning-soft text-warning'
          : 'border-border bg-surface-subtle text-ink'
      }`}
    >
      <div className="flex items-start gap-3">
        <Icon aria-hidden="true" className="size-4 shrink-0 mt-0.5" />
        <div>
          <p className="body-semibold">{title}</p>
          {description && <p className="body-base mt-1 text-ink-secondary">{description}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};
