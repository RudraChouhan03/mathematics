import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Lock,
  LogIn,
  LogOut,
  Plus,
  Printer,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import {
  COMPETITIONS,
  COURSE_GROUPS,
  DECLARATION_TEXT,
  EVENT_META,
  FIELD_LIMITS,
  SEMESTERS,
  VALIDATION_PATTERNS,
  normalizeEnrollment,
  toEnrollmentDocKey,
  type CompetitionName,
  type SemesterOption,
} from '../constants/eventData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  EventConfig,
  RegistrationFormDraft,
  RegistrationRecord,
  TeamMemberDraft,
  TeamMemberInfo,
  ValidationErrors,
} from '../types/registration';

interface RegistrationFormProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  eventConfig: EventConfig;
  draft: RegistrationFormDraft;
  onChangeDraft: React.Dispatch<React.SetStateAction<RegistrationFormDraft>>;
  existingRegistration: RegistrationRecord | null;
  justSubmitted: boolean;
  loadingRegistration: boolean;
  onRegistrationSaved: (record: RegistrationRecord, isNewSubmission: boolean) => void;
  onBackToOverview: () => void;
}

const EMPTY_MEMBER_DRAFT: TeamMemberDraft = {
  fullName: '',
  enrollmentNumber: '',
  course: '',
  semester: '',
  mobileNumber: '',
  email: '',
};

const MIN_TEAMMATES = EVENT_META.treasureHuntMinPlayers - 1; // 2 teammates + 1 leader = 3 players
const MAX_TEAMMATES = EVENT_META.treasureHuntMaxPlayers - 1; // 3 teammates + 1 leader = 4 players

type FormStep = 1 | 2 | 3;

function validateStep1(draft: RegistrationFormDraft): ValidationErrors {
  const errors: ValidationErrors = {};

  const fullName = draft.fullName.trim();
  if (fullName.length < FIELD_LIMITS.fullNameMin || fullName.length > FIELD_LIMITS.fullNameMax) {
    errors.fullName = 'Enter your full name as per college records (2 to 120 characters).';
  }

  const enrollment = draft.enrollmentNumber.trim();
  if (
    enrollment.length < FIELD_LIMITS.enrollmentMin ||
    enrollment.length > FIELD_LIMITS.enrollmentMax ||
    !VALIDATION_PATTERNS.enrollment.test(enrollment)
  ) {
    errors.enrollmentNumber = `Enter a valid UID in CAPITAL LETTERS (e.g. ${EVENT_META.uidPlaceholder}).`;
  }

  const email = draft.collegeEmail.trim();
  if (
    email.length < FIELD_LIMITS.emailMin ||
    email.length > FIELD_LIMITS.emailMax ||
    !VALIDATION_PATTERNS.email.test(email)
  ) {
    errors.collegeEmail = 'Enter a valid Email ID.';
  }

  const mobile = draft.mobileNumber.trim();
  if (!VALIDATION_PATTERNS.mobile.test(mobile)) {
    errors.mobileNumber = 'Mobile number must be exactly 10 digits.';
  }

  if (!draft.department.trim()) {
    errors.department = 'Select your Course / Programme.';
  }

  if (!draft.semester) {
    errors.semester = 'Select your current semester.';
  }

  return errors;
}

