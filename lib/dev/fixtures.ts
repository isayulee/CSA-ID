import "server-only";
import { eq, inArray, like, or } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import {
  abuseReports,
  adviseeContacts,
  advisingRequests,
  boardColumns,
  boards,
  courses,
  kitVersions,
  peerAdvisers,
  profiles,
  projectMembers,
  projects,
  publishedProfiles,
  reservedSlugs,
  taskAssignees,
  tasks,
  teachingKits,
  users,
} from "@/lib/db/schema";
import { evaluationFormUrl } from "@/lib/evaluation-form";
import { TERMS_VERSION } from "@/lib/legal";
import type { PortalDb } from "@/lib/portal/access";
import {
  DEV_CANARIES,
  DEV_GOOGLE_SUB_PREFIX,
  DEV_IDS,
  DEV_PRINCIPALS,
  type DevPrincipal,
  type SignedInPrincipalId,
} from "./principals";

const FIXTURE_TIMESTAMP = 1_700_000_000;
const FIXTURE_COURSE_TITLE = "Introduction to Computer Science";

type SignedInPrincipal = DevPrincipal & {
  id: SignedInPrincipalId;
  googleSub: string;
  email: string;
  name: string;
  profileStatus: "draft" | "published" | "suspended";
};

const SIGNED_IN_PRINCIPALS = DEV_PRINCIPALS.filter(
  (principal): principal is SignedInPrincipal => principal.id !== "signed-out",
);

const FIXTURE_USER_IDS = Object.values(DEV_IDS.users);

export type DevFixtureSummary = {
  users: Record<SignedInPrincipalId, string>;
  profiles: Record<SignedInPrincipalId, string>;
  courseCode: string;
  projectId: string;
  boardId: string;
  columns: {
    ready: string;
    inProgress: string;
    done: string;
  };
  tasks: {
    assigned: string;
    unassigned: string;
  };
  teachingKitId: string;
  kitDraftId: string;
  abuseReportId: string;
  advisingRequestId: string;
};

/** Guards local-dev fixture mutations so they can never run in production. */
export function assertDevFixtureEnvironment() {
  if (process.env.NODE_ENV !== "development" && process.env.VITEST !== "true") {
    throw new Error("Dev fixtures are only allowed in development or Vitest environments");
  }
}

function buildSummary(): DevFixtureSummary {
  return {
    users: { ...DEV_IDS.users },
    profiles: { ...DEV_IDS.profiles },
    courseCode: DEV_IDS.courseCode,
    projectId: DEV_IDS.projectA,
    boardId: DEV_IDS.boardA,
    columns: { ...DEV_IDS.columns },
    tasks: { ...DEV_IDS.tasks },
    teachingKitId: DEV_IDS.teachingKit,
    kitDraftId: DEV_IDS.kitDraft,
    abuseReportId: DEV_IDS.abuseReport,
    advisingRequestId: DEV_IDS.advisingRequest,
  };
}

function profileSeedRow(principal: SignedInPrincipal) {
  const id = DEV_IDS.profiles[principal.id];
  const userId = DEV_IDS.users[principal.id];
  const base = {
    id,
    userId,
    slug: principal.slug,
    status: principal.profileStatus,
    displayName: principal.name,
    roleTitle: principal.officerPosition ?? (principal.isStudentAssistant ? "Student Assistant" : principal.isPeerAdviser ? "Peer Adviser" : principal.isAdministrator ? "Administrator" : "Student"),
    bio: `${principal.label} local fixture profile.`,
    accentColor: "#B5121B",
    studentNumber: null as string | null,
    showStudentNumber: false,
    termsVersion: null as string | null,
    termsAcceptedAt: null as number | null,
    createdAt: FIXTURE_TIMESTAMP,
    updatedAt: FIXTURE_TIMESTAMP,
  };

  if (principal.id === "user-draft") {
    return { ...base, bio: DEV_CANARIES.userDraftBio };
  }
  if (principal.id === "user-published") {
    return {
      ...base,
      roleTitle: "Peer Adviser",
      bio: DEV_CANARIES.userPublishedDraftBio,
      studentNumber: "2024100001",
      termsVersion: TERMS_VERSION,
      termsAcceptedAt: FIXTURE_TIMESTAMP,
    };
  }
  return base;
}

/**
 * Idempotently seeds all deterministic local-dev Principals and domain fixtures.
 * Runs as a single D1 batch; safe to call repeatedly without tripping unique, CHECK, or trigger constraints.
 */
