export const EVENT_META = {
  title: 'NATIONAL MATHEMATICS DAY 2026',
  subtitle: 'Registration Form | ICFAI University Jharkhand',
  university: 'ICFAI University Jharkhand',
  department: 'Department of Mathematics, Data and Actuarial Science (ITS)',
  eventDate: '21 – 22 December 2026',
  celebrationDate: '22 December 2026',
  venue: 'Auditorium 1, from 4:00 PM onwards',
  venueShort: 'Auditorium 1 · 4:00 PM onwards (22 Dec)',
  defaultDeadlineIso: '2026-12-19T23:59:00+05:30',
  defaultDeadlineLabel: '19 December 2026, 11:59 PM IST',
  deadlineShort: '19 December 2026',
  eligibility: 'Open to all students of ICFAI University Jharkhand.',
  motto: 'The Man Who Knew Infinity. Let the Maths Spirit Lead!',
  bootstrapAdminEmails: [
    'rudrachouhan0305@gmail.com',
    'nisunishant21@gmail.com',
  ] as readonly string[],
  uidPlaceholder: '23STUCJHD01XXX',
  treasureHuntMinPlayers: 3,
  treasureHuntMaxPlayers: 4,
  coordinators: [
    { name: 'Azka Rizwan', phone: '7903665007' },
    { name: 'Adity Srivastava', phone: '8252282789' },
  ],
} as const;

export const HERO_IMAGE = '/assets/aistudio/IMG_20261215_132427_391_c974faaf.jpg';

export type CompetitionName =
  | 'Mathematics Olympiad'
  | 'Poster Presentation'
  | 'Treasure Hunt 2.0';

export interface CompetitionInfo {
  id: string;
  name: CompetitionName;
  index: string;
  dateLabel: string;
  timeLabel: string;
  scheduleShort: string;
  formatNote: string;
  highlights: string[];
  summary: string;
  image: string;
  imageAlt: string;
}

export const COMPETITIONS: CompetitionInfo[] = [
  {
    id: 'olympiad',
    name: 'Mathematics Olympiad',
    index: '01',
    dateLabel: '21 December 2026',
    timeLabel: '11:00 AM – 12:30 PM',
    scheduleShort: '21 Dec · 11:00 AM – 12:30 PM',
    formatNote: 'Individual · 50 Questions',
    highlights: [
      'Conducting Date: 21st December, 2026',
      'Time: 11:00 AM – 12:30 PM (90 minutes)',
      'Format: 50 Questions (Individual Entry)',
      'Main Celebration & Awards: Auditorium 1, 22 Dec from 4:00 PM onwards',
    ],
    summary:
      'Test analytical precision, speed, and mathematical problem-solving across 50 curated questions in the flagship National Mathematics Day challenge.',
    image: '/src/assets/images/comp_math_olympiad_1797268297396.jpg',
    imageAlt: 'Graph paper, cedar drafting pencils, and brass geometric polyhedra on stone surface',
  },
  {
    id: 'treasure-hunt',
    name: 'Treasure Hunt 2.0',
    index: '02',
    dateLabel: '22 December 2026',
    timeLabel: '11:30 AM onwards',
    scheduleShort: '22 Dec · 11:30 AM onwards',
    formatNote: 'Team Only · Min 3, Max 4 Players',
    highlights: [
      'Conducting Date: 22nd December, 2026',
      'Time: 11:30 AM onwards',
      'Team Size: Minimum 3, Maximum 4 Players (Team entry only)',
      'Each student may participate in only one Treasure Hunt 2.0 team',
    ],
    summary:
      'Decode layered mathematical clues and logic trails across campus. Strictly a team event requiring 3 to 4 players working together.',
    image: '/src/assets/images/comp_treasure_hunt_1797268298885.jpg',
    imageAlt: 'Brass astrolabe, campus coordinate blueprint grid, and wax-sealed clue envelope',
  },
  {
    id: 'poster',
    name: 'Poster Presentation',
    index: '03',
    dateLabel: '22 December 2026',
    timeLabel: '2:30 PM – 4:00 PM',
    scheduleShort: '22 Dec · 2:30 PM – 4:00 PM',
    formatNote: 'Academic & Visual Showcase',
    highlights: [
      'Conducting Date: 22nd December, 2026',
      'Time: 2:30 PM – 4:00 PM',
      'Theme: The poster must be related to Mathematics',
      'Followed by Valedictory Session: Auditorium 1, 4:00 PM onwards',
    ],
    summary:
      'Prepare and present a poster related to mathematics—exploring mathematical concepts, visual proofs, applications, or the legacy of Srinivasa Ramanujan.',
    image: '/src/assets/images/comp_poster_presentation_1797268298943.jpg',
    imageAlt: 'University exhibition hall wall displaying framed mathematical geometry prints',
  },
];

export const COMPETITION_NAMES: CompetitionName[] = [
  'Mathematics Olympiad',
  'Poster Presentation',
  'Treasure Hunt 2.0',
];

export interface CourseDepartmentGroup {
  department: 'Tech' | 'Management' | 'Law';
  label: string;
  courses: string[];
}