function normalizeName(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function findTeamMemberConflict(
  candidate: {
    fullName: string;
    enrollmentKey: string;
    enrollmentNumber: string;
    mobileNumber: string;
    email: string;
  },
  draft: RegistrationFormDraft,
  existingMembers: TeamMemberInfo[]
): string | null {
  const leaderKey = toEnrollmentDocKey(draft.enrollmentNumber);
  const leaderName = normalizeName(draft.fullName);
  const leaderMobile = draft.mobileNumber.trim();
  const leaderEmail = normalizeEmail(draft.collegeEmail);

  const candName = normalizeName(candidate.fullName);
  const candMobile = candidate.mobileNumber.trim();
  const candEmail = normalizeEmail(candidate.email);

  if (leaderKey && candidate.enrollmentKey === leaderKey) {
    return 'This UID matches Player 1 (you). Each team member must have a unique UID.';
  }
  if (leaderMobile && candMobile === leaderMobile) {
    return 'This mobile number matches Player 1 (you). Each player must enter their own unique mobile number.';
  }
  if (leaderEmail && candEmail === leaderEmail) {
    return 'This Email ID matches Player 1 (you). Each player must enter their own unique Email ID.';
  }
  if (leaderName && candName === leaderName) {
    return 'This full name matches Player 1 (you). Each player in the team must be a distinct student.';
  }

  for (let i = 0; i < existingMembers.length; i++) {
    const m = existingMembers[i];
    const playerLabel = `Player ${i + 2}`;
    if (m.enrollmentKey === candidate.enrollmentKey) {
      return `UID ${normalizeEnrollment(candidate.enrollmentNumber)} is already used by ${playerLabel}. Each player must have a unique UID.`;
    }
    if (m.mobileNumber.trim() === candMobile) {
      return `Mobile number ${candMobile} is already used by ${playerLabel}. Each player must have a unique mobile number.`;
    }
    if (normalizeEmail(m.email) === candEmail) {
      return `Email ID ${candidate.email.trim()} is already used by ${playerLabel}. Each player must have a unique Email ID.`;
    }
    if (normalizeName(m.fullName) === candName) {
      return `Full name "${candidate.fullName.trim()}" matches ${playerLabel}. Each player in the team must be a distinct student.`;
    }
  }

  return null;
}

function validateStep2(
  draft: RegistrationFormDraft,
  leaderAlreadyInTreasureHunt: string | null
): ValidationErrors {
  const errors: ValidationErrors = {};

  if (draft.competitions.length === 0) {
    errors.competitions = 'Select at least one competition to participate in.';
  }

  const hasTreasureHunt = draft.competitions.includes('Treasure Hunt 2.0');
  if (hasTreasureHunt) {
    if (leaderAlreadyInTreasureHunt) {
      errors.competitions = `Your UID is already registered in Treasure Hunt 2.0 (Team: ${leaderAlreadyInTreasureHunt}). Uncheck Treasure Hunt 2.0 to register for other competitions.`;
    }
    if (!draft.teamName.trim()) {
      errors.teamName = 'Enter your Team Name for Treasure Hunt 2.0.';
    }
    if (draft.teamMembers.length < MIN_TEAMMATES || draft.teamMembers.length > MAX_TEAMMATES) {
      errors.teamMembers = `Treasure Hunt 2.0 requires ${EVENT_META.treasureHuntMinPlayers} to ${EVENT_META.treasureHuntMaxPlayers} players total (you + ${MIN_TEAMMATES} to ${MAX_TEAMMATES} teammates).`;
    } else {
      for (let i = 0; i < draft.teamMembers.length; i++) {
        const current = draft.teamMembers[i];
        const priorMembers = draft.teamMembers.slice(0, i);
        const conflict = findTeamMemberConflict(current, draft, priorMembers);
        if (conflict) {
          errors.teamMembers = `Player ${i + 2} (${current.fullName}): ${conflict} Remove and re-add with distinct details.`;
          break;
        }
      }
    }
  }

  return errors;
}

function validateStep3(draft: RegistrationFormDraft): ValidationErrors {
  const errors: ValidationErrors = {};

  if (draft.additionalQueries.trim().length > FIELD_LIMITS.additionalQueriesMax) {
    errors.additionalQueries = `Queries must be under ${FIELD_LIMITS.additionalQueriesMax} characters.`;
  }

  if (!draft.declarationAccepted) {
    errors.declarationAccepted =
      'You must accept the declaration before submitting your registration.';
  }

  return errors;
}

export function RegistrationForm({
  user,
  authReady,
  onSignIn,
  onSignOut,
  eventConfig,
  draft,
  onChangeDraft,
  existingRegistration,
  justSubmitted,
  loadingRegistration,
  onRegistrationSaved,
  onBackToOverview,
}: RegistrationFormProps) {
  const [step, setStep] = useState<FormStep>(1);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const [leaderTreasureHuntConflict, setLeaderTreasureHuntConflict] = useState<string | null>(null);
  const [checkingLeaderUid, setCheckingLeaderUid] = useState(false);

  const [memberDraft, setMemberDraft] = useState<TeamMemberDraft>(EMPTY_MEMBER_DRAFT);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [addingMember, setAddingMember] = useState(false);

  const isDeadlinePassed = useMemo(() => {
    const t = new Date(eventConfig.deadlineIso).getTime();
    return !Number.isNaN(t) && Date.now() > t;
  }, [eventConfig.deadlineIso]);

  const isClosed = !eventConfig.isRegistrationOpen || isDeadlinePassed;

  useEffect(() => {
    if (user?.email && !draft.collegeEmail) {
      onChangeDraft((prev) => ({
        ...prev,
        collegeEmail: prev.collegeEmail || user.email || '',
        fullName: prev.fullName || user.displayName || '',
      }));
    }
  }, [user, draft.collegeEmail, onChangeDraft]);

  // Check if the registering student's own UID is already in a Treasure Hunt 2.0 team
  useEffect(() => {
    const trimmed = draft.enrollmentNumber.trim();
    if (!user || trimmed.length < 4 || !VALIDATION_PATTERNS.enrollment.test(trimmed)) {
      setLeaderTreasureHuntConflict(null);
      setCheckingLeaderUid(false);
      return;
    }

    const key = toEnrollmentDocKey(trimmed);
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setCheckingLeaderUid(true);
      try {
        const snap = await getDoc(doc(db, 'treasureHuntMembers', key));
        if (cancelled) return;
        if (snap.exists()) {
          const teamName = String(snap.data().teamName || 'another team');
          setLeaderTreasureHuntConflict(teamName);
          onChangeDraft((prev) =>
            prev.competitions.includes('Treasure Hunt 2.0')
              ? {
                  ...prev,
                  competitions: prev.competitions.filter((c) => c !== 'Treasure Hunt 2.0'),
                }
              : prev
          );
        } else {
          setLeaderTreasureHuntConflict(null);
        }
      } catch {
        if (!cancelled) {
          setLeaderTreasureHuntConflict(null);
        }
      } finally {
        if (!cancelled) {
          setCheckingLeaderUid(false);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [user, draft.enrollmentNumber, onChangeDraft]);

  const hasTreasureHunt = draft.competitions.includes('Treasure Hunt 2.0');
  const hasPoster = draft.competitions.includes('Poster Presentation');
  const totalPlayers = 1 + draft.teamMembers.length;

  const progressStats = useMemo(() => {
    const checks: boolean[] = [
      draft.fullName.trim().length >= 2,
      draft.enrollmentNumber.trim().length >= 2,
      VALIDATION_PATTERNS.email.test(draft.collegeEmail.trim()),
      VALIDATION_PATTERNS.mobile.test(draft.mobileNumber.trim()),
      draft.department.trim().length > 0,
      draft.semester !== '',
      draft.competitions.length > 0,
      draft.declarationAccepted,
    ];
    if (hasTreasureHunt) {
      checks.push(draft.teamName.trim().length > 0);
      checks.push(
        draft.teamMembers.length >= MIN_TEAMMATES && draft.teamMembers.length <= MAX_TEAMMATES
      );
    }
    const done = checks.filter(Boolean).length;
    const total = checks.length;
    return { done, total, percent: Math.round((done / total) * 100) };
  }, [draft, hasTreasureHunt]);

  const toggleCompetition = (name: CompetitionName) => {
    if (name === 'Treasure Hunt 2.0' && leaderTreasureHuntConflict) return;
    onChangeDraft((prev) => {
      const exists = prev.competitions.includes(name);
      const nextComps = exists
        ? prev.competitions.filter((c) => c !== name)
        : [...prev.competitions, name];
      return { ...prev, competitions: nextComps };
    });
    setErrors((prev) => ({ ...prev, competitions: undefined }));
  };

  const handleNextStep = () => {
    setSubmitError(null);
    if (step === 1) {
      const stepErrors = validateStep1(draft);
      setErrors(stepErrors);
      if (Object.keys(stepErrors).length === 0) {
        setStep(2);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else if (step === 2) {
      const stepErrors = validateStep2(draft, leaderTreasureHuntConflict);
      setErrors(stepErrors);
      if (Object.keys(stepErrors).length === 0) {
        setStep(3);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const handleJumpStep = (target: FormStep) => {
    setSubmitError(null);
    if (target < step) {
      setStep(target);
      return;
    }
    if (target === 2) {
      const e1 = validateStep1(draft);
      setErrors(e1);
      if (Object.keys(e1).length === 0) setStep(2);
    } else if (target === 3) {
      const e1 = validateStep1(draft);
      const e2 = validateStep2(draft, leaderTreasureHuntConflict);
      const combined = { ...e1, ...e2 };
      setErrors(combined);
      if (Object.keys(e1).length > 0) {
        setStep(1);
      } else if (Object.keys(e2).length > 0) {
        setStep(2);
      } else {
        setStep(3);
      }
    }
  };

  const handleAddTeamMember = async () => {
    setMemberError(null);

    if (draft.teamMembers.length >= MAX_TEAMMATES) {
      setMemberError(
        `Maximum ${EVENT_META.treasureHuntMaxPlayers} players allowed per team (including you).`
      );
      return;
    }

    const name = memberDraft.fullName.trim();
    const uidRaw = memberDraft.enrollmentNumber.trim().toUpperCase();
    const course = memberDraft.course.trim();
    const semester = memberDraft.semester;
    const mobile = memberDraft.mobileNumber.trim();
    const email = memberDraft.email.trim();

    if (name.length < 2 || name.length > FIELD_LIMITS.fullNameMax) {
      setMemberError("Enter the team member's full name.");
      return;
    }
    if (
      uidRaw.length < FIELD_LIMITS.enrollmentMin ||
      uidRaw.length > FIELD_LIMITS.enrollmentMax ||
      !VALIDATION_PATTERNS.enrollment.test(uidRaw)
    ) {
      setMemberError(`Enter a valid UID in CAPITAL LETTERS (e.g. ${EVENT_META.uidPlaceholder}).`);
      return;
    }
    if (!course) {
      setMemberError("Select the team member's course.");
      return;
    }
    if (!semester) {
      setMemberError("Select the team member's semester.");
      return;
    }
    if (!VALIDATION_PATTERNS.mobile.test(mobile)) {
      setMemberError("Team member's mobile number must be exactly 10 digits.");
      return;
    }
    if (!VALIDATION_PATTERNS.email.test(email)) {
      setMemberError("Enter a valid Email ID for this team member.");
      return;
    }

    const memberKey = toEnrollmentDocKey(uidRaw);

    const duplicateDetailError = findTeamMemberConflict(
      {
        fullName: name,
        enrollmentKey: memberKey,
        enrollmentNumber: uidRaw,
        mobileNumber: mobile,
        email,
      },
      draft,
      draft.teamMembers
    );
    if (duplicateDetailError) {
      setMemberError(duplicateDetailError);
      return;
    }

    if (user) {
      setAddingMember(true);
      try {
        const claimSnap = await getDoc(doc(db, 'treasureHuntMembers', memberKey));
        if (claimSnap.exists()) {
          const existingTeam = String(claimSnap.data().teamName || 'another team');
          setMemberError(
            `UID ${normalizeEnrollment(uidRaw)} is already registered in Treasure Hunt 2.0 (Team: ${existingTeam}). A student can only join one team.`
          );
          setAddingMember(false);
          return;
        }
      } catch {
        // Re-verified atomically by Firestore security rules upon submit
      } finally {
        setAddingMember(false);
      }
    }

    const newMember: TeamMemberInfo = {
      fullName: name.slice(0, FIELD_LIMITS.fullNameMax),
      enrollmentNumber: uidRaw.slice(0, FIELD_LIMITS.enrollmentMax),
      enrollmentKey: memberKey.slice(0, FIELD_LIMITS.enrollmentMax),
      course: course.slice(0, FIELD_LIMITS.departmentMax),
      semester,
      mobileNumber: mobile.slice(0, FIELD_LIMITS.mobileLength),
      email: email.slice(0, FIELD_LIMITS.emailMax),
    };

    onChangeDraft((prev) => ({
      ...prev,
      teamMembers: [...prev.teamMembers, newMember],
    }));
    setMemberDraft(EMPTY_MEMBER_DRAFT);
    setErrors((prev) => ({ ...prev, teamMembers: undefined }));
  };

  const handleRemoveTeamMember = (enrollmentKey: string) => {
    onChangeDraft((prev) => ({
      ...prev,
      teamMembers: prev.teamMembers.filter((m) => m.enrollmentKey !== enrollmentKey),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (isClosed) {
      setSubmitError('Registrations are closed. No late entries are accepted.');
      return;
    }

    if (!user) {
      setSubmitError('Please sign in with your Google account to submit your registration.');
      return;
    }

    const e1 = validateStep1(draft);
    const e2 = validateStep2(draft, leaderTreasureHuntConflict);
    const e3 = validateStep3(draft);
    const allErrors = { ...e1, ...e2, ...e3 };
    setErrors(allErrors);

    if (Object.keys(e1).length > 0) {
      setStep(1);
      setSubmitError('Please correct the highlighted details in Step 1.');
      return;
    }
    if (Object.keys(e2).length > 0) {
      setStep(2);
      setSubmitError('Please correct the highlighted competition/team details in Step 2.');
      return;
    }
    if (Object.keys(e3).length > 0) {
      setStep(3);
      setSubmitError('Please accept the declaration to complete your registration.');
      return;
    }

    setSubmitting(true);
    const registrationPath = `registrations/${user.uid}`;

    const isTH = draft.competitions.includes('Treasure Hunt 2.0');

    const cleanEnrollment = draft.enrollmentNumber
      .trim()
      .toUpperCase()
      .slice(0, FIELD_LIMITS.enrollmentMax);
    const normalized = normalizeEnrollment(cleanEnrollment);
    const leaderKey = toEnrollmentDocKey(cleanEnrollment);

    if (isTH) {
      try {
        const allKeys = [
          { label: `Your UID (${normalized})`, key: leaderKey, isLeader: true },
          ...draft.teamMembers.map((m) => ({
            label: `${m.fullName} (${m.enrollmentNumber})`,
            key: m.enrollmentKey,
            isLeader: false,
          })),
        ];

        for (const item of allKeys) {
          const snap = await getDoc(doc(db, 'treasureHuntMembers', item.key));
          if (snap.exists()) {
            const teamName = String(snap.data().teamName || 'another team');
            if (item.isLeader) {
              setLeaderTreasureHuntConflict(teamName);
              setStep(2);
              setSubmitError(
                `Your UID (${normalized}) is already registered for Treasure Hunt 2.0 (Team: ${teamName}). Uncheck Treasure Hunt 2.0 to register for other competitions.`
              );
            } else {
              setStep(2);
              setSubmitError(
                `${item.label} is already registered for Treasure Hunt 2.0 (Team: ${teamName}). Remove that teammate and add another student.`
              );
            }
            setSubmitting(false);
            return;
          }
        }
      } catch {
        // Atomic batch enforces uniqueness in rules
      }
    }

    const allTeamNames = isTH
      ? [draft.fullName.trim(), ...draft.teamMembers.map((m) => m.fullName)].join(', ')
      : '';
    const allTeamEnrollments = isTH
      ? [cleanEnrollment, ...draft.teamMembers.map((m) => m.enrollmentNumber)].join(', ')
      : '';
    const formattedTeamDetails = isTH
      ? [
          `Team: ${draft.teamName.trim()} (${1 + draft.teamMembers.length} players)`,
          `1. ${draft.fullName.trim()} (${cleanEnrollment}) — ${draft.department}, ${draft.semester} [Leader]`,
          ...draft.teamMembers.map(
            (m, i) =>
              `${i + 2}. ${m.fullName} (${m.enrollmentNumber}) — ${m.course}, ${m.semester} · ${m.mobileNumber} · ${m.email}`
          ),
        ]
          .join('\n')
          .slice(0, FIELD_LIMITS.treasureHuntDetailsMax)
      : '';

    const payload = {
      uid: user.uid,
      authEmail: (user.email || draft.collegeEmail.trim()).slice(0, FIELD_LIMITS.emailMax),
      fullName: draft.fullName.trim().slice(0, FIELD_LIMITS.fullNameMax),
      enrollmentNumber: cleanEnrollment,
      enrollmentNormalized: normalized.slice(0, FIELD_LIMITS.enrollmentMax),
      collegeEmail: draft.collegeEmail.trim().slice(0, FIELD_LIMITS.emailMax),
      mobileNumber: draft.mobileNumber.trim().slice(0, FIELD_LIMITS.mobileLength),
      department: draft.department.trim().slice(0, FIELD_LIMITS.departmentMax),
      semester: draft.semester as SemesterOption,
      competitions: draft.competitions,
      treasureHuntMode: isTH ? ('Team' as const) : ('' as const),
      teamName: isTH ? draft.teamName.trim().slice(0, FIELD_LIMITS.teamNameMax) : '',
      teamLeaderName: isTH ? draft.fullName.trim().slice(0, FIELD_LIMITS.teamLeaderNameMax) : '',
      teamMembers: isTH ? draft.teamMembers : [],
      teamMembersNames: allTeamNames.slice(0, FIELD_LIMITS.teamMembersNamesMax),
      teamMembersEnrollments: allTeamEnrollments.slice(0, FIELD_LIMITS.teamMembersEnrollmentsMax),
      posterTitle: '',
      treasureHuntDetails: formattedTeamDetails,
      additionalQueries: draft.additionalQueries
        .trim()
        .slice(0, FIELD_LIMITS.additionalQueriesMax),
      declarationAccepted: true,
      submittedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'registrations', user.uid), payload);

      if (isTH) {
        const cleanTeamName = draft.teamName.trim().slice(0, FIELD_LIMITS.teamNameMax);
        const claimKeys = [leaderKey, ...draft.teamMembers.map((m) => m.enrollmentKey)];
        for (const key of claimKeys) {
          batch.set(doc(db, 'treasureHuntMembers', key), {
            enrollmentKey: key,
            teamName: cleanTeamName,
            registrationUid: user.uid,
            registeredAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();

      onRegistrationSaved(
        {
          id: user.uid,
          ...payload,
          submittedAt: null,
        },
        true
      );
    } catch (err) {
      try {
        const existingSnap = await getDoc(doc(db, 'registrations', user.uid));
        if (existingSnap.exists()) {
          const data = existingSnap.data();
          onRegistrationSaved(
            {
              id: existingSnap.id,
              uid: String(data.uid || existingSnap.id),
              authEmail: String(data.authEmail || ''),
              fullName: String(data.fullName || ''),
              enrollmentNumber: String(data.enrollmentNumber || ''),
              enrollmentNormalized: String(data.enrollmentNormalized || ''),
              collegeEmail: String(data.collegeEmail || ''),
              mobileNumber: String(data.mobileNumber || ''),
              department: String(data.department || ''),
              semester: data.semester,
              competitions: Array.isArray(data.competitions) ? data.competitions : [],
              treasureHuntMode: data.treasureHuntMode === 'Team' ? 'Team' : '',
              teamName: String(data.teamName || ''),
              teamLeaderName: String(data.teamLeaderName || ''),
              teamMembers: Array.isArray(data.teamMembers)
                ? (data.teamMembers as TeamMemberInfo[])
                : [],
              teamMembersNames: String(data.teamMembersNames || ''),
              teamMembersEnrollments: String(data.teamMembersEnrollments || ''),
              posterTitle: String(data.posterTitle || ''),
              treasureHuntDetails: String(data.treasureHuntDetails || ''),
              additionalQueries: String(data.additionalQueries || ''),
              declarationAccepted: Boolean(data.declarationAccepted),
              submittedAt: data.submittedAt || null,
            },
            false
          );
          return;
        }
      } catch {
        // Fall through to structured error handler below
      }

      try {
        handleFirestoreError(err, OperationType.CREATE, registrationPath);
      } catch {
        setSubmitError(
          'Your registration could not be saved. This can happen if you already submitted a response with this account, or if one of your Treasure Hunt team UIDs was already registered by another team.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyReference = async (refId: string) => {
    try {
      await navigator.clipboard.writeText(refId);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  if (authReady && user && loadingRegistration) {
    return (
      <section className="bg-slate-50/60 py-10 min-h-[calc(100vh-8rem)]">
        <div className="max-w-3xl mx-auto px-6">
          <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
            <div className="h-6 w-56 bg-slate-200 rounded animate-pulse" />
            <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
            <div className="h-4 w-3/4 bg-slate-100 rounded animate-pulse" />
          </div>
        </div>
      </section>
    );
  }

  // Confirmed Submission Receipt
  if (existingRegistration) {
    const referenceCode = `NMD26-${existingRegistration.enrollmentNormalized.slice(0, 14)}-${existingRegistration.uid.slice(0, 6).toUpperCase()}`;
    const submittedDateStr = existingRegistration.submittedAt
      ? existingRegistration.submittedAt.toDate().toLocaleString('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
      : 'Recorded just now';

    return (
      <section className="bg-slate-50/60 py-10 min-h-[calc(100vh-8rem)]">
        <div className="max-w-3xl mx-auto px-6">
          <div className="bg-white border border-slate-200 rounded-xl p-7 sm:p-9 print-receipt">
            <div className="pb-5 border-b border-slate-200">
              {justSubmitted ? (
                <>
                  <div className="flex items-center gap-2 text-emerald-700 text-xs font-semibold mb-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Registration Confirmed</span>
                  </div>
                  <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-950">
                    Thank you for registering for National Mathematics Day 2026!
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-600">
                    Your registration response has been successfully submitted.
                  </p>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-[#B91C1C] text-xs font-semibold mb-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Already Registered</span>
                  </div>
                  <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#0B1F52]">
                    Already Registered — National Mathematics Day 2026
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-700">
                    Your registration details are already present. Below are the details.
                  </p>
                </>
              )}
            </div>

            <div className="py-5 border-b border-slate-200 space-y-4">
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Event Dates</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-950 tabular-nums">
                    {EVENT_META.eventDate}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Venue (22 Dec)</dt>
                  <dd className="mt-0.5 text-xs font-semibold text-slate-950">
                    {EVENT_META.venue}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Reference ID</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-blue-900 tabular-nums flex items-center gap-2">
                    <span>{referenceCode}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyReference(referenceCode)}
                      className="text-slate-400 hover:text-slate-700 no-print cursor-pointer"
                      aria-label="Copy reference ID"
                    >
                      {copiedRef ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </dd>
                </div>
              </dl>

              <div className="text-xs text-slate-700 space-y-1">
                <p className="font-semibold text-slate-900">Event Timings:</p>
                <p className="text-slate-600">
                  Mathematics Olympiad: 21 Dec (11:00 AM – 12:30 PM, 50 Questions) · Treasure Hunt
                  2.0: 22 Dec (11:30 AM onwards) · Poster Presentation: 22 Dec (2:30 PM – 4:00 PM) ·
                  Venue: Auditorium 1 (4:00 PM onwards).
                </p>
              </div>

              <div className="text-xs text-slate-700">
                <span className="font-semibold text-slate-950">{EVENT_META.department}</span> ·{' '}
                {EVENT_META.university}
              </div>
            </div>

            <div className="py-5 border-b border-slate-200">
              <h3 className="text-xs font-semibold text-slate-500 mb-3">
                {justSubmitted ? 'Submitted Registration Summary' : 'Your Existing Registration Details'}
              </h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Full Name</dt>
                  <dd className="text-slate-900 font-medium">{existingRegistration.fullName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">UID (Enrollment Number)</dt>
                  <dd className="font-mono text-slate-900 tabular-nums">
                    {existingRegistration.enrollmentNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Email ID</dt>
                  <dd className="text-slate-900">{existingRegistration.collegeEmail}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Mobile Number</dt>
                  <dd className="font-mono text-slate-900 tabular-nums">
                    {existingRegistration.mobileNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Course / Programme</dt>
                  <dd className="text-slate-900">{existingRegistration.department}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Current Semester</dt>
                  <dd className="text-slate-900">{existingRegistration.semester}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-500">Registered Competition(s)</dt>
                  <dd className="text-slate-950 font-medium mt-0.5">
                    {existingRegistration.competitions.join(' · ')}
                  </dd>
                </div>
                {existingRegistration.competitions.includes('Poster Presentation') && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500">Poster Presentation Note</dt>
                    <dd className="text-slate-700 text-xs mt-0.5">
                      Please make sure your poster is related to Mathematics.
                    </dd>
                  </div>
                )}
                {existingRegistration.competitions.includes('Treasure Hunt 2.0') && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500">Treasure Hunt 2.0 Team Roster</dt>
                    <dd className="text-slate-900 mt-1 space-y-1">
                      <p className="font-medium text-xs">
                        Team: {existingRegistration.teamName} (Leader:{' '}
                        {existingRegistration.teamLeaderName})
                      </p>
                      {existingRegistration.teamMembers.length > 0 && (
                        <ul className="text-xs text-slate-600 space-y-0.5">
                          {existingRegistration.teamMembers.map((m, idx) => (
                            <li key={m.enrollmentKey}>
                              {idx + 2}. {m.fullName} ({m.enrollmentNumber}) · {m.course} ·{' '}
                              {m.semester} · {m.mobileNumber}
                            </li>
                          ))}
                        </ul>
                      )}
                    </dd>
                  </div>
                )}
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-500">Submission Timestamp</dt>
                  <dd className="font-mono text-xs text-slate-600 tabular-nums">
                    {submittedDateStr} · Account: {existingRegistration.authEmail}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="pt-5 flex flex-wrap items-center justify-between gap-4 no-print">
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>1 response per account · Editing disabled.</span>
              </p>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onBackToOverview}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Back to Events
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-950 transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-[#FAF7F2] py-8 min-h-[calc(100vh-8rem)]">
      <div className="max-w-3xl mx-auto px-6">
        {/* Compact Header + Google Account Status Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-semibold text-[#B91C1C]">{EVENT_META.department}</p>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1F52] mt-0.5">
              Student Registration Form
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {user ? (
              <div className="flex items-center gap-2.5 text-xs">
                <span className="font-mono text-slate-600 truncate max-w-[180px]" title={user.email || ''}>
                  {user.email}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-[#0B1F52] bg-white border border-[#DCE2EE] rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Switch</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1F52] rounded-lg hover:bg-[#08173E] transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>

        {/* Highlighted One-Response-Only Notice */}
        <div
          role="note"
          className="mb-5 border-l-4 border-[#B91C1C] border border-[#B91C1C]/25 bg-[#B91C1C]/[0.06] rounded-r-xl rounded-l-sm p-3.5 sm:p-4 flex items-start gap-3"
        >
          <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-[#0B1F52] leading-relaxed">
            <strong className="font-bold text-[#B91C1C]">Important — Only One Submission Allowed:</strong>{' '}
            You can fill and submit this form <strong>only once</strong>. Please select{' '}
            <strong>all competitions</strong> you wish to participate in within this single response
            (editing or re-submitting is not permitted).
          </p>
        </div>

        {/* Closed Banner */}
        {isClosed && (
          <div className="mb-5 border border-red-200 bg-red-50/70 rounded-xl p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div className="text-sm text-red-800">
              <strong className="font-semibold text-red-900">Registrations are closed.</strong> The
              deadline ({eventConfig.deadlineLabel}) has passed or the form has been closed.
            </div>
          </div>
        )}

        {/* 3-Step Card Form Container */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-white border border-[#DCE2EE] rounded-xl overflow-hidden shadow-xs"
        >
          {/* Step Tabs + Progress Bar Header */}
          <div className="bg-[#0B1F52] text-white px-6 py-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto">
                {(
                  [
                    { num: 1 as const, label: '1. Student Info' },
                    { num: 2 as const, label: '2. Competitions' },
                    { num: 3 as const, label: '3. Review & Submit' },
                  ]
                ).map((s) => {
                  const active = step === s.num;
                  const done = step > s.num;
                  return (
                    <button
                      key={s.num}
                      type="button"
                      onClick={() => handleJumpStep(s.num)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#B91C1C] text-white font-semibold'
                          : done
                            ? 'bg-white/15 text-white hover:bg-white/25'
                            : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
              <span className="font-mono text-xs text-red-200 tabular-nums shrink-0">
                {progressStats.percent}%
              </span>
            </div>

            <div
              className="h-1 w-full bg-white/15 rounded-full overflow-hidden"
              role="progressbar"
              aria-valuenow={progressStats.percent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-[#DC2626] transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${progressStats.percent / 100})` }}
              />
            </div>
          </div>

          {/* STEP 1: STUDENT INFORMATION */}
          {step === 1 && (
            <div className="p-6 sm:p-7 space-y-5">
              <div>
                <h2 className="font-serif text-xl font-semibold text-slate-950">
                  Section A — Student Information
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  All fields are required. Enter your details accurately as per university records.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Q1: Full Name */}
                <div className="sm:col-span-2">
                  <label
                    htmlFor="fullName"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    1. Full Name (as per college records) <span className="text-red-700">*</span>
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    required
                    disabled={isClosed}
                    maxLength={FIELD_LIMITS.fullNameMax}
                    value={draft.fullName}
                    onChange={(e) => {
                      onChangeDraft((prev) => ({ ...prev, fullName: e.target.value }));
                      setErrors((prev) => ({ ...prev, fullName: undefined }));
                    }}
                    placeholder="Enter your full name"
                    className="w-full px-3.5 py-2 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 disabled:bg-slate-50"
                  />
                  {errors.fullName && (
                    <p className="mt-1 text-xs text-red-700">{errors.fullName}</p>
                  )}
                </div>

                {/* Q2: UID */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="enrollmentNumber"
                      className="block text-xs font-semibold text-slate-800"
                    >
                      2. UID (CAPITAL LETTERS) <span className="text-red-700">*</span>
                    </label>
                    {checkingLeaderUid && (
                      <span className="text-[11px] text-slate-400">Checking...</span>
                    )}
                  </div>
                  <input
                    id="enrollmentNumber"
                    type="text"
                    required
                    disabled={isClosed}
                    autoCapitalize="characters"
                    maxLength={FIELD_LIMITS.enrollmentMax}
                    value={draft.enrollmentNumber}
                    onChange={(e) => {
                      const upper = e.target.value.toUpperCase();
                      onChangeDraft((prev) => ({ ...prev, enrollmentNumber: upper }));
                      setErrors((prev) => ({ ...prev, enrollmentNumber: undefined }));
                    }}
                    placeholder={EVENT_META.uidPlaceholder}
                    className="w-full px-3.5 py-2 text-sm font-mono uppercase text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 disabled:bg-slate-50"
                  />
                  {errors.enrollmentNumber && (
                    <p className="mt-1 text-xs text-red-700">{errors.enrollmentNumber}</p>
                  )}
                </div>

                {/* Q3: Email ID */}
                <div>
                  <label
                    htmlFor="collegeEmail"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    3. Email ID <span className="text-red-700">*</span>
                  </label>
                  <input
                    id="collegeEmail"
                    type="email"
                    required
                    disabled={isClosed}
                    maxLength={FIELD_LIMITS.emailMax}
                    value={draft.collegeEmail}
                    onChange={(e) => {
                      onChangeDraft((prev) => ({ ...prev, collegeEmail: e.target.value }));
                      setErrors((prev) => ({ ...prev, collegeEmail: undefined }));
                    }}
                    placeholder="name@example.com"
                    className="w-full px-3.5 py-2 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 disabled:bg-slate-50"
                  />
                  {errors.collegeEmail && (
                    <p className="mt-1 text-xs text-red-700">{errors.collegeEmail}</p>
                  )}
                </div>

                {/* Q4: Mobile Number */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="mobileNumber"
                      className="block text-xs font-semibold text-slate-800"
                    >
                      4. Mobile Number (10 digits) <span className="text-red-700">*</span>
                    </label>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {draft.mobileNumber.length}/10
                    </span>
                  </div>
                  <input
                    id="mobileNumber"
                    type="tel"
                    inputMode="numeric"
                    required
                    disabled={isClosed}
                    maxLength={10}
                    value={draft.mobileNumber}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
                      onChangeDraft((prev) => ({ ...prev, mobileNumber: digitsOnly }));
                      setErrors((prev) => ({ ...prev, mobileNumber: undefined }));
                    }}
                    placeholder="10-digit mobile number"
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 disabled:bg-slate-50"
                  />
                  {errors.mobileNumber && (
                    <p className="mt-1 text-xs text-red-700">{errors.mobileNumber}</p>
                  )}
                </div>

                {/* Q6: Semester I–X */}
                <div>
                  <label
                    htmlFor="semester"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    6. Current Semester <span className="text-red-700">*</span>
                  </label>
                  <select
                    id="semester"
                    required
                    disabled={isClosed}
                    value={draft.semester}
                    onChange={(e) => {
                      onChangeDraft((prev) => ({
                        ...prev,
                        semester: e.target.value as SemesterOption | '',
                      }));
                      setErrors((prev) => ({ ...prev, semester: undefined }));
                    }}
                    className="w-full px-3.5 py-2 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 disabled:bg-slate-50"
                  >
                    <option value="">Select semester (I – X)</option>
                    {SEMESTERS.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                  {errors.semester && (
                    <p className="mt-1 text-xs text-red-700">{errors.semester}</p>
                  )}
                </div>

                {/* Q5: Course / Programme grouped by Tech, Management, Law */}
                <div className="sm:col-span-2">
                  <label
                    htmlFor="department"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    5. Course / Programme (Tech, Management, Law){' '}
                    <span className="text-red-700">*</span>
                  </label>
                  <select
                    id="department"
                    required
                    disabled={isClosed}
                    value={draft.department}
                    onChange={(e) => {
                      onChangeDraft((prev) => ({ ...prev, department: e.target.value }));
                      setErrors((prev) => ({ ...prev, department: undefined }));
                    }}
                    className="w-full px-3.5 py-2 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900 disabled:bg-slate-50"
                  >
                    <option value="">Select your course</option>
                    {COURSE_GROUPS.map((group) => (
                      <optgroup key={group.department} label={group.label}>
                        {group.courses.map((course) => (
                          <option key={course} value={course}>
                            {course}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {errors.department && (
                    <p className="mt-1 text-xs text-red-700">{errors.department}</p>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={onBackToOverview}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-950 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Events</span>
                </button>
                <button
                  type="button"
                  disabled={isClosed}
                  onClick={handleNextStep}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-950 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span>Next: Select Competitions</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: COMPETITION SELECTION & TREASURE HUNT TEAM BUILDER */}
          {step === 2 && (
            <div className="p-6 sm:p-7 space-y-5">
              <div>
                <h2 className="font-serif text-xl font-semibold text-slate-950">
                  Section B — Competition Registration
                </h2>
                <p className="text-xs font-semibold text-[#B91C1C] mt-1">
                  You can fill this form only once — select every competition you wish to participate
                  in within this single response.
                </p>
              </div>

              <fieldset disabled={isClosed} className="space-y-2.5">
                <legend className="sr-only">Select competitions</legend>
                {COMPETITIONS.map((comp) => {
                  const checked = draft.competitions.includes(comp.name);
                  const blockedByExistingTeam =
                    comp.name === 'Treasure Hunt 2.0' && Boolean(leaderTreasureHuntConflict);
                  return (
                    <label
                      key={comp.id}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-lg border transition-colors ${
                        blockedByExistingTeam
                          ? 'border-amber-200 bg-amber-50/60 cursor-not-allowed'
                          : checked
                            ? 'border-blue-900 bg-blue-900/[0.04] cursor-pointer'
                            : 'border-slate-200 hover:border-slate-300 bg-white cursor-pointer'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isClosed || blockedByExistingTeam}
                          onChange={() => toggleCompetition(comp.name)}
                          className="w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-900 disabled:opacity-50"
                        />
                        <span>
                          <span className="text-sm font-semibold text-slate-950 block">
                            {comp.name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {comp.scheduleShort}
                          </span>
                        </span>
                      </span>
                      <span className="text-xs text-slate-600 sm:text-right pl-7 sm:pl-0">
                        {blockedByExistingTeam ? 'Already registered in a team' : comp.formatNote}
                      </span>
                    </label>
                  );
                })}
              </fieldset>

              {leaderTreasureHuntConflict && (
                <div
                  role="status"
                  className="p-3.5 rounded-lg border border-amber-200 bg-amber-50/70 text-xs text-amber-900 flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    UID <strong className="font-mono">{normalizeEnrollment(draft.enrollmentNumber)}</strong>{' '}
                    is already registered for <strong>Treasure Hunt 2.0</strong> (Team:{' '}
                    <strong>{leaderTreasureHuntConflict}</strong>). You cannot enter Treasure Hunt
                    2.0 again, but you may still register for <strong>Mathematics Olympiad</strong>{' '}
                    and/or <strong>Poster Presentation</strong>.
                  </span>
                </div>
              )}

              {errors.competitions && (
                <p className="text-xs text-red-700 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.competitions}</span>
                </p>
              )}

              {/* Conditional Q8: Treasure Hunt 2.0 Team Builder (Min 3, Max 4 players) */}
              {hasTreasureHunt && (
                <div className="pt-5 border-t border-slate-200 space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-950 flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-blue-900" />
                        <span>
                          Treasure Hunt 2.0 Team (Min {EVENT_META.treasureHuntMinPlayers}, Max{' '}
                          {EVENT_META.treasureHuntMaxPlayers} Players){' '}
                          <span className="text-red-700">*</span>
                        </span>
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        You are Player 1 (Team Leader). Add {MIN_TEAMMATES} to {MAX_TEAMMATES}{' '}
                        teammates one at a time. Each player must have a unique Full Name, UID,
                        Mobile Number, and Email ID.
                      </p>
                    </div>
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        totalPlayers >= EVENT_META.treasureHuntMinPlayers
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {totalPlayers}/{EVENT_META.treasureHuntMaxPlayers} players
                    </span>
                  </div>

                  {/* Team Name */}
                  <div>
                    <label
                      htmlFor="teamName"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      Team Name <span className="text-red-700">*</span>
                    </label>
                    <input
                      id="teamName"
                      type="text"
                      disabled={isClosed}
                      maxLength={FIELD_LIMITS.teamNameMax}
                      value={draft.teamName}
                      onChange={(e) => {
                        onChangeDraft((prev) => ({ ...prev, teamName: e.target.value }));
                        setErrors((prev) => ({ ...prev, teamName: undefined }));
                      }}
                      placeholder="Enter your team name"
                      className="w-full px-3.5 py-2 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                    />
                    {errors.teamName && (
                      <p className="mt-1 text-xs text-red-700">{errors.teamName}</p>
                    )}
                  </div>

                  {/* Roster Strip */}
                  <div className="space-y-2">
                    <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-blue-900 mr-2">Player 1</span>
                        <span className="font-semibold text-slate-900">
                          {draft.fullName.trim() || 'You (Leader)'}
                        </span>
                        <span className="text-slate-500">
                          {' '}
                          · <span className="font-mono">{draft.enrollmentNumber.trim()}</span> ·{' '}
                          {draft.department} · {draft.semester}
                        </span>
                      </div>
                    </div>

                    {draft.teamMembers.map((member, index) => (
                      <div
                        key={member.enrollmentKey}
                        className="p-3 rounded-lg border border-slate-200 bg-white flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-semibold text-blue-900 mr-2">
                            Player {index + 2}
                          </span>
                          <span className="font-semibold text-slate-900">{member.fullName}</span>
                          <span className="text-slate-500">
                            {' '}
                            · <span className="font-mono">{member.enrollmentNumber}</span> ·{' '}
                            {member.course} · {member.semester} · {member.mobileNumber}
                          </span>
                        </div>
                        {!isClosed && (
                          <button
                            type="button"
                            onClick={() => handleRemoveTeamMember(member.enrollmentKey)}
                            aria-label={`Remove ${member.fullName}`}
                            className="p-1 text-slate-400 hover:text-red-700 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Compact One-at-a-Time Add Member Card */}
                  {!isClosed && draft.teamMembers.length < MAX_TEAMMATES && (
                    <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900">
                          Add Team Member (Player {totalPlayers + 1} of{' '}
                          {EVENT_META.treasureHuntMaxPlayers})
                        </p>
                        <span className="text-[11px] text-slate-500">
                          {draft.teamMembers.length < MIN_TEAMMATES
                            ? `${MIN_TEAMMATES - draft.teamMembers.length} more required`
                            : 'Optional 4th player'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          aria-label="Teammate full name"
                          maxLength={FIELD_LIMITS.fullNameMax}
                          value={memberDraft.fullName}
                          onChange={(e) => {
                            setMemberDraft((prev) => ({ ...prev, fullName: e.target.value }));
                            setMemberError(null);
                          }}
                          placeholder="Teammate Full Name *"
                          className="w-full px-3 py-1.5 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                        />
                        <input
                          type="text"
                          aria-label="Teammate UID"
                          autoCapitalize="characters"
                          maxLength={FIELD_LIMITS.enrollmentMax}
                          value={memberDraft.enrollmentNumber}
                          onChange={(e) => {
                            const upper = e.target.value.toUpperCase();
                            setMemberDraft((prev) => ({
                              ...prev,
                              enrollmentNumber: upper,
                            }));
                            setMemberError(null);
                          }}
                          placeholder={`UID in CAPITAL LETTERS (${EVENT_META.uidPlaceholder}) *`}
                          className="w-full px-3 py-1.5 text-sm font-mono uppercase text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                        />
                        <select
                          aria-label="Teammate course"
                          value={memberDraft.course}
                          onChange={(e) => {
                            setMemberDraft((prev) => ({ ...prev, course: e.target.value }));
                            setMemberError(null);
                          }}
                          className="w-full px-3 py-1.5 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                        >
                          <option value="">Select Course *</option>
                          {COURSE_GROUPS.map((group) => (
                            <optgroup key={group.department} label={group.label}>
                              {group.courses.map((course) => (
                                <option key={course} value={course}>
                                  {course}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                        <select
                          aria-label="Teammate semester"
                          value={memberDraft.semester}
                          onChange={(e) => {
                            setMemberDraft((prev) => ({
                              ...prev,
                              semester: e.target.value as SemesterOption | '',
                            }));
                            setMemberError(null);
                          }}
                          className="w-full px-3 py-1.5 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                        >
                          <option value="">Select Semester *</option>
                          {SEMESTERS.map((sem) => (
                            <option key={sem} value={sem}>
                              {sem}
                            </option>
                          ))}
                        </select>
                        <input
                          type="tel"
                          inputMode="numeric"
                          aria-label="Teammate mobile number"
                          maxLength={10}
                          value={memberDraft.mobileNumber}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                            setMemberDraft((prev) => ({ ...prev, mobileNumber: digits }));
                            setMemberError(null);
                          }}
                          placeholder="10-Digit Mobile Number *"
                          className="w-full px-3 py-1.5 text-sm font-mono tabular-nums text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                        />
                        <input
                          type="email"
                          aria-label="Teammate Email ID"
                          maxLength={FIELD_LIMITS.emailMax}
                          value={memberDraft.email}
                          onChange={(e) => {
                            setMemberDraft((prev) => ({ ...prev, email: e.target.value }));
                            setMemberError(null);
                          }}
                          placeholder="Teammate Email ID *"
                          className="w-full px-3 py-1.5 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                        />
                      </div>

                      {memberError && (
                        <p className="text-xs text-red-700 flex items-start gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{memberError}</span>
                        </p>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={addingMember}
                          onClick={handleAddTeamMember}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-950 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>
                            {addingMember
                              ? 'Verifying UID...'
                              : draft.teamMembers.length === 0
                                ? 'Add Team Member'
                                : 'Add Another Member'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {errors.teamMembers && (
                    <p className="text-xs text-red-700 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errors.teamMembers}</span>
                    </p>
                  )}
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  disabled={isClosed}
                  onClick={handleNextStep}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-950 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span>Next: Review &amp; Submit</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: OPTIONAL DETAILS, REVIEW & DECLARATION */}
          {step === 3 && (
            <div className="p-6 sm:p-7 space-y-5">
              <div>
                <h2 className="font-serif text-xl font-semibold text-slate-950">
                  Section C — Final Details &amp; Declaration
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Double-check all selected competitions below —{' '}
                  <strong className="text-[#B91C1C]">you can submit this form only once</strong>.
                </p>
              </div>

              {/* Compact Review Summary */}
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-semibold text-slate-950">{draft.fullName}</span>
                  <span className="font-mono text-slate-700">{draft.enrollmentNumber}</span>
                </div>
                <p className="text-slate-600">
                  {draft.department} · {draft.semester} · {draft.mobileNumber} ·{' '}
                  {draft.collegeEmail}
                </p>
                <p className="text-blue-900 font-semibold pt-1">
                  Competitions: {draft.competitions.join(' · ')}
                  {hasTreasureHunt && draft.teamName
                    ? ` (Team: ${draft.teamName}, ${totalPlayers} players)`
                    : ''}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {hasPoster && (
                  <div className="p-3.5 rounded-lg border border-blue-900/15 bg-blue-900/[0.03] text-xs text-slate-800 leading-relaxed">
                    <strong className="font-semibold text-blue-950">
                      Poster Presentation Instruction:
                    </strong>{' '}
                    Please make your poster related to Mathematics (22 December 2026, 2:30 PM –
                    4:00 PM).
                  </div>
                )}

                <div>
                  <label
                    htmlFor="additionalQueries"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    Any additional information or queries?{' '}
                    <span className="font-normal text-slate-500">(Optional)</span>
                  </label>
                  <textarea
                    id="additionalQueries"
                    rows={2}
                    disabled={isClosed}
                    maxLength={FIELD_LIMITS.additionalQueriesMax}
                    value={draft.additionalQueries}
                    onChange={(e) =>
                      onChangeDraft((prev) => ({ ...prev, additionalQueries: e.target.value }))
                    }
                    placeholder="Write any question for the organising committee"
                    className="w-full px-3.5 py-2 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>
              </div>

              {/* Declaration */}
              <label className="flex items-start gap-3 p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  disabled={isClosed}
                  checked={draft.declarationAccepted}
                  onChange={(e) => {
                    onChangeDraft((prev) => ({ ...prev, declarationAccepted: e.target.checked }));
                    setErrors((prev) => ({ ...prev, declarationAccepted: undefined }));
                  }}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-900 shrink-0"
                />
                <span className="text-xs text-slate-800 leading-relaxed">{DECLARATION_TEXT}</span>
              </label>

              {errors.declarationAccepted && (
                <p className="text-xs text-red-700 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.declarationAccepted}</span>
                </p>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg border border-red-200 bg-red-50/70 text-xs text-red-800 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>

                {!user ? (
                  <button
                    type="button"
                    disabled={isClosed}
                    onClick={onSignIn}
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#B91C1C] rounded-lg hover:bg-[#991B1B] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Sign in with Google to Submit</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={isClosed || submitting}
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#B91C1C] rounded-lg hover:bg-[#991B1B] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{submitting ? 'Submitting...' : 'Submit Registration'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </form>
      </div>
    </section>
  );
}
