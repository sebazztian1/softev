import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Clock, BookmarkCheck } from 'lucide-react';
import { AcademicStatus } from '../../types/portal';

type BadgeVariant =
  | AcademicStatus
  | 'Tersedia'
  | 'Reserved'
  | 'Penuh'
  | 'Terjadwal'
  | 'Disetujui'
  | 'Bebas Bentrok'
  | 'Bentrok';

interface StatusBadgeProps {
  status: BadgeVariant;
}

const STYLE_MAP: Record<
  BadgeVariant,
  { container: string; icon: React.ComponentType<{ className?: string }> }
> = {
  Approved: {
    container: 'bg-success-soft text-success border-success-border',
    icon: CheckCircle2,
  },
  Diterima: {
    container: 'bg-success-soft text-success border-success-border',
    icon: CheckCircle2,
  },
  Disetujui: {
    container: 'bg-success-soft text-success border-success-border',
    icon: CheckCircle2,
  },
  Tersedia: {
    container: 'bg-success-soft text-success border-success-border',
    icon: CheckCircle2,
  },
  'Bebas Bentrok': {
    container: 'bg-success-soft text-success border-success-border',
    icon: CheckCircle2,
  },
  Minor: {
    container: 'bg-warning-soft text-warning border-warning-border',
    icon: AlertTriangle,
  },
  Major: {
    container: 'bg-warning-soft text-warning border-warning-border',
    icon: AlertTriangle,
  },
  'Perlu Revisi': {
    container: 'bg-warning-soft text-warning border-warning-border',
    icon: AlertTriangle,
  },
  Diperbaiki: {
    container: 'bg-warning-soft text-warning border-warning-border',
    icon: AlertTriangle,
  },
  'Perbaikan Bersyarat': {
    container: 'bg-warning-soft text-warning border-warning-border',
    icon: AlertTriangle,
  },
  Reserved: {
    container: 'bg-info-soft text-info border-info-border',
    icon: BookmarkCheck,
  },
  Rejected: {
    container: 'bg-danger-soft text-danger border-danger-border',
    icon: XCircle,
  },
  Ditolak: {
    container: 'bg-danger-soft text-danger border-danger-border',
    icon: XCircle,
  },
  Penuh: {
    container: 'bg-danger-soft text-danger border-danger-border',
    icon: XCircle,
  },
  Bentrok: {
    container: 'bg-danger-soft text-danger border-danger-border',
    icon: XCircle,
  },
  'Menunggu Verifikasi': {
    container: 'bg-info-soft text-info border-info-border',
    icon: Clock,
  },
  Terjadwal: {
    container: 'bg-info-soft text-info border-info-border',
    icon: Clock,
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const config = STYLE_MAP[status];
  const Icon = config.icon;
  const label =
    status === 'Minor'
      ? 'Minor Revision'
      : status === 'Major'
        ? 'Major Revision'
        : status;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 label-md whitespace-nowrap ${config.container}`}
    >
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {label}
    </span>
  );
};
