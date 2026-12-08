/**
 * Client-safe registry of deterministic local-dev Principals, fixture IDs, and canary strings
 * shared across local seeding (#285), the Authorization Matrix (#286), and the local-dev
 * Persona Switcher (#287). Never import `server-only` or database modules here.
 */

export const DEV_GOOGLE_SUB_PREFIX = "local-dev-" as const;

export type PrincipalId =
  | "signed-out"
  | "user-draft"
  | "user-published"
  | "user-suspended"
  | "peer-adviser"
  | "peer-adviser-outsider"
  | "student-assistant"
  | "administrator"
  | "administrator-peer-adviser";

export type SignedInPrincipalId = Exclude<PrincipalId, "signed-out">;

export type DevPrincipal = {
  id: PrincipalId;
  label: string;
  description: string;
  googleSub: string | null;
  email: string | null;
  name: string | null;
  profileStatus: "draft" | "published" | "suspended" | null;
  slug: string | null;
  isPeerAdviser: boolean;
  isAdministrator: boolean;
  isStudentAssistant: boolean;
  officerPosition: string | null;
  officerOrder: number | null;
  campusId: "intramuros" | "makati" | null;
};

/** Value for local `ADMIN_GOOGLE_SUBS`: every fixture Administrator, comma-separated. */
export const DEV_ADMIN_GOOGLE_SUBS =
  `${DEV_GOOGLE_SUB_PREFIX}administrator,${DEV_GOOGLE_SUB_PREFIX}administrator-peer-adviser` as const;

export const DEV_CANARIES = {
  userDraftBio: "CANARY_USER_DRAFT_PRIVATE_BIO_7f3a1c",
  userPublishedDraftBio: "CANARY_USER_PUBLISHED_DRAFT_BIO_9b2e4d",
  projectATaskDescription: "CANARY_PROJECT_A_TASK_DESCRIPTION_4e8c2a",
  abuseReportDetails: "CANARY_ABUSE_REPORT_DETAILS_6d1f9e",
} as const;

export const DEV_IDS = {
  users: {
    "user-draft": "dev-user-draft",
    "user-published": "dev-user-published",
    "user-suspended": "dev-user-suspended",
    "peer-adviser": "dev-user-peer-adviser",
    "peer-adviser-outsider": "dev-user-peer-adviser-outsider",
    "student-assistant": "dev-user-student-assistant",
    administrator: "dev-user-administrator",
    "administrator-peer-adviser": "dev-user-administrator-peer-adviser",
  },
  profiles: {
    "user-draft": "dev-profile-user-draft",
    "user-published": "dev-profile-user-published",
    "user-suspended": "dev-profile-user-suspended",
    "peer-adviser": "dev-profile-peer-adviser",
    "peer-adviser-outsider": "dev-profile-peer-adviser-outsider",
    "student-assistant": "dev-profile-student-assistant",
    administrator: "dev-profile-administrator",
    "administrator-peer-adviser": "dev-profile-administrator-peer-adviser",
  },
  courseCode: "CS101",
  projectA: "dev-project-a",
  boardA: "dev-board-a",
  columns: {
    ready: "dev-column-a-ready",
    inProgress: "dev-column-a-in-progress",
    done: "dev-column-a-done",
  },
  tasks: {
    assigned: "dev-task-a-1",
    unassigned: "dev-task-a-2",
  },
  teachingKit: "dev-kit-cs101",
  kitDraft: "dev-kit-draft-cs101",
  abuseReport: "dev-abuse-report-1",
  advisingRequest: "dev-advising-request-1",
  advisingRequestIntakeKey: "d30f1a7000000000000000000000000000000000000000000000000000000001",
} as const;

