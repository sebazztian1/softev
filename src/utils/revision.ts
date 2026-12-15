import type { AcademicStatus, ProposalDecisionStatus, ThesisRecord } from '../types/portal';

export type RevisionDetails = Pick<ThesisRecord, 'submissionType' | 'advisor1Id' | 'advisor2Id'> & {
  title: string;
};

export function getPublishedProposalResult(thesis: ThesisRecord) {
  if (thesis.stage === 'Pengajuan Proposal' || thesis.stage === 'Verifikasi Kaprodi') return null;
  const proposal = thesis.submissions.find(file => file.kind === 'proposal');
  if (!proposal) return null;
  const uploadedAt = Date.parse(proposal.uploadedAt);
  const evaluation = thesis.evaluations.find(item => item.stage === 'Sidang Proposal' &&
    item.evaluatorRole !== 'Kaprodi' && item.status !== 'Menunggu Verifikasi' &&
    Date.parse(item.evaluatedAt) >= uploadedAt);
  return evaluation ? { proposal, evaluation } : null;
}

export function isApprovedStatus(status: AcademicStatus): boolean {
  return status === 'Diterima' || status === 'Approved';
}

export function isMinorRevisionStatus(status: AcademicStatus): boolean {
  return status === 'Perlu Revisi' || status === 'Diperbaiki' || status === 'Minor';
}

export function isMajorRevisionStatus(status: AcademicStatus): boolean {
  return status === 'Perbaikan Bersyarat' || status === 'Major';
}

export function isRejectedStatus(status: AcademicStatus): boolean {
  return status === 'Ditolak' || status === 'Rejected';
}

export function needsRevision(status: AcademicStatus): boolean {
  return isMinorRevisionStatus(status) || isMajorRevisionStatus(status);
}

export function toProposalDecision(
  status: AcademicStatus,
  fallback: ProposalDecisionStatus = 'Minor',
): ProposalDecisionStatus {
  if (isApprovedStatus(status)) return 'Approved';
  if (isMajorRevisionStatus(status)) return 'Major';
  if (isRejectedStatus(status)) return 'Rejected';
  if (isMinorRevisionStatus(status)) return 'Minor';
  return fallback;
}

export function toProposalDisplayStatus(
  status: AcademicStatus,
): ProposalDecisionStatus | 'Menunggu Verifikasi' {
  if (status === 'Menunggu Verifikasi') return 'Menunggu Verifikasi';
  return toProposalDecision(status);
}

/** Formats proposal decision/display statuses for user-facing labels across UI, notifications, and exports. */
export function formatProposalStatusLabel(status: AcademicStatus): string {
  if (status === 'Minor') return 'Minor Revision';
  if (status === 'Major') return 'Major Revision';
  return status;
}

/** Maps any academic status (including legacy variants) into the standardized UI label. */
export function toProposalDisplayLabel(status: AcademicStatus): string {
  return formatProposalStatusLabel(toProposalDisplayStatus(status));
}

export function getRevisionDetails(thesis: ThesisRecord): RevisionDetails {
  return {
    submissionType: thesis.submissionType,
    title: thesis.newTitle ?? thesis.title,
    advisor1Id: thesis.advisor1Id,
    advisor2Id: thesis.advisor2Id,
  };
}

export function nextRevisionToken(records: ThesisRecord[], thesis: ThesisRecord): string {
  const prefix = `ISTTS-REV-${thesis.studentNim}-V`;
  let highestVersion = 0;
  for (const record of records) {
    if (record.studentNim !== thesis.studentNim) continue;
    const tokens = [record.revisionQrToken, ...record.submissions.map((item) => item.revisionQrToken)];
    for (const token of tokens) {
      if (!token?.toUpperCase().startsWith(prefix)) continue;
      const version = Number(token.slice(prefix.length));
      if (Number.isSafeInteger(version)) highestVersion = Math.max(highestVersion, version);
    }
  }
  return prefix + (highestVersion + 1);
}