export async function seedDevFixtures(db: PortalDb): Promise<DevFixtureSummary> {
  assertDevFixtureEnvironment();

  const reservedSlugRows = SIGNED_IN_PRINCIPALS
    .filter((principal): principal is SignedInPrincipal & { slug: string } => principal.slug !== null)
    .map((principal) => ({ slug: principal.slug, reservedAt: FIXTURE_TIMESTAMP }));

  const peerAdviserRows = SIGNED_IN_PRINCIPALS
    .filter((principal): principal is SignedInPrincipal & { campusId: "intramuros" | "makati" } =>
      principal.isPeerAdviser && principal.campusId !== null,
    )
    .map((principal) => ({
      userId: DEV_IDS.users[principal.id],
      campusId: principal.campusId,
      officerPosition: principal.officerPosition,
      officerOrder: principal.officerOrder,
      approvedAt: FIXTURE_TIMESTAMP,
      courseCategories: [],
      studentAssistant: principal.isStudentAssistant,
    }));

  const statements: [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]] = [
    db
      .insert(users)
      .values(
        SIGNED_IN_PRINCIPALS.map((principal) => ({
          id: DEV_IDS.users[principal.id],
          googleSub: principal.googleSub,
          email: principal.email,
          name: principal.name,
          ageConfirmedAt: FIXTURE_TIMESTAMP,
          createdAt: FIXTURE_TIMESTAMP,
        })),
      )
      .onConflictDoNothing(),
    db.insert(reservedSlugs).values(reservedSlugRows).onConflictDoNothing(),
    ...SIGNED_IN_PRINCIPALS.map((principal) =>
      db.insert(profiles).values(profileSeedRow(principal)).onConflictDoNothing(),
    ),
    db
      .insert(publishedProfiles)
      .values({
        profileId: DEV_IDS.profiles["user-published"],
        slug: "dev-user-published",
        displayName: "Bianca Published",
        roleTitle: "Peer Adviser",
        bio: "Public biography for Bianca Published.",
        accentColor: "#B5121B",
        evaluationUrl: evaluationFormUrl,
        studentNumber: "2024100001",
        showStudentNumber: false,
        publishedAt: FIXTURE_TIMESTAMP,
      })
      .onConflictDoNothing(),
    db.insert(peerAdvisers).values(peerAdviserRows).onConflictDoNothing(),
    db
      .insert(courses)
      .values({
        code: DEV_IDS.courseCode,
        title: FIXTURE_COURSE_TITLE,
        createdByUserId: DEV_IDS.users.administrator,
        createdAt: FIXTURE_TIMESTAMP,
      })
      .onConflictDoNothing(),
    db
      .insert(teachingKits)
      .values({
        id: DEV_IDS.teachingKit,
        courseCode: DEV_IDS.courseCode,
        academicYear: 2026,
        term: 1,
        currentVersionId: null,
        createdAt: FIXTURE_TIMESTAMP,
      })
      .onConflictDoNothing(),
    db
      .insert(kitVersions)
      .values({
        id: DEV_IDS.kitDraft,
        kitId: DEV_IDS.teachingKit,
        baseVersionId: null,
        status: "pending",
        title: "CS101 Study Guide Draft",
        body: "Pending Kit Draft for local authorization testing.",
        authorUserId: DEV_IDS.users["peer-adviser"],
        reviewNote: null,
        createdAt: FIXTURE_TIMESTAMP,
        updatedAt: FIXTURE_TIMESTAMP,
        reviewedAt: null,
      })
      .onConflictDoNothing(),
    db
      .insert(abuseReports)
      .values({
        id: DEV_IDS.abuseReport,
        profileId: DEV_IDS.profiles["user-published"],
        slug: "dev-user-published",
        reason: "prohibited-content",
        details: DEV_CANARIES.abuseReportDetails,
        status: "open",
        createdAt: FIXTURE_TIMESTAMP,
      })
      .onConflictDoNothing(),
    db
      .insert(advisingRequests)
      .values({
        id: DEV_IDS.advisingRequest,
        intakeKey: DEV_IDS.advisingRequestIntakeKey,
        submittedAt: FIXTURE_TIMESTAMP,
        campusText: "Intramuros",
        campusId: "intramuros",
        courseText: "CS101",
        courseCode: DEV_IDS.courseCode,
        topic: "Pointers and recursion review",
        attendeeCount: 1,
        availableDayText: "Monday",
        availableTimeText: "10:00 AM",
        timesUnclear: false,
        status: "pending",
        claimedByUserId: null,
        claimedAt: null,
        createdAt: FIXTURE_TIMESTAMP,
        updatedAt: FIXTURE_TIMESTAMP,
      })
      .onConflictDoNothing(),
    db
      .insert(adviseeContacts)
      .values({
        requestId: DEV_IDS.advisingRequest,
        fullName: "Jordan Advisee",
        studentNumber: "2024999001",
        programYear: "BSCS-2",
        email: "jordan.advisee@dev.csa.example",
        cardinalMail: "jordan.advisee@mymail.mapua.edu.ph",
      })
      .onConflictDoNothing(),
    db
      .insert(projects)
      .values({
        id: DEV_IDS.projectA,
        defaultKey: null,
        name: "Fixture Project A",
        archivedAt: null,
        createdByUserId: DEV_IDS.users.administrator,
        createdAt: FIXTURE_TIMESTAMP,
        updatedAt: FIXTURE_TIMESTAMP,
      })
      .onConflictDoNothing(),
    db
      .insert(projectMembers)
      .values([
        { projectId: DEV_IDS.projectA, userId: DEV_IDS.users["peer-adviser"], addedAt: FIXTURE_TIMESTAMP },
        { projectId: DEV_IDS.projectA, userId: DEV_IDS.users["student-assistant"], addedAt: FIXTURE_TIMESTAMP },
      ])
      .onConflictDoNothing(),
    db
      .insert(boards)
      .values({
        id: DEV_IDS.boardA,
        projectId: DEV_IDS.projectA,
        name: "Fixture Board A",
        boardType: "kanban",
        position: 1024,
        archivedAt: null,
        createdByUserId: DEV_IDS.users["student-assistant"],
        createdAt: FIXTURE_TIMESTAMP,
        updatedAt: FIXTURE_TIMESTAMP,
      })
      .onConflictDoNothing(),
    db
      .insert(boardColumns)
      .values([
        { id: DEV_IDS.columns.ready, boardId: DEV_IDS.boardA, name: "Ready", position: 1024, isDone: false },
        { id: DEV_IDS.columns.inProgress, boardId: DEV_IDS.boardA, name: "In Progress", position: 2048, isDone: false },
        { id: DEV_IDS.columns.done, boardId: DEV_IDS.boardA, name: "Done", position: 3072, isDone: true },
      ])
      .onConflictDoNothing(),
    db
      .insert(tasks)
      .values([
        {
          id: DEV_IDS.tasks.assigned,
          boardId: DEV_IDS.boardA,
          columnId: DEV_IDS.columns.ready,
          position: 1024,
          title: "Assigned Fixture Task 1",
          description: "Task assigned to Peer Adviser A for move and edit authorization checks.",
          dueOn: null,
          version: 1,
          createdByUserId: DEV_IDS.users["student-assistant"],
          updatedByUserId: DEV_IDS.users["student-assistant"],
          createdAt: FIXTURE_TIMESTAMP,
          updatedAt: FIXTURE_TIMESTAMP,
        },
        {
          id: DEV_IDS.tasks.unassigned,
          boardId: DEV_IDS.boardA,
          columnId: DEV_IDS.columns.ready,
          position: 2048,
          title: "Unassigned Fixture Task 2",
          description: DEV_CANARIES.projectATaskDescription,
          dueOn: null,
          version: 1,
          createdByUserId: DEV_IDS.users["student-assistant"],
          updatedByUserId: DEV_IDS.users["student-assistant"],
          createdAt: FIXTURE_TIMESTAMP,
          updatedAt: FIXTURE_TIMESTAMP,
        },
      ])
      .onConflictDoNothing(),
    db
      .insert(taskAssignees)
      .values({
        taskId: DEV_IDS.tasks.assigned,
        userId: DEV_IDS.users["peer-adviser"],
      })
      .onConflictDoNothing(),
  ];

  await db.batch(statements);
  return buildSummary();
}

