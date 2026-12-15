import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Copy,
  Download,
  Lock,
  LogIn,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  COMPETITION_NAMES,
  EVENT_META,
  PUBLISHING_CHECKLIST_ITEMS,
  toEnrollmentDocKey,
  type CompetitionName,
} from '../constants/eventData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { EventConfig, RegistrationRecord, TeamMemberInfo } from '../types/registration';
import { ShareKitPanel } from './ShareKitPanel';

interface OrganiserDashboardProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  checkingAdmin: boolean;
  onSignIn: () => Promise<void>;
  eventConfig: EventConfig;
  onBackToForm: () => void;
}

type DashboardTab = 'responses' | 'checklist' | 'share';
type FilterMode = 'All' | CompetitionName | 'Duplicates';

function csvCell(val: string): string {
  const escaped = val.replace(/"/g, '""');
  return `"${escaped}"`;
}

function formatIsoForDatetimeLocal(iso: string): string {
  const match = iso.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);
  return match ? match[1] : '2026-12-19T23:59';
}

function formatReadableDeadline(localDt: string): string {
  const [datePart, timePart] = localDt.split('T');
  if (!datePart || !timePart) return EVENT_META.defaultDeadlineLabel;
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute] = timePart.split(':').map(Number);
  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  const monthName = months[(month || 12) - 1] || 'December';
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${day} ${monthName} ${year}, ${h12}:${String(minute).padStart(2, '0')} ${ampm} IST`;
}

export function OrganiserDashboard({
  user,
  authReady,
  isAdmin,
  checkingAdmin,
  onSignIn,
  eventConfig,
  onBackToForm,
}: OrganiserDashboardProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('responses');
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>([]);
  const [loadingRows, setLoadingRows] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('All');
  const [selectedRecord, setSelectedRecord] = useState<RegistrationRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedTsv, setCopiedTsv] = useState(false);

  const [completedChecklistIds, setCompletedChecklistIds] = useState<string[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<string | null>(null);
  const [deadlineLocalInput, setDeadlineLocalInput] = useState(() =>
    formatIsoForDatetimeLocal(eventConfig.deadlineIso)
  );

  useEffect(() => {
    setDeadlineLocalInput(formatIsoForDatetimeLocal(eventConfig.deadlineIso));
  }, [eventConfig.deadlineIso]);

  // Live listener for Registrations — strictly gated on verified admin auth
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setRegistrations([]);
      setLoadingRows(false);
      return;
    }

    setLoadingRows(true);
    const q = query(
      collection(db, 'registrations'),
      orderBy('submittedAt', 'desc'),
      limit(500)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: RegistrationRecord[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            uid: String(data.uid || docSnap.id),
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
          };
        });
        setRegistrations(list);
        setLoadingRows(false);
      },
      (err) => {
        setLoadingRows(false);
        handleFirestoreError(err, OperationType.LIST, 'registrations');
      }
    );

    return unsubscribe;
  }, [authReady, user, isAdmin]);

  // Live listener for Publishing Checklist (admin-only)
  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;

    const checklistRef = doc(db, 'settings', 'checklist');
    const unsubscribe = onSnapshot(
      checklistRef,
      (snap) => {
        if (snap.exists()) {
          const ids = snap.data().completedIds;
          if (Array.isArray(ids)) {
            setCompletedChecklistIds(ids);
          }
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'settings/checklist');
      }
    );

    return unsubscribe;
  }, [authReady, user, isAdmin]);

  // Detect duplicate enrollment numbers across accounts
  const duplicateEnrollments = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of registrations) {
      const key = r.enrollmentNormalized || r.enrollmentNumber.trim().toUpperCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const dups = new Set<string>();
    counts.forEach((count, key) => {
      if (count > 1) dups.add(key);
    });
    return dups;
  }, [registrations]);

  const metrics = useMemo(() => {
    let olympiad = 0;
    let poster = 0;
    let treasure = 0;
    let duplicateCount = 0;

    for (const r of registrations) {
      if (r.competitions.includes('Mathematics Olympiad')) olympiad++;
      if (r.competitions.includes('Poster Presentation')) poster++;
      if (r.competitions.includes('Treasure Hunt 2.0')) treasure++;
      if (duplicateEnrollments.has(r.enrollmentNormalized)) duplicateCount++;
    }

    return {
      total: registrations.length,
      olympiad,
      poster,
      treasure,
      duplicateCount,
    };
  }, [registrations, duplicateEnrollments]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return registrations.filter((r) => {
      if (filterMode === 'Duplicates') {
        if (!duplicateEnrollments.has(r.enrollmentNormalized)) return false;
      } else if (filterMode !== 'All') {
        if (!r.competitions.includes(filterMode)) return false;
      }

      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.enrollmentNumber.toLowerCase().includes(q) ||
        r.collegeEmail.toLowerCase().includes(q) ||
        r.mobileNumber.includes(q) ||
        r.department.toLowerCase().includes(q) ||
        r.teamName.toLowerCase().includes(q) ||
        r.teamMembersNames.toLowerCase().includes(q) ||
        r.teamMembersEnrollments.toLowerCase().includes(q) ||
        r.posterTitle.toLowerCase().includes(q)
      );
    });
  }, [registrations, filterMode, searchText, duplicateEnrollments]);

  const handleToggleChecklist = async (itemId: string) => {
    if (!user || !isAdmin) return;
    const exists = completedChecklistIds.includes(itemId);
    const nextIds = exists
      ? completedChecklistIds.filter((id) => id !== itemId)
      : [...completedChecklistIds, itemId];
    setCompletedChecklistIds(nextIds);

    try {
      await setDoc(doc(db, 'settings', 'checklist'), {
        completedIds: nextIds,
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/checklist');
    }
  };

  const handleSaveEventConfig = async (nextOpen: boolean, nextLocalDt: string) => {
    if (!user || !isAdmin) return;
    setSavingSettings(true);
    setSettingsFeedback(null);

    const deadlineIso = `${nextLocalDt}:00+05:30`;
    const deadlineLabel = formatReadableDeadline(nextLocalDt);

    try {
      await setDoc(doc(db, 'settings', 'eventConfig'), {
        isRegistrationOpen: nextOpen,
        deadlineIso,
        deadlineLabel,
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });
      setSettingsFeedback('Registration schedule updated.');
      window.setTimeout(() => setSettingsFeedback(null), 3000);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/eventConfig');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeleteRecord = async (record: RegistrationRecord) => {
    if (!user || !isAdmin) return;
    setDeletingId(record.id);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'registrations', record.id));

      // Release Treasure Hunt member locks if this registration included Treasure Hunt 2.0
      if (record.competitions.includes('Treasure Hunt 2.0')) {
        const leaderKey = toEnrollmentDocKey(record.enrollmentNumber);
        if (leaderKey) {
          batch.delete(doc(db, 'treasureHuntMembers', leaderKey));
        }
        for (const m of record.teamMembers) {
          if (m.enrollmentKey) {
            batch.delete(doc(db, 'treasureHuntMembers', m.enrollmentKey));
          }
        }
      }

      await batch.commit();
      setConfirmDeleteId(null);
      if (selectedRecord?.id === record.id) {
        setSelectedRecord(null);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `registrations/${record.id}`);
    } finally {
      setDeletingId(null);
    }
  };

  const buildExportRows = () => {
    const headers = [
      'Submitted At',
      'Full Name',
      'UID (Enrollment Number)',
      'Duplicate Flag',
      'Email ID',
      'Verified Account Email',
      'Mobile Number',
      'Course / Programme',
      'Semester',
      'Competitions',
      'Team Name',
      'Team Leader',
      'Team Size',
      'Team Members (Full Details)',
      'Additional Queries',
    ];

    const rows = filteredRows.map((r) => [
      r.submittedAt ? r.submittedAt.toDate().toISOString() : '',
      r.fullName,
      r.enrollmentNumber,
      duplicateEnrollments.has(r.enrollmentNormalized) ? 'DUPLICATE_UID' : 'OK',
      r.collegeEmail,
      r.authEmail,
      r.mobileNumber,
      r.department,
      r.semester,
      r.competitions.join('; '),
      r.teamName,
      r.teamLeaderName,
      r.competitions.includes('Treasure Hunt 2.0') ? String(1 + r.teamMembers.length) : '',
      r.treasureHuntDetails.replace(/\n/g, ' | '),
      r.additionalQueries.replace(/\n/g, ' | '),
    ]);

    return { headers, rows };
  };

  const handleDownloadCsv = () => {
    const { headers, rows } = buildExportRows();
    const csvLines = [
      headers.map(csvCell).join(','),
      ...rows.map((r) => r.map(csvCell).join(',')),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nmd-2026-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyForSheets = async () => {
    const { headers, rows } = buildExportRows();
    const tsv = [
      headers.join('\t'),
      ...rows.map((r) => r.map((cell) => cell.replace(/\t|\r|\n/g, ' ')).join('\t')),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedTsv(true);
      window.setTimeout(() => setCopiedTsv(false), 2500);
    } catch {
      // Clipboard blocked
    }
  };

  if (!authReady || checkingAdmin) {
    return (
      <section className="max-w-6xl mx-auto px-6 py-16">
        <div className="border border-slate-200 rounded-xl p-8 bg-white space-y-4">
          <div className="h-6 w-48 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 w-72 bg-slate-100 rounded animate-pulse" />
        </div>
      </section>
    );
  }

  if (!user || !isAdmin) {
    return (
      <section className="max-w-6xl mx-auto px-6 py-16 space-y-12">
        <div className="max-w-2xl border border-slate-200 rounded-xl p-8 bg-white">
          <div className="flex items-center gap-2 text-blue-900 text-xs font-medium mb-2">
            <Lock className="w-4 h-4" />
            <span>Department Committee Access</span>
          </div>
          <h1 className="font-serif text-3xl font-semibold text-slate-950">
            Organiser Registration Database
          </h1>
          <p className="mt-3 text-sm text-slate-600 leading-relaxed">
            Student registrations contain personal contact details (mobile numbers and email IDs)
            and are restricted to authorised organisers of the {EVENT_META.department}.
          </p>

          {user ? (
            <div className="mt-6 p-4 rounded-lg border border-amber-200 bg-amber-50/70 text-sm text-amber-900">
              Signed in as <span className="font-mono font-medium">{user.email}</span>, which is
              not listed as a committee organiser. Switch to an authorised organiser Google account
              or return to the student registration portal.
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-950 transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{user ? 'Switch to Organiser Account' : 'Sign in as Organiser'}</span>
            </button>
            <button
              type="button"
              onClick={onBackToForm}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Back to Student Registration
            </button>
          </div>
        </div>

        <div>
          <h2 className="font-serif text-2xl font-semibold text-slate-950 mb-6">
            Share Registration Link &amp; QR Code
          </h2>
          <ShareKitPanel eventConfig={eventConfig} />
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-6xl mx-auto px-6 py-12 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {EVENT_META.department} · Single Registration Database
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-slate-950 mt-1">
            Organiser Portal
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start md:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('responses')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'responses'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Responses ({metrics.total})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('checklist')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'checklist'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Settings &amp; Checklist ({completedChecklistIds.length}/12)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('share')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'share'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            QR Code &amp; Share
          </button>
        </div>
      </div>

      {/* TAB 1: RESPONSES DATABASE */}
      {activeTab === 'responses' && (
        <div className="space-y-6">
          <dl className="grid grid-cols-2 sm:grid-cols-5 border border-slate-200 rounded-xl bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="p-4">
              <dt className="text-xs text-slate-500">Total Submissions</dt>
              <dd className="mt-1 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                {metrics.total}
              </dd>
            </div>
            <div className="p-4">
              <dt className="text-xs text-slate-500">Mathematics Olympiad</dt>
              <dd className="mt-1 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                {metrics.olympiad}
              </dd>
            </div>
            <div className="p-4">
              <dt className="text-xs text-slate-500">Poster Presentation</dt>
              <dd className="mt-1 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                {metrics.poster}
              </dd>
            </div>
            <div className="p-4">
              <dt className="text-xs text-slate-500">Treasure Hunt Teams</dt>
              <dd className="mt-1 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                {metrics.treasure}
              </dd>
            </div>
            <div className="p-4 col-span-2 sm:col-span-1">
              <dt className="text-xs text-slate-500">Duplicate UIDs</dt>
              <dd
                className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                  metrics.duplicateCount > 0 ? 'text-amber-700' : 'text-slate-950'
                }`}
              >
                {metrics.duplicateCount}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search name, UID, course, team..."
                  className="w-full pl-9 pr-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['All', ...COMPETITION_NAMES, 'Duplicates'] as FilterMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFilterMode(mode)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      filterMode === mode
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyForSheets}
                disabled={filteredRows.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                {copiedTsv ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Copied for Sheets</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy for Google Sheets</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={filteredRows.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-950 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download CSV</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loadingRows ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3, 4].map((row) => (
                  <div key={row} className="h-10 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="p-12 text-center">
                <h3 className="font-serif text-lg font-semibold text-slate-900">
                  {registrations.length === 0
                    ? 'No student registrations yet'
                    : 'No matching registrations'}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
                  {registrations.length === 0
                    ? 'Submit a test registration from the student form to verify the single registration database and CSV export.'
                    : 'Try clearing your search query or switching back to All competitions.'}
                </p>
                {registrations.length === 0 && (
                  <button
                    type="button"
                    onClick={onBackToForm}
                    className="mt-5 px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-950 transition-colors cursor-pointer"
                  >
                    Open Registration Form
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Student &amp; UID</th>
                      <th className="py-3 px-4">Course &amp; Sem</th>
                      <th className="py-3 px-4">Contact</th>
                      <th className="py-3 px-4">Competitions</th>
                      <th className="py-3 px-4 text-right">Submitted</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filteredRows.map((row) => {
                      const isDup = duplicateEnrollments.has(row.enrollmentNormalized);
                      return (
                        <tr
                          key={row.id}
                          className="hover:bg-slate-50/70 transition-colors align-top"
                        >
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => setSelectedRecord(row)}
                              className="text-left group cursor-pointer"
                            >
                              <div className="font-medium text-slate-950 group-hover:text-blue-900">
                                {row.fullName}
                              </div>
                              <div className="font-mono text-xs text-slate-600 tabular-nums mt-0.5 flex items-center gap-1.5">
                                <span>{row.enrollmentNumber}</span>
                                {isDup && (
                                  <span className="inline-flex items-center gap-1 text-amber-700 font-sans font-medium">
                                    <AlertTriangle className="w-3 h-3" />
                                    Duplicate
                                  </span>
                                )}
                              </div>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700 max-w-[220px]">
                            <div className="truncate" title={row.department}>
                              {row.department}
                            </div>
                            <div className="text-slate-500 mt-0.5">{row.semester}</div>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="font-mono text-slate-900 tabular-nums">
                              {row.mobileNumber}
                            </div>
                            <div
                              className="text-slate-500 mt-0.5 truncate max-w-[180px]"
                              title={row.collegeEmail}
                            >
                              {row.collegeEmail}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-800 max-w-[240px]">
                            <div className="leading-relaxed">{row.competitions.join(' · ')}</div>
                            {row.competitions.includes('Treasure Hunt 2.0') && row.teamName && (
                              <div className="text-slate-500 mt-0.5">
                                Team: {row.teamName} ({1 + row.teamMembers.length} players)
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            {row.submittedAt
                              ? row.submittedAt.toDate().toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : 'Just now'}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedRecord(row)}
                                className="text-xs font-medium text-blue-900 hover:underline cursor-pointer"
                              >
                                Details
                              </button>
                              {confirmDeleteId === row.id ? (
                                <button
                                  type="button"
                                  disabled={deletingId === row.id}
                                  onClick={() => handleDeleteRecord(row)}
                                  className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                                >
                                  {deletingId === row.id ? 'Removing...' : 'Confirm'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(row.id)}
                                  aria-label={`Delete registration for ${row.fullName}`}
                                  className="text-slate-400 hover:text-red-700 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FORM SETTINGS & 12-ITEM PUBLISHING CHECKLIST */}
      {activeTab === 'checklist' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div>
                <h2 className="font-serif text-xl font-semibold text-slate-950">
                  Registration Schedule &amp; Closing Control
                </h2>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Automatically locks submissions after the deadline timestamp, or toggle manually
                  to close or reopen registration immediately.
                </p>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900">Accepting Responses</p>
                  <p className="text-xs text-slate-500">
                    {eventConfig.isRegistrationOpen
                      ? 'Open until deadline'
                      : 'Manually closed by organiser'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() =>
                    handleSaveEventConfig(!eventConfig.isRegistrationOpen, deadlineLocalInput)
                  }
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    eventConfig.isRegistrationOpen
                      ? 'bg-red-50 text-red-800 border border-red-200 hover:bg-red-100'
                      : 'bg-blue-900 text-white hover:bg-blue-950'
                  }`}
                >
                  {eventConfig.isRegistrationOpen ? 'Close Form Now' : 'Reopen Form'}
                </button>
              </div>

              <div className="pt-4 border-t border-slate-200 space-y-3">
                <label
                  htmlFor="deadlineInput"
                  className="block text-sm font-medium text-slate-900"
                >
                  Closing Date &amp; Time (IST)
                </label>
                <input
                  id="deadlineInput"
                  type="datetime-local"
                  value={deadlineLocalInput}
                  onChange={(e) => setDeadlineLocalInput(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
                <p className="text-xs text-slate-500">
                  Recommended final deadline:{' '}
                  <span className="font-mono">19 December 2026, 11:59 PM IST</span>
                </p>

                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() =>
                    handleSaveEventConfig(eventConfig.isRegistrationOpen, deadlineLocalInput)
                  }
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-950 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingSettings ? 'Saving...' : 'Save Deadline'}
                </button>

                {settingsFeedback && (
                  <p className="text-xs text-emerald-700 font-medium">{settingsFeedback}</p>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-serif text-lg font-semibold text-slate-950">
                Active Form Configuration
              </h3>
              <dl className="mt-4 divide-y divide-slate-100 text-xs">
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500">Collect email IDs</dt>
                  <dd className="font-mono font-medium text-slate-900">ON</dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500">Limit to 1 response per account</dt>
                  <dd className="font-mono font-medium text-slate-900">ON</dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500">Allow response editing</dt>
                  <dd className="font-mono font-medium text-slate-900">OFF</dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500">Treasure Hunt 2.0 team size</dt>
                  <dd className="font-mono font-medium text-slate-900">MIN 3 / MAX 4</dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500">Treasure Hunt member lock</dt>
                  <dd className="font-mono font-medium text-slate-900">ENFORCED</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <h2 className="font-serif text-xl font-semibold text-slate-950">
                  Form Publishing Checklist
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Verify all 12 items before distributing the registration QR code and link.
                </p>
              </div>
              <span className="font-mono text-sm font-semibold text-blue-900 tabular-nums shrink-0">
                {completedChecklistIds.length}/12 completed
              </span>
            </div>

            <div className="mt-4 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-900 transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${completedChecklistIds.length / 12})` }}
              />
            </div>

            <ul className="mt-4 divide-y divide-slate-100">
              {PUBLISHING_CHECKLIST_ITEMS.map((item) => {
                const checked = completedChecklistIds.includes(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleToggleChecklist(item.id)}
                      className="w-full py-3 flex items-center gap-3 text-left hover:bg-slate-50/70 rounded-md px-2 -mx-2 transition-colors cursor-pointer"
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-blue-900 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span
                        className={`text-sm ${
                          checked ? 'text-slate-400 line-through' : 'text-slate-800'
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* TAB 3: QR CODE & SHARE KIT */}
      {activeTab === 'share' && <ShareKitPanel eventConfig={eventConfig} />}

      {/* Detail Inspection Modal */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-modal-title"
          onClick={() => setSelectedRecord(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <p className="font-mono text-xs text-slate-500 tabular-nums">
                  {selectedRecord.enrollmentNumber}
                </p>
                <h3
                  id="detail-modal-title"
                  className="font-serif text-2xl font-semibold text-slate-950 mt-0.5"
                >
                  {selectedRecord.fullName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                aria-label="Close registration details"
                className="p-1.5 text-slate-500 hover:text-slate-950 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <dl className="py-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Email ID</dt>
                <dd className="text-slate-900 mt-0.5 break-all">{selectedRecord.collegeEmail}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Verified Google Account</dt>
                <dd className="text-slate-900 mt-0.5 break-all">{selectedRecord.authEmail}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Mobile Number</dt>
                <dd className="font-mono text-slate-900 tabular-nums mt-0.5">
                  {selectedRecord.mobileNumber}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Semester</dt>
                <dd className="text-slate-900 mt-0.5">{selectedRecord.semester}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Course / Programme</dt>
                <dd className="text-slate-900 mt-0.5">{selectedRecord.department}</dd>
              </div>
              <div className="sm:col-span-2 pt-3 border-t border-slate-100">
                <dt className="text-xs text-slate-500">Selected Competition(s)</dt>
                <dd className="text-slate-950 font-medium mt-0.5">
                  {selectedRecord.competitions.join(' · ')}
                </dd>
              </div>
              {selectedRecord.posterTitle && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-500">Proposed Poster Title / Topic</dt>
                  <dd className="text-slate-900 mt-0.5">{selectedRecord.posterTitle}</dd>
                </div>
              )}
              {selectedRecord.competitions.includes('Treasure Hunt 2.0') && (
                <div className="sm:col-span-2 pt-3 border-t border-slate-100 space-y-2.5">
                  <dt className="text-xs text-slate-500">
                    Treasure Hunt 2.0 Team ({1 + selectedRecord.teamMembers.length} players)
                  </dt>
                  <dd className="text-slate-900 text-sm font-medium">
                    Team: {selectedRecord.teamName} · Leader: {selectedRecord.teamLeaderName}
                  </dd>
                  {selectedRecord.teamMembers.length > 0 ? (
                    <dd className="space-y-2">
                      {selectedRecord.teamMembers.map((m, idx) => (
                        <div
                          key={m.enrollmentKey}
                          className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                        >
                          <div className="font-medium text-slate-900">
                            Player {idx + 2}: {m.fullName}{' '}
                            <span className="font-mono text-slate-600">({m.enrollmentNumber})</span>
                          </div>
                          <div className="text-slate-600 mt-0.5">
                            {m.course} · {m.semester} ·{' '}
                            <span className="font-mono">{m.mobileNumber}</span> · {m.email}
                          </div>
                        </div>
                      ))}
                    </dd>
                  ) : (
                    selectedRecord.treasureHuntDetails && (
                      <dd className="text-slate-700 text-xs whitespace-pre-wrap">
                        {selectedRecord.treasureHuntDetails}
                      </dd>
                    )
                  )}
                </div>
              )}
              {selectedRecord.additionalQueries && (
                <div className="sm:col-span-2 pt-3 border-t border-slate-100">
                  <dt className="text-xs text-slate-500">Additional Information / Queries</dt>
                  <dd className="text-slate-800 mt-0.5 whitespace-pre-wrap">
                    {selectedRecord.additionalQueries}
                  </dd>
                </div>
              )}
            </dl>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
