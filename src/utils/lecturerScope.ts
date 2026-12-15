import type { DosenScenario, EvaluationRecord, ThesisRecord, UserAccount } from '../types/portal';

export type ExaminerRole = 'Penguji 1' | 'Penguji 2' | 'Penguji 3' | 'Penguji 4';

/** True when an evaluation role corresponds to an examiner slot (`Penguji 1`..`Penguji 4`). */
export function isExaminerRole(role: EvaluationRecord['evaluatorRole']): role is ExaminerRole {
  return (
    role === 'Penguji 1' ||
    role === 'Penguji 2' ||
    role === 'Penguji 3' ||
    role === 'Penguji 4'
  );
}

/** Returns the scenario mode for a Dosen account ('pembimbing' or 'penguji'). */
export function getDosenScenario(account: UserAccount | null | undefined): DosenScenario {
  return account?.dosenScenario === 'penguji' ? 'penguji' : 'pembimbing';
}

/** True when the active Dosen account is the Examiner ('penguji') scenario. */
export function isDosenPenguji(account: UserAccount | null | undefined): boolean {
  return account?.role === 'dosen' && getDosenScenario(account) === 'penguji';
}

/** Display title for Dosen role badge in TopAppBar / role menus. */
export function getDosenRoleLabel(account: UserAccount | null | undefined): string {
  return isDosenPenguji(account) ? 'Dosen Penguji' : 'Dosen Pembimbing';
}

/** Matches proposals where the lecturer serves strictly as advisor/co-advisor. */
export function isThesisAdvisor(thesis: ThesisRecord, lecturerId: string): boolean {
  return (
    thesis.advisor1Id === lecturerId ||
    thesis.advisor2Id === lecturerId ||
    thesis.proposedAdvisor1Id === lecturerId ||
    thesis.proposedAdvisor2Id === lecturerId
  );
}

/** Matches proposals where the lecturer serves strictly as defense examiner. */
export function isThesisExaminer(thesis: ThesisRecord, lecturerId: string): boolean {
  return (
    thesis.defenseSchedule?.examiner1Id === lecturerId ||
    thesis.defenseSchedule?.examiner2Id === lecturerId ||
    thesis.taExaminers.includes(lecturerId)
  );
}

/** Matches active proposals assigned by Kaprodi to the lecturer for proposal review. */
export function isThesisProposalReviewer(thesis: ThesisRecord, lecturerId: string): boolean {
  return !thesis.isArchived && thesis.proposalReviewers.includes(lecturerId);
}

/** Resolves the lecturer's evaluation role on a proposal based on advisor, examiner, or reviewer slot. */
export function getProposalReviewerRole(
  thesis: ThesisRecord,
  lecturerId: string,
): 'Pembimbing 1' | 'Pembimbing 2' | 'Penguji 1' | 'Penguji 2' | 'Penguji 3' | 'Penguji 4' {
  if (thesis.advisor1Id === lecturerId) return 'Pembimbing 1';
  if (thesis.advisor2Id === lecturerId) return 'Pembimbing 2';
  if (thesis.defenseSchedule?.examiner1Id === lecturerId) return 'Penguji 1';
  if (thesis.defenseSchedule?.examiner2Id === lecturerId) return 'Penguji 2';
  const idx = thesis.proposalReviewers.indexOf(lecturerId);
  if (idx === 1) return 'Penguji 2';
  if (idx === 2) return 'Penguji 3';
  if (idx >= 3) return 'Penguji 4';
  return 'Penguji 1';
}
