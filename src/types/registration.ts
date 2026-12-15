import type { Timestamp } from 'firebase/firestore';
import type { CompetitionName, SemesterOption } from '../constants/eventData';

export type TreasureHuntMode = '' | 'Team';

export interface TeamMemberInfo {
  fullName: string;
  enrollmentNumber: string;
  enrollmentKey: string;
  course: string;
  semester: SemesterOption;
  mobileNumber: string;
  email: string;
}

export interface TeamMemberDraft {
  fullName: string;
  enrollmentNumber: string;
  course: string;
  semester: SemesterOption | '';
  mobileNumber: string;
  email: string;
}

export interface RegistrationRecord {
  id: string;
  uid: string;
  authEmail: string;
  fullName: string;
  enrollmentNumber: string;
  enrollmentNormalized: string;
  collegeEmail: string;
  mobileNumber: string;
  department: string;
  semester: SemesterOption;
  competitions: CompetitionName[];
  treasureHuntMode: TreasureHuntMode;
  teamName: string;
  teamLeaderName: string;
  teamMembers: TeamMemberInfo[];
  teamMembersNames: string;
  teamMembersEnrollments: string;
  posterTitle: string;
  treasureHuntDetails: string;
  additionalQueries: string;
  declarationAccepted: boolean;
  submittedAt: Timestamp | null;
}

export interface RegistrationFormDraft {
  fullName: string;
  enrollmentNumber: string;
  collegeEmail: string;
  mobileNumber: string;
  department: string;
  semester: SemesterOption | '';
  competitions: CompetitionName[];
  teamName: string;
  teamMembers: TeamMemberInfo[];
  posterTitle: string;
  additionalQueries: string;
  declarationAccepted: boolean;
}

export type ValidationErrors = Partial<Record<keyof RegistrationFormDraft | 'form', string>>;

export interface EventConfig {
  isRegistrationOpen: boolean;
  deadlineIso: string;
  deadlineLabel: string;
  updatedAt?: Timestamp | null;
  updatedBy?: string;
}

export interface ChecklistState {
  completedIds: string[];
  updatedAt?: Timestamp | null;
  updatedBy?: string;
}