/**
 * Removes only fixture-owned rows (never `reserved_slugs`, `admin_audit_log`, or non-fixture Users)
 * and re-seeds the deterministic local-dev dataset cleanly.
 */
export async function resetDevFixtures(db: PortalDb): Promise<DevFixtureSummary> {
  assertDevFixtureEnvironment();

  const projectBoards = await db
    .select({ id: boards.id })
    .from(boards)
    .where(eq(boards.projectId, DEV_IDS.projectA));
  const boardIds = projectBoards.map((board) => board.id);

  const cleanup: BatchItem<"sqlite">[] = [];
  if (boardIds.length > 0) {
    cleanup.push(
      db.delete(tasks).where(inArray(tasks.boardId, boardIds)),
      db.delete(boardColumns).where(inArray(boardColumns.boardId, boardIds)),
      db.delete(boards).where(inArray(boards.id, boardIds)),
    );
  }
  cleanup.push(
    db.delete(tasks).where(inArray(tasks.id, [DEV_IDS.tasks.assigned, DEV_IDS.tasks.unassigned])),
    db.delete(projectMembers).where(eq(projectMembers.projectId, DEV_IDS.projectA)),
    db.delete(projects).where(eq(projects.id, DEV_IDS.projectA)),
    db.update(teachingKits).set({ currentVersionId: null }).where(eq(teachingKits.id, DEV_IDS.teachingKit)),
    db.delete(kitVersions).where(eq(kitVersions.kitId, DEV_IDS.teachingKit)),
    db.delete(teachingKits).where(eq(teachingKits.id, DEV_IDS.teachingKit)),
    db.delete(advisingRequests).where(eq(advisingRequests.id, DEV_IDS.advisingRequest)),
    db.delete(abuseReports).where(eq(abuseReports.id, DEV_IDS.abuseReport)),
    db
      .delete(users)
      .where(or(inArray(users.id, FIXTURE_USER_IDS), like(users.googleSub, `${DEV_GOOGLE_SUB_PREFIX}%`))),
  );

  await db.batch(cleanup as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);

  const summary = await seedDevFixtures(db);

  await db
    .update(courses)
    .set({ title: FIXTURE_COURSE_TITLE, createdByUserId: DEV_IDS.users.administrator })
    .where(eq(courses.code, DEV_IDS.courseCode));

  return summary;
}