export const COURSE_GROUPS: CourseDepartmentGroup[] = [
  {
    department: 'Tech',
    label: 'Technology (Tech)',
    courses: [
      'B.Tech — CSE',
      'B.Tech — ME',
      'B.Tech — Mining',
      'B.Tech — Computational Mathematics',
      'B.Tech — DS & AI',
      'B.Tech (Lateral Entry – 3 Years) — CSE',
      'B.Tech (Lateral Entry – 3 Years) — ME',
      'B.Tech (Lateral Entry – 3 Years) — Mining',
      'B.Tech (Lateral Entry – 3 Years) — Computational Mathematics',
      'B.Tech (Lateral Entry – 3 Years) — DS & AI',
      'B.Sc. (Actuarial Science)',
      'BCA',
      'BCA (DS & AI)',
      'BCA (Cyber Security)',
      'MCA',
      'Diploma (Polytechnic) — CSE',
      'Diploma (Polytechnic) — ME',
      'Diploma (Polytechnic) — Mining',
    ],
  },
  {
    department: 'Management',
    label: 'Management',
    courses: [
      'BBA',
      'BBA (Business Analytics)',
      'B.Com (Hons.)',
      'MBA',
      'BA Economics (Hons.)',
      'BA English (Hons.)',
    ],
  },
  {
    department: 'Law',
    label: 'Law',
    courses: [
      'BBA-LL.B (Hons.) [Integrated]',
      'BA-LL.B (Hons.) [Integrated]',
      'LL.B (3 Years)',
    ],
  },
];

export const ALL_COURSES: string[] = COURSE_GROUPS.flatMap((group) => group.courses);

export const SEMESTERS = [
  'Semester I',
  'Semester II',
  'Semester III',
  'Semester IV',
  'Semester V',
  'Semester VI',
  'Semester VII',
  'Semester VIII',
  'Semester IX',
  'Semester X',
] as const;

export type SemesterOption = (typeof SEMESTERS)[number];

export const REGISTRATION_GUIDELINES: string[] = [
  'This registration form is open to all students of ICFAI University Jharkhand.',
  'Students can register for one or multiple competitions in a single response.',
  'Submit only one response containing all your selected competitions.',
  'Ensure that your name, UID (enrollment number), email ID and mobile number are accurate.',
  'Treasure Hunt 2.0 is a team-only event requiring a minimum of 3 and maximum of 4 players. A student already registered in any Treasure Hunt team cannot re-enter Treasure Hunt 2.0, though they may still register for other competitions.',
  'Mathematics Olympiad takes place on 21 December 2026 (11:00 AM – 12:30 PM, 50 Questions). Treasure Hunt 2.0 (11:30 AM onwards), Poster Presentation (2:30 PM – 4:00 PM), and Auditorium 1 programme (4:00 PM onwards) take place on 22 December 2026.',
  'The last date for registration is 19 December 2026. The form closes automatically after the deadline with no late entries.',
  'Registration does not mean exemption from any competition-specific rules announced by the organising committee.',
];

export const IMPORTANT_INSTRUCTIONS: string[] = [
  'Fill in your details carefully and accurately.',
  'Select all the competitions in which you wish to participate.',
  'Submit the form only once. You can select multiple competitions in one response.',
  'Use your correct contact number and email ID.',
  'For Treasure Hunt 2.0, add all teammates (minimum 3, maximum 4 players total including you).',
  'Review your responses before submitting and keep a confirmation copy for reference.',
];

export const DECLARATION_TEXT =
  'I confirm that the information provided above is accurate. I understand that registration closes after 19 December 2026 and that I must follow the instructions provided by the organising committee.';

export interface ChecklistItem {
  id: string;
  label: string;
}

export const PUBLISHING_CHECKLIST_ITEMS: ChecklistItem[] = [
  { id: 'univ_dept', label: 'University name and department (ITS) verified' },
  { id: 'three_comps', label: 'All three competitions & timings listed correctly' },
  { id: 'student_details', label: 'Student details questions added' },
  { id: 'multi_select', label: 'Multiple competition selection enabled' },
  { id: 'team_details', label: 'Treasure Hunt 2.0 team details (min 3, max 4 players) verified' },
  { id: 'declaration_req', label: 'Declaration made compulsory' },
  { id: 'mobile_val', label: 'Mobile number validation configured' },
  { id: 'confirm_msg', label: 'Confirmation message added' },
  { id: 'test_submit', label: 'Test submission completed' },
  { id: 'sheet_linked', label: 'Google Sheet / CSV database export verified' },
  { id: 'qr_tested', label: 'Actual QR code generated and tested' },
  { id: 'deadline_verified', label: 'Registration closing date and time verified' },
];

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  fullNameMin: 2,
  fullNameMax: 120,
  enrollmentMin: 2,
  enrollmentMax: 40,
  emailMin: 5,
  emailMax: 150,
  mobileLength: 10,
  departmentMin: 2,
  departmentMax: 120,
  teamNameMax: 100,
  teamLeaderNameMax: 120,
  teamMembersNamesMax: 500,
  teamMembersEnrollmentsMax: 500,
  posterTitleMax: 200,
  treasureHuntDetailsMax: 1500,
  additionalQueriesMax: 1000,
} as const;

export const VALIDATION_PATTERNS = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  mobile: /^[0-9]{10}$/,
  enrollment: /^[A-Z0-9/\-_.\s]+$/,
} as const;

export function normalizeEnrollment(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}

export function toEnrollmentDocKey(raw: string): string {
  return normalizeEnrollment(raw).replace(/\//g, '_');
}
