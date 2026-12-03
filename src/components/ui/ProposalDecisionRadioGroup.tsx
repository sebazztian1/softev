import React from 'react';
import type { ProposalDecisionStatus } from '../../types/portal';

const DECISION_OPTIONS: ReadonlyArray<{
  value: ProposalDecisionStatus;
  label: string;
  description: string;
  activeClass: string;
}> = [
  {
    value: 'Approved',
    label: 'Approved',
    description: 'Naskah proposal disetujui tanpa revisi lanjutan.',
    activeClass: 'border-success-border bg-success-soft/70',
  },
  {
    value: 'Minor',
    label: 'Minor',
    description: 'Perbaikan ringan pada redaksi atau detail minor proposal.',
    activeClass: 'border-warning-border bg-warning-soft/70',
  },
  {
    value: 'Major',
    label: 'Major',
    description: 'Perbaikan substantif pada metodologi atau bagian utama.',
    activeClass: 'border-warning-border bg-warning-soft/70',
  },
  {
    value: 'Rejected',
    label: 'Rejected',
    description: 'Proposal ditolak dan mahasiswa perlu mengajukan ulang.',
    activeClass: 'border-danger-border bg-danger-soft/70',
  },
];

interface ProposalDecisionRadioGroupProps {
  name: string;
  legend: string;
  value: ProposalDecisionStatus;
  onChange: (value: ProposalDecisionStatus) => void;
  columns?: 1 | 2;
}

/** Radio-button group for proposal evaluation and revision decisions. */
export const ProposalDecisionRadioGroup: React.FC<ProposalDecisionRadioGroupProps> = ({
  name,
  legend,
  value,
  onChange,
  columns = 2,
}) => (
  <fieldset className="space-y-2">
    <legend className="block label-md text-ink mb-1.5">{legend}</legend>
    <div className={`grid grid-cols-1 ${columns === 2 ? 'sm:grid-cols-2' : ''} gap-2.5`}>
      {DECISION_OPTIONS.map((option) => {
        const checked = value === option.value;
        return (
          <label
            key={option.value}
            className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
              checked
                ? option.activeClass
                : 'border-border bg-surface hover:bg-canvas'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={checked}
              onChange={() => onChange(option.value)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-navy cursor-pointer"
            />
            <span className="min-w-0">
              <span className="block body-semibold text-ink">{option.label}</span>
              <span className="block code-meta text-ink-secondary mt-0.5">
                {option.description}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  </fieldset>
);