export const DEV_PRINCIPALS: readonly DevPrincipal[] = [
  {
    id: "signed-out",
    label: "Signed Out",
    description: "Unauthenticated visitor with no Session.",
    googleSub: null,
    email: null,
    name: null,
    profileStatus: null,
    slug: null,
    isPeerAdviser: false,
    isAdministrator: false,
    isStudentAssistant: false,
    officerPosition: null,
    officerOrder: null,
    campusId: null,
  },
  {
    id: "user-draft",
    label: "User A (Draft)",
    description: "Plain User with a Draft Profile, no Slug, and a private bio canary.",
    googleSub: `${DEV_GOOGLE_SUB_PREFIX}user-draft`,
    email: "user-draft@dev.csa.example",
    name: "Devon Draft",
    profileStatus: "draft",
    slug: null,
    isPeerAdviser: false,
    isAdministrator: false,
    isStudentAssistant: false,
    officerPosition: null,
    officerOrder: null,
    campusId: null,
  },
  {
    id: "user-published",
    label: "User B (Published)",
    description: "Plain User with a Published Profile, claimed Slug, accepted Terms, and a draft bio canary for BOLA checks.",
    googleSub: `${DEV_GOOGLE_SUB_PREFIX}user-published`,
    email: "user-published@dev.csa.example",
    name: "Bianca Published",
    profileStatus: "published",
    slug: "dev-user-published",
    isPeerAdviser: false,
    isAdministrator: false,
    isStudentAssistant: false,
    officerPosition: null,
    officerOrder: null,
    campusId: null,
  },
  {
    id: "user-suspended",
    label: "User C (Suspended)",
    description: "Plain User with a Suspended Profile and a claimed Slug.",
    googleSub: `${DEV_GOOGLE_SUB_PREFIX}user-suspended`,
    email: "user-suspended@dev.csa.example",
    name: "Carlos Suspended",
    profileStatus: "suspended",
    slug: "dev-user-suspended",
    isPeerAdviser: false,
    isAdministrator: false,
    isStudentAssistant: false,
    officerPosition: null,
    officerOrder: null,
    campusId: null,
  },
  {
    id: "peer-adviser",
    label: "Peer Adviser A",
    description: "Approved Peer Adviser (Intramuros), member of Project A, assigned to Task 1.",
    googleSub: `${DEV_GOOGLE_SUB_PREFIX}peer-adviser`,
    email: "peer-adviser@dev.csa.example",
    name: "Patricia Adviser",
    profileStatus: "draft",
    slug: null,
    isPeerAdviser: true,
    isAdministrator: false,
    isStudentAssistant: false,
    officerPosition: null,
    officerOrder: null,
    campusId: "intramuros",
  },
  {
    id: "peer-adviser-outsider",
    label: "Peer Adviser B (Officer / Outsider)",
    description: "Approved Peer Adviser Officer (Makati, Secretary), outside Project A.",
    googleSub: `${DEV_GOOGLE_SUB_PREFIX}peer-adviser-outsider`,
    email: "peer-adviser-outsider@dev.csa.example",
    name: "Oscar Outsider",
    profileStatus: "draft",
    slug: null,
    isPeerAdviser: true,
    isAdministrator: false,
    isStudentAssistant: false,
    officerPosition: "Secretary",
    officerOrder: 1,
    campusId: "makati",
  },
  {
    id: "student-assistant",
    label: "Student Assistant",
    description: "Approved Peer Adviser with Student Assistant rights (Intramuros), member of Project A.",
    googleSub: `${DEV_GOOGLE_SUB_PREFIX}student-assistant`,
    email: "student-assistant@dev.csa.example",
    name: "Sam Assistant",
    profileStatus: "draft",
    slug: null,
    isPeerAdviser: true,
    isAdministrator: false,
    isStudentAssistant: true,
    officerPosition: null,
    officerOrder: null,
    campusId: "intramuros",
  },
  {
    id: "administrator",
    label: "Administrator",
    description: "Allowlisted Administrator with no peer_advisers row; full /admin/* and Project manage rights.",
    googleSub: `${DEV_GOOGLE_SUB_PREFIX}administrator`,
    email: "administrator@dev.csa.example",
    name: "Avery Admin",
    profileStatus: "draft",
    slug: null,
    isPeerAdviser: false,
    isAdministrator: true,
    isStudentAssistant: false,
    officerPosition: null,
    officerOrder: null,
    campusId: null,
  },
  {
    id: "administrator-peer-adviser",
    label: "Administrator + Peer Adviser",
    description: "Allowlisted Administrator who is also an approved Peer Adviser (Intramuros), outside Project A.",
    googleSub: `${DEV_GOOGLE_SUB_PREFIX}administrator-peer-adviser`,
    email: "administrator-peer-adviser@dev.csa.example",
    name: "Alma Adviser-Admin",
    profileStatus: "draft",
    slug: null,
    isPeerAdviser: true,
    isAdministrator: true,
    isStudentAssistant: false,
    officerPosition: null,
    officerOrder: null,
    campusId: "intramuros",
  },
] as const;

export const DEV_PRINCIPALS_BY_ID: Readonly<Record<PrincipalId, DevPrincipal>> = Object.fromEntries(
  DEV_PRINCIPALS.map((principal) => [principal.id, principal]),
) as Readonly<Record<PrincipalId, DevPrincipal>>;

export function isPrincipalId(value: string): value is PrincipalId {
  return Object.prototype.hasOwnProperty.call(DEV_PRINCIPALS_BY_ID, value);
}
