import type { DosenScenario, ThesisRecord, UserAccount } from '../types/portal';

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
