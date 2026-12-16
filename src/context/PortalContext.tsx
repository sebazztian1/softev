import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  SEED_ACCOUNTS,
  SEED_NEW_STUDENT,
  SEED_QUOTA_STUDENT,
  SEED_LATE_STUDENT,
  SEED_REVISION_STUDENT,
  SEED_LATE_REVISION_STUDENT,
  SEED_LATE_REVISION_THESIS,
  SEED_QUOTA_ALLOCATION,
  SEED_EXAMINER_DOSEN,
  SEED_PENGUJI_THESES,
  SEED_ARCHIVE,
  SEED_BAA_ROOM_SLOTS,
  SEED_DOCTORAL_STUDENTS,
  SEED_LECTURERS,
  SEED_LECTURER_SCHEDULES,
  SEED_MAX_QUOTAS,
  SEED_NOTIFICATIONS,
  SEED_PERIOD,
  SEED_TEMPLATES,
  SEED_THESES,
  SEED_TOPICS,
} from '../data/seedData';
import {
  AcademicPeriod,
  AcademicStatus,
  ArchiveEntry,
  BaaRoomSlot,
  DefenseSchedule,
  DoctoralPublication,
  DoctoralStage,
  DoctoralStudentRecord,
  DosenScenario,
  DosenStructuralRole,
  EvaluationRecord,
  LecturerProfile,
  LecturerScheduleItem,
  MaxQuotaSetting,
  NotificationItem,
  OfficialTemplate,
  PreviewFilePayload,
  ProposalDecisionStatus,
  RevisionApprovalMethod,
  SubmissionFile,
  ThesisRecord,
  TopicRecommendation,
  UserAccount,
  UserRole,
} from '../types/portal';
import { deleteFileBlob, saveFileBlob } from '../utils/fileStorage';
import { flushSync } from 'react-dom';
import {
  ExaminerRole,
  getDosenScenario,
  getProposalReviewerRole,
  isDosenPenguji,
  isExaminerRole,
} from '../utils/lecturerScope';
import {
  formatProposalStatusLabel,
  getPublishedProposalResult,
  getRevisionDetails,
  isApprovedStatus,
  needsRevision,
  nextRevisionToken,
  type RevisionDetails,
} from '../utils/revision';
import {
  formatDateTimeId,
  formatFileSize,
  resolvePdfPayload,
  submissionPdf,
} from '../utils/format';
import { createSignedRevisionPdf } from '../utils/pdfSignature';
import { findThesisByQrScan } from '../utils/qrScanner';
import {
  getAdvisorQuotaError,
  getExaminerQuotaError,
  getProposalDeadline,
  validateStudentPdf,
} from '../utils/studentSubmission';

const STORAGE_KEY = 'istts_portal_ta_state_v3';

interface PersistedState {
  accounts: Record<UserRole, UserAccount>;
  studentAccounts: UserAccount[];
  dosenAccounts: UserAccount[];
  currentRole: UserRole | null;
  activeTab: string;
  activeSubTab: string | null;
  focusedThesisId: string | null;
  lecturers: LecturerProfile[];
  theses: ThesisRecord[];
  topics: TopicRecommendation[];
  pendingTopic: { studentId: string; topicId: string; previousName?: string; previousNim?: string } | null;
  archive: ArchiveEntry[];
  templates: OfficialTemplate[];
  notifications: NotificationItem[];
  period: AcademicPeriod;
  maxQuotas: MaxQuotaSetting[];
  baaRoomSlots: BaaRoomSlot[];
  doctoralStudents: DoctoralStudentRecord[];
  lecturerSchedules: LecturerScheduleItem[];
}

function releaseDraftTopic(state: PersistedState): TopicRecommendation[] {
  const draft = state.pendingTopic;
  if (!draft) return state.topics;
  return state.topics.map((topic) => topic.id === draft.topicId ? {
    ...topic, status: 'Tersedia', takenCount: Math.max(0, topic.takenCount - 1),
    reservedByName: draft.previousName, reservedByNim: draft.previousNim,
  } : topic);
}

function buildInitialState(): PersistedState {
  return {
    accounts: SEED_ACCOUNTS,
    studentAccounts: [SEED_ACCOUNTS.mahasiswa, SEED_NEW_STUDENT, SEED_QUOTA_STUDENT, SEED_LATE_STUDENT, SEED_REVISION_STUDENT, SEED_LATE_REVISION_STUDENT],
    dosenAccounts: [SEED_ACCOUNTS.dosen, SEED_EXAMINER_DOSEN],
    currentRole: null,
    activeTab: 'dashboard',
    activeSubTab: null,
    focusedThesisId: null,
    lecturers: SEED_LECTURERS,
    theses: [...SEED_THESES, SEED_QUOTA_ALLOCATION, SEED_LATE_REVISION_THESIS, ...SEED_PENGUJI_THESES],
    topics: SEED_TOPICS,
    pendingTopic: null,
    archive: SEED_ARCHIVE,
    templates: SEED_TEMPLATES,
    notifications: SEED_NOTIFICATIONS,
    period: SEED_PERIOD,
    maxQuotas: SEED_MAX_QUOTAS,
    baaRoomSlots: SEED_BAA_ROOM_SLOTS,
    doctoralStudents: SEED_DOCTORAL_STUDENTS,
    lecturerSchedules: SEED_LECTURER_SCHEDULES,
  };
}

