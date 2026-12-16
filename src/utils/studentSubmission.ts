import type { AcademicPeriod, LecturerProfile, MaxQuotaSetting, ThesisRecord, UserAccount } from '../types/portal';
import { isRejectedStatus } from './revision';

type Student = Pick<UserAccount, 'department'>;

export function getProposalDeadline(student: UserAccount, period: AcademicPeriod): string {
  if (student.proposalDeadline && Date.parse(student.proposalDeadline) < Date.parse(period.proposalDeadline)) {
    return student.proposalDeadline;
  }
  return period.proposalDeadline;
}

export async function validateStudentPdf(file: File, maxSizeMb = 20): Promise<string | null> {
  if (!file.name.toLowerCase().endsWith('.pdf')) return 'Hanya berkas berformat .PDF yang diperbolehkan.';
  if (file.size > maxSizeMb * 1024 * 1024) return `Ukuran berkas melebihi batas maksimal ${maxSizeMb} MB.`;
  if (await file.slice(0, 5).text() !== '%PDF-') return 'Isi berkas tidak dikenali sebagai dokumen PDF.';
  return null;
}

export function getAdvisorActiveCount(
  lecturerId: string,
  theses: ThesisRecord[],
  department: string,
  semester: string,
): number {
  return new Set(
    theses.filter((thesis) =>
      !thesis.isArchived && !isRejectedStatus(thesis.status) &&
      thesis.programStudi === department && thesis.semester === semester &&
      (thesis.advisor1Id === lecturerId || thesis.advisor2Id === lecturerId),
    ).map((thesis) => thesis.studentId),
  ).size;
}

export function getAdvisorQuotaLimit(
  lecturer: LecturerProfile,
  department: string,
  period: AcademicPeriod,
  maxQuotas: MaxQuotaSetting[],
): number {
  const setting = maxQuotas.find((item) => item.department === department);
  return Math.min(
    lecturer.maxQuota,
    setting?.maxPerPeriod ?? period.maxAdvisorQuota,
    setting?.maxPerSemester ?? Infinity,
  );
}

export function getExaminerActiveCount(
  lecturerId: string,
  theses: ThesisRecord[],
  department: string,
  semester: string,
  excludeThesisId?: string,
): number {
  return theses.filter((thesis) =>
    thesis.id !== excludeThesisId &&
    !thesis.isArchived && !isRejectedStatus(thesis.status) &&
    thesis.programStudi === department && thesis.semester === semester &&
    thesis.taExaminers.includes(lecturerId),
  ).length;
}

export function getExaminerQuotaError(
  thesis: ThesisRecord,
  examinerIds: string[],
  lecturers: LecturerProfile[],
  theses: ThesisRecord[],
): string | null {
  for (const id of new Set(examinerIds)) {
    const lecturer = lecturers.find((item) => item.id === id);
    if (!lecturer) return 'Dosen penguji yang dipilih tidak tersedia.';
    const used = getExaminerActiveCount(
      id,
      theses,
      thesis.programStudi,
      thesis.semester,
      thesis.id,
    );
    if (used >= lecturer.maxExaminerQuota) {
      return `Kuota penguji ${lecturer.name} sudah penuh (${used}/${lecturer.maxExaminerQuota}) untuk periode ini.`;
    }
  }
  return null;
}

export function getAdvisorQuota(
  lecturer: LecturerProfile,
  theses: ThesisRecord[],
  student: Student,
  period: AcademicPeriod,
  maxQuotas: MaxQuotaSetting[],
) {
  const limit = getAdvisorQuotaLimit(lecturer, student.department, period, maxQuotas);
  const used = getAdvisorActiveCount(lecturer.id, theses, student.department, period.semesterLabel);
  return { used, limit, full: used >= limit };
}

export function formatAdvisorQuota({ used, limit, full }: ReturnType<typeof getAdvisorQuota>): string {
  const ratio = `${used}/${limit}`;
  return full ? `${ratio} · kuota penuh` : ratio;
}

export function getAdvisorQuotaError(
  advisor1Id: string,
  advisor2Id: string,
  lecturers: LecturerProfile[],
  theses: ThesisRecord[],
  student: Student,
  period: AcademicPeriod,
  maxQuotas: MaxQuotaSetting[],
  retainedAdvisorIds: readonly string[] = [],
): string | null {
  if (!advisor1Id) return 'Pilih dosen pembimbing utama.';
  if (advisor1Id === advisor2Id) return 'Dosen pembimbing dan co-pembimbing harus berbeda.';
  for (const id of [advisor1Id, advisor2Id].filter(Boolean)) {
    const lecturer = lecturers.find((item) => item.id === id);
    if (!lecturer) return 'Dosen yang dipilih tidak tersedia.';
    const quota = getAdvisorQuota(lecturer, theses, student, period, maxQuotas);
    if (quota.full && !retainedAdvisorIds.includes(id)) {
      return `Kuota bimbingan ${lecturer.name} sudah penuh (${quota.used}/${quota.limit}) untuk periode ini.`;
    }
  }
  return null;
}
