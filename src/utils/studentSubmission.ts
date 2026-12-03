import type { AcademicPeriod, LecturerProfile, MaxQuotaSetting, ThesisRecord, UserAccount } from '../types/portal';

type Student = Pick<UserAccount, 'id' | 'department'>;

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

export function getAdvisorQuota(
  lecturer: LecturerProfile,
  theses: ThesisRecord[],
  student: Student,
  period: AcademicPeriod,
  maxQuotas: MaxQuotaSetting[],
) {
  const setting = maxQuotas.find((item) => item.department === student.department);
  const limit = Math.min(
    lecturer.maxQuota,
    setting?.maxPerPeriod ?? period.maxAdvisorQuota,
    setting?.maxPerSemester ?? Infinity,
  );
  const assigned = new Set(
    theses.filter((thesis) =>
      !thesis.isArchived && thesis.status !== 'Ditolak' &&
      thesis.programStudi === student.department && thesis.semester === period.semesterLabel &&
      (thesis.advisor1Id === lecturer.id || thesis.advisor2Id === lecturer.id),
    ).map((thesis) => thesis.studentId),
  );
  const used = assigned.size;
  // A student can retain their seat when their advisor reaches capacity.
  const otherStudents = used - Number(assigned.has(student.id));
  return { used, limit, full: otherStudents >= limit };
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
): string | null {
  if (!advisor1Id) return 'Pilih dosen pembimbing utama.';
  if (advisor1Id === advisor2Id) return 'Dosen pembimbing dan co-pembimbing harus berbeda.';
  for (const id of [advisor1Id, advisor2Id].filter(Boolean)) {
    const lecturer = lecturers.find((item) => item.id === id);
    if (!lecturer) return 'Dosen yang dipilih tidak tersedia.';
    const quota = getAdvisorQuota(lecturer, theses, student, period, maxQuotas);
    if (quota.full) {
      return `Kuota bimbingan ${lecturer.name} sudah penuh (${quota.used}/${quota.limit}) untuk periode ini.`;
    }
  }
  return null;
}