function loadState(): PersistedState {
  try {
    if (new URLSearchParams(window.location.search).get('reset') === '1') {
      localStorage.removeItem(STORAGE_KEY);
      [
        'tuntas-proto-v2:persona',
        'tuntas-proto-v2:role',
        'tuntas-proto-v2:proposals',
        'tuntas-proto-v2:revisions',
        'tuntas-proto-v2:dekan:revision-code',
        'tuntas-proto-v2:dekan:last-decision',
        'tuntas-proto-v2:lecturers',
        'tuntas-proto-v2:quotas',
        'tuntas-proto-v2:andi:profile-name',
        'tuntas-proto-v2:andi:profile-email',
        'tuntas-proto-v2:budi:profile-name',
        'tuntas-proto-v2:budi:profile-email',
      ].forEach((key) => localStorage.removeItem(key));
      return buildInitialState();
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildInitialState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const fallback = buildInitialState();
    const missingExaminer = !parsed.dosenAccounts?.some(account => account.id === SEED_EXAMINER_DOSEN.id);
    const hasExistingPengujiSeed = parsed.theses?.some(t => t.id === 'ta-penguji-01') ?? false;
    const missingRevisionAccount = !parsed.studentAccounts?.some(account => account.id === SEED_REVISION_STUDENT.id);
    const mergedLecturers = parsed.lecturers
      ? Array.from(new Map([
          ...parsed.lecturers,
          ...(missingExaminer ? fallback.lecturers : []),
        ].map(l => [l.id, { ...l, maxExaminerQuota: l.maxExaminerQuota ?? 4 }])).values())
      : fallback.lecturers;
    const mergedThesesBase = parsed.theses
      ? [...parsed.theses, ...(!parsed.studentAccounts?.some(account => account.id === SEED_QUOTA_STUDENT.id) &&
          !parsed.theses.some(thesis => thesis.id === SEED_QUOTA_ALLOCATION.id) ? [SEED_QUOTA_ALLOCATION] : []),
          ...(!parsed.studentAccounts?.some(account => account.id === SEED_LATE_REVISION_STUDENT.id) &&
          !parsed.theses.some(thesis => thesis.studentId === SEED_LATE_REVISION_STUDENT.id)
            ? [SEED_LATE_REVISION_THESIS] : []),
          ...((missingExaminer || hasExistingPengujiSeed)
            ? SEED_PENGUJI_THESES.filter(pt => !parsed.theses?.some(t => t.id === pt.id))
            : [])]
      : fallback.theses;
    const mergedSchedules = parsed.lecturerSchedules
      ? Array.from(new Map([
          ...parsed.lecturerSchedules.map(s => ({ ...s, lecturerId: s.lecturerId ?? SEED_ACCOUNTS.dosen.id })),
          ...(missingExaminer ? fallback.lecturerSchedules.filter(s => s.lecturerId === SEED_EXAMINER_DOSEN.id) : []),
        ].map(s => [s.id, s])).values())
      : fallback.lecturerSchedules;
    const mergedNotifications = parsed.notifications
      ? [
          ...parsed.notifications.map((n) => {
            if (n.targetRole !== 'dosen' || n.targetDosenScenario) return n;
            const seededMatch = fallback.notifications.find((fn) => fn.id === n.id);
            return seededMatch
              ? { ...n, targetLecturerId: seededMatch.targetLecturerId, targetDosenScenario: seededMatch.targetDosenScenario }
              : n;
          }),
          ...((missingExaminer || hasExistingPengujiSeed)
            ? fallback.notifications.filter(fn => fn.targetLecturerId === SEED_EXAMINER_DOSEN.id && !parsed.notifications?.some(n => n.id === fn.id))
            : []),
        ]
      : fallback.notifications;
    const mergedDoctoral = parsed.doctoralStudents
      ? parsed.doctoralStudents.map(s => ({ ...s, promoterId: s.promoterId ?? SEED_ACCOUNTS.dosen.id }))
      : fallback.doctoralStudents;

    return {
      accounts: {
        ...fallback.accounts,
        ...parsed.accounts,
        dosen: {
          ...fallback.accounts.dosen,
          ...parsed.accounts?.dosen,
          dosenScenario: parsed.accounts?.dosen?.dosenScenario ?? (parsed.accounts?.dosen?.id === SEED_EXAMINER_DOSEN.id ? 'penguji' : 'pembimbing'),
        },
      },
      studentAccounts: Array.from(new Map([
        ...fallback.studentAccounts,
        ...(parsed.studentAccounts ?? []),
        parsed.accounts?.mahasiswa ?? fallback.accounts.mahasiswa,
      ].map(account => [account.id, account])).values()),
      dosenAccounts: Array.from(new Map([
        ...fallback.dosenAccounts,
        ...(parsed.dosenAccounts ?? []),
        ...(parsed.accounts?.dosen ? [{
          ...parsed.accounts.dosen,
          dosenScenario: parsed.accounts.dosen.dosenScenario ?? (parsed.accounts.dosen.id === SEED_EXAMINER_DOSEN.id ? 'penguji' as const : 'pembimbing' as const),
        }] : []),
      ].map(account => [account.id, account])).values()),
      currentRole: parsed.currentRole ?? null,
      activeTab: parsed.activeTab ?? 'dashboard',
      activeSubTab: parsed.activeSubTab ?? null,
      focusedThesisId: parsed.focusedThesisId ?? null,
      lecturers: mergedLecturers,
      theses: mergedThesesBase.map(thesis => {
        if (missingRevisionAccount && thesis.studentId === SEED_REVISION_STUDENT.id &&
            thesis.stage === 'Sidang Proposal' && needsRevision(thesis.status)) {
          return {
            ...thesis,
            stage: 'Revisi Proposal',
            revisionDeadline: thesis.revisionDeadline ?? fallback.period.revisionDeadline,
          };
        }
        if (thesis.id !== SEED_LATE_REVISION_THESIS.id) return thesis;
        const missingReviews = SEED_LATE_REVISION_THESIS.evaluations.filter(review =>
          !thesis.evaluations.some(saved => saved.stage === review.stage && saved.evaluatorId === review.evaluatorId),
        );
        return missingReviews.length ? { ...thesis, evaluations: [...thesis.evaluations, ...missingReviews] } : thesis;
      }),
      topics: parsed.topics ?? fallback.topics,
      pendingTopic: parsed.pendingTopic ?? null,
      archive: parsed.archive ?? fallback.archive,
      templates: parsed.templates ?? fallback.templates,
      notifications: mergedNotifications,
      period: parsed.period ?? fallback.period,
      maxQuotas: parsed.maxQuotas ?? fallback.maxQuotas,
      baaRoomSlots: parsed.baaRoomSlots ?? fallback.baaRoomSlots,
      doctoralStudents: mergedDoctoral,
      lecturerSchedules: mergedSchedules,
    };
  } catch {
    return buildInitialState();
  }
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'error';
  message: string;
}

export interface ProposalUploadPayload {
  submissionType: 'Judul Baru' | 'Perpanjangan';
  title: string;
  field: string;
  tags: string[];
  proposedAdvisor1Id: string;
  summary: string;
}

export interface UploadReceipt {
  title: string;
  advisor1Name: string;
  advisor2Name: string;
  semester: string;
  uploadedAt: string;
  fileName: string;
  fileSize: number;
}

interface PortalContextValue {
  currentUser: UserAccount | null;
  activeTab: string;
  activeSubTab: string | null;
  focusedThesisId: string | null;
  setActiveTab: (tab: string) => void;
  navigateWithContext: (tab: string, subTab?: string, thesisId?: string) => void;
  clearFocus: () => void;
  lecturers: LecturerProfile[];
  theses: ThesisRecord[];
  studentThesis: ThesisRecord | undefined;
  hasRequestedProposalSignatures: (proposalId: string) => boolean;
  requestProposalSignatures: (thesisId: string) => void;
  topics: TopicRecommendation[];
  archive: ArchiveEntry[];
  templates: OfficialTemplate[];
  notifications: NotificationItem[];
  unreadCount: number;
  period: AcademicPeriod;
  maxQuotas: MaxQuotaSetting[];
  baaRoomSlots: BaaRoomSlot[];
  doctoralStudents: DoctoralStudentRecord[];
  lecturerSchedules: LecturerScheduleItem[];
  preselectedTopic: TopicRecommendation | null;
  clearPreselectedTopic: () => void;
  previewFile: PreviewFilePayload | null;
  openFilePreview: (payload: PreviewFilePayload) => void;
  closeFilePreview: () => void;
  toast: ToastMessage | null;
  showToast: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: () => void;
  login: (identifier: string, password: string) => boolean;
  loginAsRole: (role: UserRole, accountId?: string) => void;
  switchRole: (role: UserRole) => void;
  logout: () => void;
  updateProfile: (updates: Pick<UserAccount, 'name' | 'email'>) => void;
  toggleDosenStructuralRole: (roleKey: DosenStructuralRole) => void;
  uploadProposal: (payload: ProposalUploadPayload, file: File) => Promise<UploadReceipt>;
  uploadRevision: (thesisId: string, summary: string, file: File, details?: RevisionDetails) => Promise<void>;
  submitDosenEvaluation: (
    thesisId: string,
    decision: AcademicStatus,
    notes: string,
    correctionFile?: File | null,
  ) => Promise<void>;
  approveRevision: (
    thesisIdOrQrToken: string,
    decision: 'Diterima' | 'Ditolak',
    notes: string,
    method?: RevisionApprovalMethod,
    options?: { signaturePngDataUrl?: string; useAiAutoPlacement?: boolean },
  ) => Promise<boolean>;
  approveRevisionByQr: (
    qrTokenOrThesisId: string,
    decision: 'Diterima' | 'Ditolak',
    notes: string,
  ) => Promise<boolean>;
  submitDefenseScore: (
    thesisId: string,
    decision: AcademicStatus,
    notes: string,
    correctionFile?: File | null,
  ) => Promise<void>;
  addManualExaminerEvaluation: (
    thesisId: string,
    payload: {
      evaluatorId: string;
      evaluatorName: string;
      evaluatorRole: ExaminerRole;
      status: ProposalDecisionStatus;
      notes: string;
    },
  ) => boolean;
  updateManualExaminerEvaluation: (
    thesisId: string,
    evaluationId: string,
    payload: {
      evaluatorId: string;
      evaluatorName: string;
      evaluatorRole: ExaminerRole;
      status: ProposalDecisionStatus;
      notes: string;
    },
  ) => void;
  saveProposalReviewers: (thesisId: string, reviewerIds: string[]) => void;
  saveTaExaminers: (thesisId: string, examinerIds: string[]) => boolean;
  assignThesisAdvisors: (thesisId: string, advisor1Id: string, advisor2Id: string) => boolean;
  kaprodiScheduleDefense: (thesisId: string, schedule: DefenseSchedule) => void;
  updateMaxQuotaSetting: (
    department: string,
    maxPerPeriod: number,
    maxPerSemester: number,
  ) => void;
  addTopicRecommendation: (
    topic: Pick<TopicRecommendation, 'title' | 'field' | 'quota' | 'description' | 'prerequisites'>,
  ) => void;
  setTopicStatus: (
    topicId: string,
    status: TopicRecommendation['status'],
    reservedByName?: string,
  ) => void;
  deleteTopicRecommendation: (topicId: string) => void;
  claimTopicForProposal: (topic: TopicRecommendation) => void;
  reviewDoctoralLog: (
    studentId: string,
    logId: string,
    status: 'Disetujui' | 'Perlu Revisi',
    promoterNote: string,
  ) => void;
  addDoctoralLogNote: (studentId: string, topic: string, progressSummary: string) => void;
  addDoctoralPublication: (
    studentId: string,
    publication: Omit<DoctoralPublication, 'id'>,
  ) => void;
  advanceDoctoralStage: (studentId: string, nextStage: DoctoralStage, notes: string) => void;
  addLecturerScheduleBlock: (item: Omit<LecturerScheduleItem, 'id'>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  resetDemoData: () => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

export const PortalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const proposalUploadPending = useRef(false);
  const latestState = useRef(state);
  useLayoutEffect(() => { latestState.current = state; }, [state]);
  const [previewFile, setPreviewFile] = useState<PreviewFilePayload | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota exceptions
    }
  }, [state]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string, type: ToastMessage['type'] = 'success') => {
    setToast({ id: `toast-${Date.now()}`, type, message });
  };

  const dismissToast = () => setToast(null);

  const currentUser = state.currentRole ? state.accounts[state.currentRole] : null;

  const preselectedTopic = currentUser?.role === 'mahasiswa' && currentUser.id === state.pendingTopic?.studentId
    ? state.topics.find((topic) => topic.id === state.pendingTopic?.topicId) ?? null
    : null;

  const studentThesis = useMemo(() => {
    const mhs = state.accounts.mahasiswa;
    return state.theses.find((item) => item.studentId === mhs.id && !item.isArchived);
  }, [state.theses, state.accounts.mahasiswa]);

  const roleNotifications = useMemo(() => {
    if (!currentUser) return [];
    return state.notifications
      .filter((n) => n.targetRole === currentUser.role || n.targetRole === 'all')
      .filter((n) => {
        if (currentUser.role === 'mahasiswa') {
          if (n.targetRole === 'all') return true;
          if (!n.targetThesisId) return currentUser.id === SEED_ACCOUNTS.mahasiswa.id;
          return state.theses.some(thesis => thesis.id === n.targetThesisId && thesis.studentId === currentUser.id);
        }
        if (currentUser.role === 'dosen') {
          if (n.targetRole === 'all') return true;
          if (n.targetDosenScenario && n.targetDosenScenario !== getDosenScenario(currentUser)) return false;
          if (n.targetLecturerId && n.targetLecturerId !== currentUser.id) return false;
          return true;
        }
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [state.notifications, state.theses, currentUser]);

  const unreadCount = useMemo(
    () => roleNotifications.filter((n) => !n.read).length,
    [roleNotifications],
  );

  const pushNotification = (
    prev: NotificationItem[],
    targetRole: UserRole | 'all',
    title: string,
    message: string,
    targetTab?: string,
    targetSubTab?: string,
    targetThesisId?: string,
    targetLecturerId?: string,
    targetDosenScenario?: DosenScenario,
  ): NotificationItem[] => [
    {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      targetRole,
      targetLecturerId,
      targetDosenScenario,
      title,
      message,
      createdAt: new Date().toISOString(),
      read: false,
      targetTab,
      targetSubTab,
      targetThesisId,
    },
    ...prev,
  ];

  const signatureRequestId = (proposalId: string, role: UserRole) => `proposal-signature-${proposalId}-${role}`;
  const hasRequestedProposalSignatures = (proposalId: string) =>
    state.notifications.some(notification => notification.id === signatureRequestId(proposalId, 'dosen'));

  const requestProposalSignatures = (thesisId: string) => {
    const createdAt = new Date().toISOString();
    setState(previous => {
      if (previous.currentRole !== 'mahasiswa') return previous;
      const student = previous.accounts.mahasiswa;
      const thesis = previous.theses.find(item => item.id === thesisId && item.studentId === student.id);
      if (!thesis) return previous;
      const result = getPublishedProposalResult(thesis);
      if (!result || previous.notifications.some(item => item.id === signatureRequestId(result.proposal.id, 'dosen'))) {
        return previous;
      }
      const requests = (['dosen', 'kaprodi', 'dekan'] as const).map((role): NotificationItem => ({
        id: signatureRequestId(result.proposal.id, role),
        targetRole: role,
        targetLecturerId: role === 'dosen' ? result.evaluation.evaluatorId : undefined,
        targetThesisId: thesisId,
        title: 'Permintaan TTD Hasil Sidang',
        message: `${student.name} (NRP ${student.identifier}) meminta tanda tangan untuk lembar hasil sidang proposal "${thesis.newTitle ?? thesis.title}".`,
        read: false,
        createdAt,
      }));
      return { ...previous, notifications: [...requests, ...previous.notifications] };
    });
  };

  const setActiveTab = (tab: string) => {
    setState((prev) => ({
      ...prev,
      activeTab: tab,
      activeSubTab: null,
      focusedThesisId: null,
    }));
  };

  const navigateWithContext = (tab: string, subTab?: string, thesisId?: string) => {
    setState((prev) => ({
      ...prev,
      activeTab: tab,
      activeSubTab: subTab ?? null,
      focusedThesisId: thesisId ?? null,
    }));
  };

  const clearFocus = () => {
    setState((prev) => ({
      ...prev,
      activeSubTab: null,
      focusedThesisId: null,
    }));
  };

  const login = (identifierInput: string, password: string): boolean => {
    const clean = identifierInput.trim().toLowerCase();
    const matched = [
      ...state.studentAccounts,
      ...state.dosenAccounts,
      ...Object.values(state.accounts),
    ].find(
      (acc) =>
        acc.username.toLowerCase() === clean ||
        acc.identifier.toLowerCase() === clean ||
        acc.email.toLowerCase() === clean ||
        acc.role === clean,
    );
    if (!matched || (matched.role === 'mahasiswa' && password !== 'istts2026')) {
      return false;
    }
    setState((prev) => ({
      ...prev,
      accounts:
        matched.role === 'mahasiswa'
          ? { ...prev.accounts, mahasiswa: matched }
          : matched.role === 'dosen'
            ? { ...prev.accounts, dosen: matched }
            : prev.accounts,
      studentAccounts: prev.studentAccounts.map(account => account.id === prev.accounts.mahasiswa.id ? prev.accounts.mahasiswa : account),
      dosenAccounts: prev.dosenAccounts.map(account => account.id === prev.accounts.dosen.id ? prev.accounts.dosen : account),
      topics: matched.role === 'mahasiswa' && matched.id !== prev.accounts.mahasiswa.id ? releaseDraftTopic(prev) : prev.topics,
      pendingTopic: matched.role === 'mahasiswa' && matched.id !== prev.accounts.mahasiswa.id ? null : prev.pendingTopic,
      currentRole: matched.role,
      activeTab: 'dashboard',
      activeSubTab: null,
      focusedThesisId: null,
    }));
    showToast(`Berhasil masuk sebagai ${matched.name}`);
    return true;
  };

  const loginAsRole = (role: UserRole, accountId?: string) => {
    const acc =
      role === 'mahasiswa'
        ? state.studentAccounts.find(student => student.id === (accountId ?? SEED_ACCOUNTS.mahasiswa.id)) ?? state.accounts.mahasiswa
        : role === 'dosen'
          ? state.dosenAccounts.find(dosen => dosen.id === (accountId ?? SEED_ACCOUNTS.dosen.id)) ?? state.accounts.dosen
          : state.accounts[role];
    setState((prev) => ({
      ...prev,
      accounts:
        role === 'mahasiswa'
          ? { ...prev.accounts, mahasiswa: acc }
          : role === 'dosen'
            ? { ...prev.accounts, dosen: acc }
            : prev.accounts,
      studentAccounts: prev.studentAccounts.map(account => account.id === prev.accounts.mahasiswa.id ? prev.accounts.mahasiswa : account),
      dosenAccounts: prev.dosenAccounts.map(account => account.id === prev.accounts.dosen.id ? prev.accounts.dosen : account),
      topics: role === 'mahasiswa' && acc.id !== prev.accounts.mahasiswa.id ? releaseDraftTopic(prev) : prev.topics,
      pendingTopic: role === 'mahasiswa' && acc.id !== prev.accounts.mahasiswa.id ? null : prev.pendingTopic,
      currentRole: role,
      activeTab: 'dashboard',
      activeSubTab: null,
      focusedThesisId: null,
    }));
    showToast(`Masuk ke portal sebagai ${acc.name}`);
  };

  const switchRole = (role: UserRole) => {
    const acc = state.accounts[role];
    setState((prev) => ({
      ...prev,
      currentRole: role,
      activeTab: 'dashboard',
      activeSubTab: null,
      focusedThesisId: null,
    }));
    showToast(`Peran aktif dialihkan ke ${acc.name}`);
  };

  const logout = () => {
    setState((prev) => ({
      ...prev,
      currentRole: null,
      activeTab: 'dashboard',
      activeSubTab: null,
      focusedThesisId: null,
    }));
  };

  const updateProfile = (updates: Pick<UserAccount, 'name' | 'email'>) => {
    if (!state.currentRole) return;
    const role = state.currentRole;
    const nextName = role === 'mahasiswa' ? state.accounts[role].name : updates.name.trim();
    const parts = nextName.split(/\s+/);
    const initials =
      parts.length >= 2
        ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
        : nextName.slice(0, 2).toUpperCase();

    setState((prev) => ({
      ...prev,
      studentAccounts: role === 'mahasiswa' ? prev.studentAccounts.map(account =>
        account.id === prev.accounts.mahasiswa.id ? { ...account, email: updates.email.trim() } : account) : prev.studentAccounts,
      dosenAccounts: role === 'dosen' ? prev.dosenAccounts.map(account =>
        account.id === prev.accounts.dosen.id ? { ...account, name: nextName, email: updates.email.trim(), initials } : account) : prev.dosenAccounts,
      accounts: {
        ...prev.accounts,
        [role]: {
          ...prev.accounts[role],
          name: nextName,
          email: updates.email.trim(),
          initials,
        },
      },
    }));
    showToast('Perubahan profil berhasil disimpan');
  };

  const toggleDosenStructuralRole = (roleKey: DosenStructuralRole) => {
    setState((prev) => {
      const currentRoles = prev.accounts.dosen.structuralRoles ?? [];
      const exists = currentRoles.includes(roleKey);
      const nextRoles = exists
        ? currentRoles.filter((r) => r !== roleKey)
        : [...currentRoles, roleKey];

      let nextTab = prev.activeTab;
      if (roleKey === 'promotor-s3' && exists && prev.activeTab === 'promotor-s3') {
        nextTab = 'dashboard';
      }
      if (roleKey === 'koordinator-jadwal' && exists && prev.activeTab === 'sinkronisasi-jadwal') {
        nextTab = 'dashboard';
      }

      const updatedDosen = {
        ...prev.accounts.dosen,
        structuralRoles: nextRoles,
      };

      return {
        ...prev,
        activeTab: nextTab,
        dosenAccounts: prev.dosenAccounts.map(d => d.id === updatedDosen.id ? updatedDosen : d),
        accounts: {
          ...prev.accounts,
          dosen: updatedDosen,
        },
      };
    });
    showToast('Konfigurasi peran struktural dosen diperbarui');
  };

  const uploadProposal = async (payload: ProposalUploadPayload, file: File): Promise<UploadReceipt> => {
    const student = state.accounts.mahasiswa;
    const isExtension = payload.submissionType === 'Perpanjangan';
    const draftTopicId = preselectedTopic?.id;
    const topicId = preselectedTopic && !isExtension && preselectedTopic.title === payload.title &&
      preselectedTopic.field === payload.field && preselectedTopic.lecturerId === payload.proposedAdvisor1Id
      ? draftTopicId : undefined;

    const validate = (current: PersistedState) => {
      if (current.currentRole !== 'mahasiswa' || current.accounts.mahasiswa.id !== student.id) {
        throw new Error('Sesi mahasiswa telah berubah. Buka kembali formulir pengajuan.');
      }
      if (Date.parse(getProposalDeadline(current.accounts.mahasiswa, current.period)) <= Date.now()) {
        throw new Error('Batas waktu pengajuan proposal telah berakhir.');
      }
      if (!payload.title.trim() || !payload.field.trim() || !payload.tags.length) {
        throw new Error('Lengkapi judul, bidang minat, dan minimal satu tag.');
      }
      const active = current.theses.find((item) => item.studentId === student.id && !item.isArchived);
      if (isExtension && active?.submissionType === 'Perpanjangan' &&
          (active.title !== payload.title || active.advisor1Id !== payload.proposedAdvisor1Id)) {
        throw new Error('Judul dan pembimbing perpanjangan sudah dikunci.');
      }
      const advisor2Id = isExtension ? active?.advisor2Id ?? '' : '';
      const retainedAdvisorIds = isExtension && active?.submissionType === 'Perpanjangan'
        ? [active.advisor1Id, advisor2Id] : [advisor2Id];
      const advisorError = getAdvisorQuotaError(payload.proposedAdvisor1Id, advisor2Id,
        current.lecturers, current.theses, student, current.period, current.maxQuotas, retainedAdvisorIds);
      if (advisorError) throw new Error(advisorError);
      if (draftTopicId !== (current.pendingTopic?.studentId === student.id ? current.pendingTopic.topicId : undefined)) {
        throw new Error('Pilihan topik berubah. Periksa kembali data proposal.');
      }
      if (topicId) {
        const topic = current.topics.find((item) => item.id === topicId);
        if (!topic || isExtension || topic.status !== 'Reserved' || topic.reservedByNim !== student.identifier ||
            topic.title !== payload.title || topic.field !== payload.field || topic.lecturerId !== payload.proposedAdvisor1Id) {
          throw new Error('Reservasi topik berubah. Bersihkan pilihan lalu pilih kembali topik yang tersedia.');
        }
      }
      return active;
    };

    if (proposalUploadPending.current) throw new Error('Pengajuan proposal sedang disimpan.');
    validate(state);
    proposalUploadPending.current = true;
    const fileId = `sub-${crypto.randomUUID()}`;
    let blobStored = false;
    try {
      const fileError = await validateStudentPdf(file);
      if (fileError) throw new Error(fileError);
      await saveFileBlob(fileId, file);
      blobStored = true;
      const current = latestState.current;
      const active = validate(current);
      const extension = isExtension ? active : undefined;
      const advisor2Id = extension?.advisor2Id ?? '';
      const thesisId = extension?.id ?? `ta-${crypto.randomUUID()}`;
      const uploadedAt = new Date().toISOString();
      const version = (extension?.submissions.filter((item) => item.kind === 'proposal').length ?? 0) + 1;
      const submission: SubmissionFile = {
        id: fileId, kind: 'proposal', versionLabel: `Proposal v${version}.0`, fileName: file.name,
        fileSize: file.size, uploadedAt, uploadedBy: student.name, summary: payload.summary,
        hasRealBlob: true,
      };
      const receipt: UploadReceipt = {
        title: payload.title,
        advisor1Name: current.lecturers.find((item) => item.id === payload.proposedAdvisor1Id)!.name,
        advisor2Name: current.lecturers.find((item) => item.id === advisor2Id)?.name ?? '',
        semester: current.period.semesterLabel, uploadedAt, fileName: file.name, fileSize: file.size,
      };
      const updated: ThesisRecord = {
        studentId: student.id, studentName: student.name, studentNim: student.identifier,
        programStudi: student.department, ipk: student.ipk ?? 3.5, sksWeight: 6,
        proposalReviewers: [], taExaminers: [], evaluations: [], skIssued: false,
        ...extension,
        id: thesisId, semester: receipt.semester, submissionType: payload.submissionType,
        title: payload.title, field: payload.field, tags: payload.tags, abstract: extension?.abstract ?? '',
        newTitle: extension?.title === payload.title ? extension.newTitle : undefined,
        stage: 'Verifikasi Kaprodi', status: 'Menunggu Verifikasi', updatedAt: uploadedAt,
        advisor1Id: payload.proposedAdvisor1Id, advisor2Id,
        proposedAdvisor1Id: payload.proposedAdvisor1Id, proposedAdvisor2Id: advisor2Id,
        submissions: [submission, ...(extension?.submissions ?? [])],
      };
      setState((prev) => {
        let notifications = pushNotification(prev.notifications, 'kaprodi', 'Proposal Baru Siap Plotting Reviewer',
          `${student.name} (${student.identifier}) mengunggah proposal dengan tag ${payload.tags.join(', ')}.`,
          'plotting-reviewer', 'proposal', thesisId);
        notifications = pushNotification(notifications, 'dosen', 'Tugas Review Proposal Baru',
          `${student.name} mengajukan proposal (${payload.submissionType}) pada bidang ${payload.field}.`,
          'tulis-review', 'review-list', thesisId, payload.proposedAdvisor1Id, 'pembimbing');
        notifications = pushNotification(notifications, 'mahasiswa', 'Bukti pengajuan proposal',
          `${receipt.title}. Pembimbing: ${[receipt.advisor1Name, receipt.advisor2Name].filter(Boolean).join(' dan ')}. ` +
          `${receipt.semester}, ${formatDateTimeId(uploadedAt)}. ${file.name} (${formatFileSize(file.size)}).`,
          'download-proposal', undefined, thesisId);

        const otherTheses = prev.theses.filter((item) => item.id !== thesisId);
        return {
          ...prev,
          theses: [updated, ...otherTheses.map((item) =>
            item.studentId === student.id && !item.isArchived ? { ...item, isArchived: true } : item)],
          topics: topicId ? prev.topics.map((item) => item.id === topicId && item.takenCount < item.quota
            ? { ...item, status: 'Tersedia' as const } : item) : releaseDraftTopic(prev),
          pendingTopic: null,
          notifications,
        };
      });
      showToast('Proposal berhasil diunggah.');
      return receipt;
    } catch (error) {
      if (blobStored) await deleteFileBlob(fileId);
      throw error;
    } finally {
      proposalUploadPending.current = false;
    }
  };

  const uploadRevision = async (
    thesisId: string, summary: string, file: File, details?: RevisionDetails,
  ) => {
    const validate = (current: PersistedState) => {
      const student = current.accounts.mahasiswa;
      const thesis = current.theses.find((item) => item.id === thesisId && !item.isArchived);
      if (!thesis || thesis.studentId !== student.id || current.currentRole !== 'mahasiswa') {
        throw new Error('Proposal aktif mahasiswa tidak ditemukan.');
      }
      if (!needsRevision(thesis.status)) throw new Error('Proposal ini tidak sedang meminta revisi.');
      if (Date.parse(thesis.revisionDeadline ?? current.period.revisionDeadline) <= Date.now()) {
        throw new Error('Batas waktu unggah revisi telah berakhir.');
      }
      if (!summary.trim()) throw new Error('Isi ringkasan perubahan revisi terlebih dahulu.');
      const saved = getRevisionDetails(thesis);
      const edited = details ?? saved;
      if (!edited.title.trim()) throw new Error('Isi judul tugas akhir terlebih dahulu.');
      if (saved.submissionType === 'Perpanjangan') {
        if (edited.submissionType !== saved.submissionType || edited.title.trim() !== saved.title ||
            edited.advisor1Id !== saved.advisor1Id || edited.advisor2Id !== saved.advisor2Id) {
          throw new Error('Jenis pengajuan, judul dan pembimbing perpanjangan sudah dikunci.');
        }
      } else {
        const retainedAdvisorIds = [
          edited.advisor1Id === saved.advisor1Id ? saved.advisor1Id : '',
          edited.advisor2Id === saved.advisor2Id ? saved.advisor2Id : '',
        ];
        const error = getAdvisorQuotaError(edited.advisor1Id, edited.advisor2Id, current.lecturers,
          current.theses, student, current.period, current.maxQuotas, retainedAdvisorIds);
        if (error) throw new Error(error);
      }
      return { thesis, edited, student };
    };

    validate(latestState.current);
    const fileError = await validateStudentPdf(file);
    if (fileError) throw new Error(fileError);
    const fileId = `rev-${crypto.randomUUID()}`;
    await saveFileBlob(fileId, file);
    try {
      const current = latestState.current;
      const { thesis, edited, student } = validate(current);
      const qrToken = nextRevisionToken(current.theses, thesis);
      const version = thesis.submissions.filter((submission) => submission.kind === 'revisi').length + 1;
      const uploadedAt = new Date().toISOString();
      const revision: SubmissionFile = {
        id: fileId, kind: 'revisi', versionLabel: `Revisi v${version}.0`,
        fileName: file.name, fileSize: file.size, uploadedAt, uploadedBy: student.name,
        summary: summary.trim(), hasRealBlob: true, revisionQrToken: qrToken,
      };

      flushSync(() => setState((prev) => {
        const title = edited.title.trim();
        const theses = prev.theses.map((item): ThesisRecord => item.id === thesisId ? {
          ...item, submissionType: edited.submissionType,
          newTitle: title === item.title ? undefined : title,
          advisor1Id: edited.advisor1Id, advisor2Id: edited.advisor2Id,
          proposedAdvisor1Id: edited.advisor1Id, proposedAdvisor2Id: edited.advisor2Id,
          stage: 'Revisi Proposal', status: 'Menunggu Verifikasi', revisionQrToken: qrToken,
          updatedAt: uploadedAt, submissions: [revision, ...item.submissions],
        } : item);
        let notifications = pushNotification(prev.notifications, 'dosen',
          `Permintaan Persetujuan Revisi: ${student.name}`,
          `${student.name} (${student.identifier}) mengunggah ${revision.versionLabel} untuk "${title}". Pengesahan dan TTD PDF dapat dilakukan via TTD langsung atau pemindaian QR proposal.`,
          'tulis-review', 'qr-approval', thesisId, edited.advisor1Id || thesis.advisor1Id, 'pembimbing');
        notifications = pushNotification(notifications, 'kaprodi',
          `Revisi Siap Verifikasi QR: ${student.name}`,
          `${student.name} mengunggah berkas ${revision.versionLabel} untuk "${title}" yang siap diverifikasi melalui QR Code.`,
          'plotting-reviewer', 'qr-approval', thesisId);
        return { ...prev, theses, notifications };
      }));
    } catch (error) {
      await deleteFileBlob(fileId);
      throw error;
    }
    showToast('Berkas revisi berhasil diunggah dan QR pengesahan proposal telah diterbitkan');
  };

  const saveOptionalCorrectionFile = async (
    correctionFile: File | null | undefined,
    notes: string,
    uploadedBy: string,
    versionLabel: string,
  ): Promise<SubmissionFile | undefined> => {
    if (!correctionFile) return undefined;
    const fileId = `kor-${Date.now()}`;
    await saveFileBlob(fileId, correctionFile);
    return {
      id: fileId,
      kind: 'koreksi',
      versionLabel,
      fileName: correctionFile.name,
      fileSize: correctionFile.size,
      uploadedAt: new Date().toISOString(),
      uploadedBy,
      summary: notes,
      hasRealBlob: true,
    };
  };

  const submitDosenEvaluation = async (
    thesisId: string,
    decision: AcademicStatus,
    notes: string,
    correctionFile?: File | null,
  ) => {
    const dosen = latestState.current.accounts.dosen;
    const uploadedCorrection = await saveOptionalCorrectionFile(
      correctionFile,
      notes,
      dosen.name,
      isDosenPenguji(dosen) ? 'Catatan Koreksi Penguji' : 'Catatan Koreksi Dosen',
    );

    setState((prev) => {
      const target = prev.theses.find((t) => t.id === thesisId);
      if (!target) return prev;

      const evaluatorRole = getProposalReviewerRole(target, dosen.id);

      const newEval: EvaluationRecord = {
        id: `eval-${Date.now()}`,
        evaluatorId: dosen.id,
        evaluatorName: dosen.name,
        evaluatorRole,
        stage: target.stage,
        status: decision,
        notes,
        evaluatedAt: new Date().toISOString(),
        correctionFile: uploadedCorrection,
        ...(target.stage === 'Revisi Proposal' ? { approvalMethod: 'ttd-dosen' as const } : {}),
      };

      const nextStage =
        isApprovedStatus(decision) && target.stage === 'Revisi Proposal'
          ? ('Pengesahan Akhir' as const)
          : needsRevision(decision) && target.stage === 'Sidang Proposal'
            ? ('Revisi Proposal' as const)
            : target.stage;

      const updatedTheses = prev.theses.map((item) =>
        item.id === thesisId
          ? {
              ...item,
              status: decision,
              stage: nextStage,
              ...(target.stage === 'Revisi Proposal' && isApprovedStatus(decision)
                ? { revisionApprovalMethod: 'ttd-dosen' as const }
                : {}),
              ...(needsRevision(decision)
                ? { revisionDeadline: prev.period.revisionDeadline }
                : {}),
              updatedAt: new Date().toISOString(),
              evaluations: [newEval, ...item.evaluations],
              submissions: uploadedCorrection
                ? [uploadedCorrection, ...item.submissions]
                : item.submissions,
            }
          : item,
      );

      const decisionLabel = formatProposalStatusLabel(decision);
      const notifs = pushNotification(
        prev.notifications,
        'mahasiswa',
        `Pembaruan Evaluasi: ${decisionLabel}`,
        `${dosen.name} memberikan status "${decisionLabel}" pada berkas Anda.`,
        needsRevision(decision) ? 'upload-revisi' : 'hasil-sidang',
      );

      return {
        ...prev,
        theses: updatedTheses,
        notifications: notifs,
      };
    });

    showToast('Catatan review dan evaluasi berhasil disimpan');
  };

  const approveRevision = async (
    thesisIdOrQrToken: string,
    decision: 'Diterima' | 'Ditolak',
    notes: string,
    method: RevisionApprovalMethod = 'qr-opsional',
    options?: { signaturePngDataUrl?: string; useAiAutoPlacement?: boolean },
  ): Promise<boolean> => {
    const target = findThesisByQrScan(state.theses, thesisIdOrQrToken);
    if (!target) {
      showToast(
        method === 'qr-opsional'
          ? 'Kode QR revisi proposal tidak dikenali atau sudah diarsipkan.'
          : 'Data revisi mahasiswa tidak ditemukan pada sistem.',
        'error',
      );
      return false;
    }

    const actor = currentUser ?? state.accounts.dosen;
    const statusFinal: AcademicStatus = decision === 'Diterima' ? 'Approved' : 'Minor';
    const evaluatorRole =
      actor.role === 'kaprodi'
        ? 'Kaprodi'
        : target.advisor1Id === actor.id
          ? 'Pembimbing 1'
          : target.advisor2Id === actor.id
            ? 'Pembimbing 2'
            : 'Penguji 1';

    const noteSuffix =
      actor.role === 'kaprodi'
        ? '(Verifikasi QR Pengesahan Proposal)'
        : method === 'qr-opsional'
          ? '(Pengesahan Otomatis QR Code — TTD Digital PDF)'
          : '(Persetujuan Langsung / TTD Dosen)';

    const notifTitle =
      actor.role === 'kaprodi'
        ? `Verifikasi QR Revisi: ${decision === 'Diterima' ? 'Disetujui' : 'Ditolak'}`
        : method === 'ttd-dosen'
          ? `Persetujuan Revisi (TTD Dosen): ${decision === 'Diterima' ? 'Disetujui' : 'Ditolak'}`
          : `Pengesahan Revisi & TTD PDF (QR): ${decision === 'Diterima' ? 'Disetujui' : 'Ditolak'}`;

    const notifMessage =
      actor.role === 'kaprodi'
        ? `${actor.name} memverifikasi revisi melalui QR Code dengan status "${statusFinal}".`
        : method === 'ttd-dosen'
          ? `${actor.name} menyetujui revisi dan membubuhkan TTD digital pada PDF ("${statusFinal}").`
          : `${actor.name} memindai QR pengesahan proposal sehingga TTD elektronik otomatis dibubuhkan pada PDF revisi.`;

    const signedAtIso = new Date().toISOString();
    let signedSubmission: SubmissionFile | null = null;

    if (decision === 'Diterima') {
      const sourceSubmission =
        target.submissions.find(
          (s) => s.kind === 'revisi' && !s.fileName.includes('_TTD_Disahkan'),
        ) ?? target.submissions[0];
      if (sourceSubmission) {
        try {
          const sourceBlob = await resolvePdfPayload(
            submissionPdf(target, sourceSubmission),
            false,
          );
          const useAiAutoPlacement = options?.useAiAutoPlacement ?? method === 'qr-opsional';
          const signedBlob = await createSignedRevisionPdf({
            sourceBlob,
            proposalTitle: target.newTitle ?? target.title,
            studentName: target.studentName,
            studentNim: target.studentNim,
            versionLabel: sourceSubmission.versionLabel,
            signerName: actor.name,
            signerIdentifier: actor.identifier,
            signerRole: evaluatorRole,
            signedAtIso,
            notes,
            approvalMethod: method,
            signaturePngDataUrl: options?.signaturePngDataUrl,
            useAiAutoPlacement,
          });
          const signedFileId = `ttd-${Date.now()}`;
          await saveFileBlob(signedFileId, signedBlob);
          signedSubmission = {
            id: signedFileId,
            kind: 'revisi',
            versionLabel: `${sourceSubmission.versionLabel} (Disahkan TTD)`,
            fileName: sourceSubmission.fileName.replace(/(_TTD_Disahkan)?\.pdf$/i, '_TTD_Disahkan.pdf'),
            fileSize: signedBlob.size,
            uploadedAt: signedAtIso,
            uploadedBy: actor.name,
            summary: options?.signaturePngDataUrl
              ? `Dokumen disahkan melalui QR dan TTD PNG ${actor.name} disematkan otomatis oleh AI (simulasi).`
              : method === 'qr-opsional'
                ? `Dokumen disahkan dan dibubuhi TTD elektronik otomatis melalui pemindaian QR oleh ${actor.name}.`
                : `Dokumen disahkan dan dibubuhi TTD elektronik oleh ${actor.name}.`,
            hasRealBlob: true,
          };
        } catch {
          // If PDF stamping fails unexpectedly, state approval still proceeds cleanly.
          signedSubmission = null;
        }
      }
    }

    setState((prev) => {
      const evalRecord: EvaluationRecord = {
        id: `eval-${method === 'ttd-dosen' ? 'ttd' : 'qr'}-${Date.now()}`,
        evaluatorId: actor.id,
        evaluatorName: actor.name,
        evaluatorRole,
        stage: 'Revisi Proposal',
        status: statusFinal,
        notes: `${notes} ${noteSuffix}`,
        evaluatedAt: signedAtIso,
        approvalMethod: method,
      };

      const updatedTheses = prev.theses.map((item) =>
        item.id === target.id
          ? {
              ...item,
              status: statusFinal,
              stage:
                decision === 'Diterima'
                  ? ('Pengesahan Akhir' as const)
                  : ('Revisi Proposal' as const),
              revisionApprovalMethod: decision === 'Diterima' ? method : undefined,
              updatedAt: signedAtIso,
              evaluations: [evalRecord, ...item.evaluations],
              submissions: signedSubmission
                ? [signedSubmission, ...item.submissions]
                : item.submissions,
            }
          : item,
      );

      const notifs = pushNotification(
        prev.notifications,
        'mahasiswa',
        notifTitle,
        notifMessage,
        decision === 'Diterima' ? 'download-proposal' : 'upload-revisi',
        undefined,
        target.id,
      );

      return {
        ...prev,
        theses: updatedTheses,
        notifications: notifs,
      };
    });

    if (decision === 'Diterima') {
      showToast(
        actor.role === 'kaprodi'
          ? `Revisi ${target.studentName} disetujui via QR dan PDF dibubuhi TTD pengesahan`
          : method === 'ttd-dosen'
            ? `Revisi ${target.studentName} disetujui dan TTD dibubuhkan pada PDF`
            : `QR berhasil dipindai: revisi disahkan dan TTD otomatis terpasang pada PDF`,
      );
    } else {
      showToast(`Revisi ${target.studentName} ditolak dan dikembalikan untuk perbaikan`);
    }
    return true;
  };

  const approveRevisionByQr = async (
    qrTokenOrThesisId: string,
    decision: 'Diterima' | 'Ditolak',
    notes: string,
  ): Promise<boolean> => approveRevision(qrTokenOrThesisId, decision, notes, 'qr-opsional');

  const submitDefenseScore = async (
    thesisId: string,
    decision: AcademicStatus,
    notes: string,
    correctionFile?: File | null,
  ) => {
    const dosen = latestState.current.accounts.dosen;
    const isPenguji = isDosenPenguji(dosen);
    const uploadedCorrection = await saveOptionalCorrectionFile(
      correctionFile,
      notes,
      dosen.name,
      isPenguji ? 'Catatan Koreksi Penguji' : 'Catatan Koreksi Sidang',
    );

    setState((prev) => {
      const target = prev.theses.find((t) => t.id === thesisId);
      if (!target) return prev;

      const evaluatorRole = isPenguji
        ? target.defenseSchedule?.examiner2Id === dosen.id
          ? 'Penguji 2'
          : 'Penguji 1'
        : target.advisor2Id === dosen.id
          ? 'Pembimbing 2'
          : 'Pembimbing 1';

      const evalRecord: EvaluationRecord = {
        id: `eval-def-${Date.now()}`,
        evaluatorId: dosen.id,
        evaluatorName: dosen.name,
        evaluatorRole,
        stage: 'Sidang Proposal',
        status: decision,
        notes,
        evaluatedAt: new Date().toISOString(),
        correctionFile: uploadedCorrection,
      };

      const requiresRevision = needsRevision(decision);

      const nextStage = requiresRevision
        ? ('Revisi Proposal' as const)
        : isApprovedStatus(decision)
          ? ('Pengesahan Akhir' as const)
          : ('Sidang Proposal' as const);

      const updatedTheses = prev.theses.map((item) =>
        item.id === thesisId
          ? {
              ...item,
              stage: nextStage,
              status: decision,
              revisionDeadline: requiresRevision
                ? prev.period.revisionDeadline
                : item.revisionDeadline,
              updatedAt: new Date().toISOString(),
              evaluations: [evalRecord, ...item.evaluations],
              submissions: uploadedCorrection
                ? [uploadedCorrection, ...item.submissions]
                : item.submissions,
            }
          : item,
      );

      const decisionLabel = formatProposalStatusLabel(decision);
      const notifs = pushNotification(
        prev.notifications,
        'mahasiswa',
        'Hasil Sidang Proposal Telah Dirilis',
        `${dosen.name} menetapkan keputusan "${decisionLabel}" pada hasil sidang proposal Anda.`,
        'hasil-sidang',
      );
      const kaprodiNotifs = pushNotification(
        notifs,
        'kaprodi',
        'Hasil Sidang Direview',
        `${dosen.name} (${evaluatorRole}) mengirim hasil sidang ${target.studentName}: ${decision}. Catatan: ${notes}`,
        'laporan',
        undefined,
        thesisId,
      );

      return {
        ...prev,
        theses: updatedTheses,
        notifications: kaprodiNotifs,
      };
    });

    showToast(`Hasil sidang proposal (${formatProposalStatusLabel(decision)}) berhasil disimpan`);
  };

  const addManualExaminerEvaluation = (
    thesisId: string,
    payload: {
      evaluatorId: string;
      evaluatorName: string;
      evaluatorRole: ExaminerRole;
      status: ProposalDecisionStatus;
      notes: string;
    },
  ): boolean => {
    const existing = latestState.current.theses.find((t) => t.id === thesisId);
    if (!existing) return false;
    const examinerCount = existing.evaluations.filter((ev) => isExaminerRole(ev.evaluatorRole)).length;
    if (examinerCount >= 4) {
      showToast('Maksimal 4 catatan penguji untuk setiap sidang proposal.', 'error');
      return false;
    }

    const evaluatedAt = new Date().toISOString();
    setState((prev) => {
      const target = prev.theses.find((t) => t.id === thesisId);
      if (!target) return prev;
      if (target.evaluations.filter((ev) => isExaminerRole(ev.evaluatorRole)).length >= 4) {
        return prev;
      }
      const evalRecord: EvaluationRecord = {
        id: `eval-manual-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        evaluatorId: payload.evaluatorId,
        evaluatorName: payload.evaluatorName,
        evaluatorRole: payload.evaluatorRole,
        stage: 'Sidang Proposal',
        status: payload.status,
        notes: payload.notes,
        evaluatedAt,
      };
      return {
        ...prev,
        theses: prev.theses.map((item) =>
          item.id === thesisId
            ? {
                ...item,
                updatedAt: evaluatedAt,
                evaluations: [evalRecord, ...item.evaluations],
              }
            : item,
        ),
      };
    });
    showToast(`Catatan ${payload.evaluatorRole} (${payload.evaluatorName}) berhasil ditambahkan`);
    return true;
  };

  const updateManualExaminerEvaluation = (
    thesisId: string,
    evaluationId: string,
    payload: {
      evaluatorId: string;
      evaluatorName: string;
      evaluatorRole: ExaminerRole;
      status: ProposalDecisionStatus;
      notes: string;
    },
  ) => {
    const evaluatedAt = new Date().toISOString();
    setState((prev) => {
      const target = prev.theses.find((t) => t.id === thesisId);
      if (!target) return prev;
      return {
        ...prev,
        theses: prev.theses.map((item) =>
          item.id === thesisId
            ? {
                ...item,
                updatedAt: evaluatedAt,
                evaluations: item.evaluations.map((ev) =>
                  ev.id === evaluationId
                    ? {
                        ...ev,
                        evaluatorId: payload.evaluatorId,
                        evaluatorName: payload.evaluatorName,
                        evaluatorRole: payload.evaluatorRole,
                        status: payload.status,
                        notes: payload.notes,
                        evaluatedAt,
                      }
                    : ev,
                ),
              }
            : item,
        ),
      };
    });
    showToast(`Catatan ${payload.evaluatorRole} (${payload.evaluatorName}) berhasil diperbarui`);
  };

  const saveProposalReviewers = (thesisId: string, reviewerIds: string[]) => {
    const capped = reviewerIds.slice(0, 4);
    setState((prev) => {
      const target = prev.theses.find((t) => t.id === thesisId);
      if (!target) return prev;
      const updatedTheses = prev.theses.map((item) =>
        item.id === thesisId
          ? {
              ...item,
              proposalReviewers: capped,
              status: 'Diterima' as const,
              updatedAt: new Date().toISOString(),
            }
          : item,
      );

      let notifs = prev.notifications;
      for (const reviewerId of capped) {
        const reviewerEmail = prev.dosenAccounts.find((account) => account.id === reviewerId)?.email;
        notifs = pushNotification(
          notifs,
          'dosen',
          `Simulasi Email Penugasan Reviewer: ${target.studentName}`,
          `Kepada: ${reviewerEmail ?? 'akun dosen terplot'} · Kaprodi menugaskan Anda sebagai reviewer proposal untuk ${target.studentName} (${target.studentNim}), "${target.newTitle ?? target.title}" — ${target.programStudi}, ${target.semester}. Ini simulasi email pada portal lokal.`,
          'tulis-review',
          'review-list',
          thesisId,
          reviewerId,
          'pembimbing',
        );
      }
      for (const pengujiAcc of prev.dosenAccounts.filter(
        (acc) => isDosenPenguji(acc) && capped.includes(acc.id),
      )) {
        notifs = pushNotification(
          notifs,
          'dosen',
          `Penugasan Review Proposal: ${target.studentName}`,
          `Kaprodi menugaskan Anda pada tim reviewer (${capped.length} dosen) untuk mereview dan menilai proposal "${target.newTitle ?? target.title}".`,
          'review-proposal-penguji',
          'assigned-proposals',
          thesisId,
          pengujiAcc.id,
          'penguji',
        );
      }
      notifs = pushNotification(
        notifs,
        'mahasiswa',
        'Tim Reviewer Proposal Telah Ditetapkan',
        `Proposal Anda telah di-plot kepada ${capped.length} dosen reviewer dan siap dijadwalkan sidang.`,
        'dashboard',
      );

      return {
        ...prev,
        theses: updatedTheses,
        notifications: notifs,
      };
    });
    showToast('Plotting reviewer proposal berhasil disimpan');
  };

  const saveTaExaminers = (thesisId: string, examinerIds: string[]): boolean => {
    const target = state.theses.find((t) => t.id === thesisId);
    if (!target) return false;

    const capped = examinerIds.slice(0, 4);
    if (target.proposalReviewers.length >= 2) {
      const overlapCount = capped.filter((id) =>
        target.proposalReviewers.includes(id),
      ).length;
      if (overlapCount < 2) {
        showToast(
          'Minimal 2 dosen penguji TA wajib berasal dari tim reviewer proposal mahasiswa ini.',
          'error',
        );
        return false;
      }
    }
    const quotaError = getExaminerQuotaError(target, capped, state.lecturers, state.theses);
    if (quotaError) {
      showToast(quotaError, 'error');
      return false;
    }

    setState((prev) => {
      let notifications = prev.notifications;
      const targetExaminers = Array.from(new Set(capped));
      for (const examinerId of targetExaminers) {
        notifications = pushNotification(
          notifications,
          'dosen',
          `Simulasi Email Penugasan Penguji TA: ${target.studentName}`,
          `Kepada: ${prev.dosenAccounts.find((account) => account.id === examinerId)?.email ?? 'akun dosen terplot'} · Kaprodi menugaskan Anda sebagai penguji TA untuk ${target.studentName} (${target.studentNim}), "${target.newTitle ?? target.title}" — ${target.programStudi}, ${target.semester}. Ini simulasi email pada portal lokal.`,
          'sidang-proposal',
          undefined,
          thesisId,
          examinerId,
        );
      }
      return {
        ...prev,
        theses: prev.theses.map((item) =>
          item.id === thesisId
            ? { ...item, taExaminers: capped, updatedAt: new Date().toISOString() }
            : item,
        ),
        notifications,
      };
    });
    showToast('Plotting penguji Tugas Akhir berhasil disimpan');
    return true;
  };

  const assignThesisAdvisors = (
    thesisId: string,
    advisor1Id: string,
    advisor2Id: string,
  ): boolean => {
    const target = state.theses.find((item) => item.id === thesisId);
    if (!target) return false;
    const student = state.studentAccounts.find((account) => account.id === target.studentId) ??
      { department: target.programStudi };
    const quotaError = getAdvisorQuotaError(
      advisor1Id,
      advisor2Id,
      state.lecturers,
      state.theses,
      student,
      state.period,
      state.maxQuotas,
      [target.advisor1Id, target.advisor2Id].filter(Boolean),
    );
    if (quotaError) {
      showToast(quotaError, 'error');
      return false;
    }

    setState((prev) => {
      const thesis = prev.theses.find((item) => item.id === thesisId);
      if (!thesis) return prev;
      let notifications = prev.notifications;
      for (const lecturerId of [advisor1Id, advisor2Id].filter(Boolean)) {
        const email = prev.dosenAccounts.find((account) => account.id === lecturerId)?.email;
        notifications = pushNotification(
          notifications,
          'dosen',
          `Simulasi Email Penugasan Pembimbing: ${thesis.studentName}`,
          `Kepada: ${email ?? 'akun dosen terplot'} · Kaprodi menetapkan Anda sebagai ${lecturerId === advisor1Id ? 'pembimbing utama' : 'co-pembimbing'} ${thesis.studentName} (${thesis.studentNim}), "${thesis.newTitle ?? thesis.title}". Ini simulasi email pada portal lokal.`,
          'tulis-review',
          'review-list',
          thesisId,
          lecturerId,
        );
      }
      notifications = pushNotification(
        notifications,
        'mahasiswa',
        'Pembimbing Proposal Ditetapkan',
        `Kaprodi menetapkan ${prev.lecturers.find((item) => item.id === advisor1Id)?.name ?? 'pembimbing utama'}${advisor2Id ? ` dan ${prev.lecturers.find((item) => item.id === advisor2Id)?.name ?? 'co-pembimbing'}` : ''} sebagai tim pembimbing Anda.`,
        'dashboard',
        undefined,
        thesisId,
      );
      return {
        ...prev,
        theses: prev.theses.map((item) =>
          item.id === thesisId
            ? {
                ...item,
                advisor1Id,
                advisor2Id,
                proposedAdvisor1Id: advisor1Id,
                proposedAdvisor2Id: advisor2Id,
                updatedAt: new Date().toISOString(),
              }
            : item,
        ),
        notifications,
      };
    });
    showToast('Pembimbing dan co-pembimbing berhasil disimpan');
    return true;
  };

  const kaprodiScheduleDefense = (thesisId: string, schedule: DefenseSchedule) => {
    setState((prev) => {
      const target = prev.theses.find((t) => t.id === thesisId);
      if (!target) return prev;

      const updatedTheses = prev.theses.map((item) =>
        item.id === thesisId
          ? {
              ...item,
              stage: 'Sidang Proposal' as const,
              status: 'Menunggu Verifikasi' as const,
              defenseSchedule: schedule,
              updatedAt: new Date().toISOString(),
            }
          : item,
      );

      const [startTime = '09:00', endPart = '10:00 WIB'] = schedule.time.split(' - ');
      const endTime = endPart.replace(' WIB', '').trim();
      const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
      const parsedDate = new Date(schedule.date);
      const dayOfWeek = Number.isNaN(parsedDate.getTime())
        ? 'Terjadwal'
        : dayNames[parsedDate.getDay()];

      const examinerIds = Array.from(new Set([schedule.examiner1Id, schedule.examiner2Id].filter(Boolean)));
      const newCalendarEntries: LecturerScheduleItem[] = examinerIds.map((examinerId, idx) => ({
        id: `sch-def-${Date.now()}-${idx}`,
        lecturerId: examinerId,
        dayOfWeek,
        date: schedule.date,
        startTime: startTime.trim(),
        endTime,
        title: `Sidang Proposal: ${target.studentName} (${target.studentNim})`,
        category: 'Sidang Terkonfirmasi',
        room: schedule.room,
        thesisId: target.id,
      }));

      const filteredSchedules = prev.lecturerSchedules.filter(
        (s) => !(s.category === 'Sidang Terkonfirmasi' && s.thesisId === target.id),
      );

      let notifs = pushNotification(
        prev.notifications,
        'mahasiswa',
        'Jadwal Sidang Proposal Ditetapkan',
        `Sidang dijadwalkan pada ${schedule.date} pukul ${schedule.time} di ${schedule.room}.`,
        'dashboard',
      );
      for (const examinerId of examinerIds) {
        notifs = pushNotification(
          notifs,
          'dosen',
          `Jadwal Sidang Terkonfirmasi: ${target.studentName}`,
          `Slot bebas bentrok pada ${schedule.date} pukul ${schedule.time} di ${schedule.room} telah masuk ke kalender Anda.`,
          'sidang-proposal',
          'input-hasil',
          target.id,
          examinerId,
          'penguji',
        );
      }

      return {
        ...prev,
        theses: updatedTheses,
        lecturerSchedules: [...filteredSchedules, ...newCalendarEntries],
        notifications: notifs,
      };
    });

    showToast('Jadwal Sidang Proposal bebas bentrok diterbitkan dan disinkronkan ke kalender');
  };

  const updateMaxQuotaSetting = (
    department: string,
    maxPerPeriod: number,
    maxPerSemester: number,
  ) => {
    setState((prev) => ({
      ...prev,
      maxQuotas: prev.maxQuotas.map((q) =>
        q.department === department ? { ...q, maxPerPeriod, maxPerSemester } : q,
      ),
      lecturers:
        department === 'S1 Informatika'
          ? prev.lecturers.map((l) => ({ ...l, maxQuota: maxPerPeriod }))
          : prev.lecturers,
    }));
    showToast(`Batas maksimum bimbingan ${department} berhasil disimpan`);
  };

  const addTopicRecommendation = (
    topic: Pick<TopicRecommendation, 'title' | 'field' | 'quota' | 'description' | 'prerequisites'>,
  ) => {
    const dosen = state.accounts.dosen;
    const newTopic: TopicRecommendation = {
      id: `top-${Date.now()}`,
      title: topic.title,
      field: topic.field,
      lecturerId: dosen.id,
      lecturerName: dosen.name,
      quota: topic.quota,
      takenCount: 0,
      status: 'Tersedia',
      description: topic.description,
      prerequisites: topic.prerequisites,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      topics: [newTopic, ...prev.topics],
      notifications: pushNotification(
        prev.notifications,
        'mahasiswa',
        'Rekomendasi Topik Baru Tersedia',
        `${dosen.name} menambahkan topik: ${topic.title}`,
        'rekomendasi-judul',
      ),
    }));
    showToast('Rekomendasi judul proposal berhasil ditambahkan');
  };

  const setTopicStatus = (
    topicId: string,
    status: TopicRecommendation['status'],
    reservedByName?: string,
  ) => {
    setState((prev) => ({
      ...prev,
      pendingTopic: prev.pendingTopic?.topicId === topicId ? null : prev.pendingTopic,
      topics: (prev.pendingTopic?.topicId === topicId ? releaseDraftTopic(prev) : prev.topics).map((t) =>
        t.id === topicId
          ? {
              ...t,
              status,
              reservedByNim: status === 'Reserved' && !reservedByName ? t.reservedByNim : undefined,
              reservedByName:
                status === 'Reserved'
                  ? reservedByName?.trim() || t.reservedByName || 'Mahasiswa Terdaftar'
                  : undefined,
            }
          : t,
      ),
    }));
    showToast(`Status topik diperbarui menjadi ${status}`);
  };

  const deleteTopicRecommendation = (topicId: string) => {
    setState((prev) => ({
      ...prev,
      topics: prev.topics.filter((t) => t.id !== topicId),
      pendingTopic: prev.pendingTopic?.topicId === topicId ? null : prev.pendingTopic,
    }));
    showToast('Topik rekomendasi telah dihapus');
  };

  const claimTopicForProposal = (topic: TopicRecommendation) => {
    const student = state.accounts.mahasiswa;
    if (state.currentRole !== 'mahasiswa') return;
    if (Date.parse(getProposalDeadline(state.accounts.mahasiswa, state.period)) <= Date.now()) {
      showToast('Batas waktu pengajuan proposal telah berakhir.', 'error');
      return;
    }
    if (preselectedTopic?.id === topic.id) {
      setActiveTab('upload-proposal');
      return;
    }
    const selected = state.topics.find((item) => item.id === topic.id);
    if (!selected || selected.status !== 'Tersedia' || selected.takenCount >= selected.quota ||
        selected.reservedByNim === student.identifier) {
      showToast('Topik sudah tidak tersedia.', 'error');
      return;
    }
    const advisorError = getAdvisorQuotaError(selected.lecturerId, '', state.lecturers, state.theses,
      student, state.period, state.maxQuotas);
    if (advisorError) {
      showToast(advisorError, 'error');
      return;
    }
    setState((prev) => ({
      ...prev,
      activeTab: 'upload-proposal', activeSubTab: null, focusedThesisId: null,
      topics: releaseDraftTopic(prev).map((item) => item.id === topic.id ? {
        ...item, takenCount: item.takenCount + 1, status: 'Reserved',
        reservedByName: student.name, reservedByNim: student.identifier,
      } : item),
      pendingTopic: { topicId: selected.id, studentId: student.id,
        previousName: selected.reservedByName, previousNim: selected.reservedByNim },
    }));
  };

  const clearPreselectedTopic = () => {
    setState((prev) => prev.currentRole === 'mahasiswa' && prev.pendingTopic?.studentId === prev.accounts.mahasiswa.id
      ? { ...prev, topics: releaseDraftTopic(prev), pendingTopic: null }
      : prev);
  };

  const reviewDoctoralLog = (
    studentId: string,
    logId: string,
    status: 'Disetujui' | 'Perlu Revisi',
    promoterNote: string,
  ) => {
    setState((prev) => ({
      ...prev,
      doctoralStudents: prev.doctoralStudents.map((s) =>
        s.id === studentId
          ? {
              ...s,
              updatedAt: new Date().toISOString(),
              logBooks: s.logBooks.map((log) =>
                log.id === logId ? { ...log, status, promoterNote } : log,
              ),
            }
          : s,
      ),
    }));
    showToast(`Catatan log book riset S3 disimpan (${status})`);
  };

  const addDoctoralLogNote = (studentId: string, topic: string, progressSummary: string) => {
    setState((prev) => ({
      ...prev,
      doctoralStudents: prev.doctoralStudents.map((s) =>
        s.id === studentId
          ? {
              ...s,
              updatedAt: new Date().toISOString(),
              logBooks: [
                {
                  id: `log-s3-${Date.now()}`,
                  date: new Date().toISOString().slice(0, 10),
                  topic,
                  progressSummary,
                  status: 'Disetujui',
                  promoterNote: 'Dicatat oleh Promotor / Ko-Promotor.',
                },
                ...s.logBooks,
              ],
            }
          : s,
      ),
    }));
    showToast('Entri log book bimbingan S3 berhasil ditambahkan');
  };

  const addDoctoralPublication = (
    studentId: string,
    publication: Omit<DoctoralPublication, 'id'>,
  ) => {
    setState((prev) => ({
      ...prev,
      doctoralStudents: prev.doctoralStudents.map((s) =>
        s.id === studentId
          ? {
              ...s,
              updatedAt: new Date().toISOString(),
              publications: [
                { ...publication, id: `pub-s3-${Date.now()}` },
                ...s.publications,
              ],
            }
          : s,
      ),
    }));
    showToast('Luaran publikasi ilmiah S3 berhasil ditambahkan');
  };

  const advanceDoctoralStage = (studentId: string, nextStage: DoctoralStage, notes: string) => {
    setState((prev) => ({
      ...prev,
      doctoralStudents: prev.doctoralStudents.map((s) =>
        s.id === studentId
          ? {
              ...s,
              currentStage: nextStage,
              stageStatus: 'Diterima',
              updatedAt: new Date().toISOString(),
              logBooks: [
                {
                  id: `log-stage-${Date.now()}`,
                  date: new Date().toISOString().slice(0, 10),
                  topic: `Pengesahan Tahap Menuju ${nextStage}`,
                  progressSummary: notes,
                  status: 'Disetujui',
                  promoterNote: `Tahap diperbarui ke ${nextStage}.`,
                },
                ...s.logBooks,
              ],
            }
          : s,
      ),
    }));
    showToast(`Tahap sidang doktoral diperbarui ke ${nextStage}`);
  };

  const addLecturerScheduleBlock = (item: Omit<LecturerScheduleItem, 'id'>) => {
    const newItem: LecturerScheduleItem = {
      ...item,
      id: `sch-${Date.now()}`,
      lecturerId: state.accounts.dosen.id,
    };
    setState((prev) => ({
      ...prev,
      lecturerSchedules: [...prev.lecturerSchedules, newItem],
    }));
    showToast('Jadwal ketersediaan dosen berhasil diperbarui');
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const markAllNotificationsRead = () => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        roleNotifications.some(visible => visible.id === n.id) ? { ...n, read: true } : n,
      ),
    }));
  };

  const resetDemoData = () => {
    [
      'tuntas-proto-v2:persona',
      'tuntas-proto-v2:role',
      'tuntas-proto-v2:proposals',
      'tuntas-proto-v2:revisions',
      'tuntas-proto-v2:lecturers',
      'tuntas-proto-v2:quotas',
      'tuntas-proto-v2:andi:profile-name',
      'tuntas-proto-v2:andi:profile-email',
      'tuntas-proto-v2:budi:profile-name',
      'tuntas-proto-v2:budi:profile-email',
    ].forEach((key) => localStorage.removeItem(key));
    const fresh = buildInitialState();
    setState((prev) => ({ ...fresh, currentRole: prev.currentRole }));
    showToast('Data simulasi berhasil dikembalikan ke kondisi awal');
  };

  const value: PortalContextValue = {
    currentUser,
    activeTab: state.activeTab,
    activeSubTab: state.activeSubTab,
    focusedThesisId: state.focusedThesisId,
    setActiveTab,
    navigateWithContext,
    clearFocus,
    lecturers: state.lecturers,
    theses: currentUser?.role === 'mahasiswa' ? state.theses : state.theses.filter(item => !item.isArchived),
    studentThesis,
    hasRequestedProposalSignatures,
    requestProposalSignatures,
    topics: state.topics,
    archive: state.archive,
    templates: state.templates,
    notifications: roleNotifications,
    unreadCount,
    period: currentUser?.role === 'mahasiswa'
      ? { ...state.period, proposalDeadline: getProposalDeadline(currentUser, state.period) }
      : state.period,
    maxQuotas: state.maxQuotas,
    baaRoomSlots: state.baaRoomSlots,
    doctoralStudents: state.doctoralStudents,
    lecturerSchedules: state.lecturerSchedules,
    preselectedTopic,
    clearPreselectedTopic,
    previewFile,
    openFilePreview: (payload) => setPreviewFile(payload),
    closeFilePreview: () => setPreviewFile(null),
    toast,
    showToast,
    dismissToast,
    login,
    loginAsRole,
    switchRole,
    logout,
    updateProfile,
    toggleDosenStructuralRole,
    uploadProposal,
    uploadRevision,
    submitDosenEvaluation,
    approveRevision,
    approveRevisionByQr,
    submitDefenseScore,
    addManualExaminerEvaluation,
    updateManualExaminerEvaluation,
    saveProposalReviewers,
    saveTaExaminers,
    assignThesisAdvisors,
    kaprodiScheduleDefense,
    updateMaxQuotaSetting,
    addTopicRecommendation,
    setTopicStatus,
    deleteTopicRecommendation,
    claimTopicForProposal,
    reviewDoctoralLog,
    addDoctoralLogNote,
    addDoctoralPublication,
    advanceDoctoralStage,
    addLecturerScheduleBlock,
    markNotificationRead,
    markAllNotificationsRead,
    resetDemoData,
  };

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
};

export function usePortal(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    throw new Error('usePortal harus digunakan di dalam PortalProvider');
  }
  return ctx;
}
