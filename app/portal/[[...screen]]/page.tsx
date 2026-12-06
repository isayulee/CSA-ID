import { Suspense } from "react";
import { Scheduler, SchedulerLoading } from "@/components/portal/scheduler";
import { SchedulerErrorBoundary } from "@/components/portal/scheduler-error";
import { SchedulerSheet } from "@/components/portal/scheduler-sheet";
import { loadScheduler as loadRequestManager, type SchedulerQuery } from "@/lib/portal/scheduler";
import { PortalOverview, PortalOverviewLoading } from "@/components/portal/portal-overview";
import { PortalOverviewErrorBoundary } from "@/components/portal/portal-overview-error";
import { PortalShell } from "@/components/portal/portal-shell";
import { TasksBoard, TasksProjects } from "@/components/portal/tasks";
import { TasksLoading, TasksLoadError, TasksProjectsErrorBoundary } from "@/components/portal/tasks-states";
import { getDb } from "@/lib/db";
import { loadProjectManagement } from "@/lib/portal/project-admin";
import { requirePeerAdviserPage, type PortalActor } from "@/lib/portal/access";
import { loadScheduler } from "@/lib/portal/advising-requests";
import { boardContext, listProjects, loadAccessibleBoard, taskAssigneeOptions } from "@/lib/portal/tasks";
import { notFound } from "next/navigation";
import { AdviserDesk } from "@/components/portal/adviser-desk";
import { readCurrentProfileEditor } from "@/lib/profile-editor-data";

export const metadata = { robots: { index: false, follow: false } };

type PortalPageProps = {
  params: Promise<{ screen?: string[] }>;
  searchParams: Promise<SchedulerQuery>;
};

async function RequestManager({ query }: { query: SchedulerQuery }) {
  return <Scheduler data={await loadRequestManager(query)} />;
}

async function SheetLoader({ actor, requestId }: { actor: PortalActor; requestId?: string }) {
  const data = await loadScheduler(getDb(), actor);
  return <SchedulerSheet key={requestId} {...data} requestId={requestId} isAdministrator={actor.isAdministrator} />;
}

type TasksDb = ReturnType<typeof getDb>;
type TasksActor = Awaited<ReturnType<typeof requirePeerAdviserPage>>;

async function ProjectsContent({ db, actor }: { db: TasksDb; actor: TasksActor }) {
  const [projects, projectManagement] = await Promise.all([
    listProjects(db, actor),
    loadProjectManagement(db, actor),
  ]);
  return <TasksProjects projects={projects} projectManagement={projectManagement} />;
}

async function BoardContent({ db, actor, context }: {
  db: TasksDb; actor: TasksActor; context: NonNullable<Awaited<ReturnType<typeof boardContext>>>;
}) {
  const { board, access } = context;
  const result = await Promise.all([
    loadAccessibleBoard(db, context),
    access.manage && board.archivedAt === null && access.project.archivedAt === null
      ? taskAssigneeOptions(db, access.project.id) : [],
  ]).catch((error: unknown) => {
    console.error("Could not load Board data", error);
    return null;
  });
  if (!result) return <TasksLoadError board />;
  const [data, assignees] = result;
  return <TasksBoard data={data} viewerId={actor.user.id} assignees={assignees} />;
}

export default async function PortalPage({ params, searchParams }: PortalPageProps) {
  const { screen = [] } = await params;
  const [area, itemId] = screen;
  if (!area) {
    const actor = await requirePeerAdviserPage();
    return <PortalShell area="home" preview={false} showTasks showAdministration={actor.isAdministrator}>
      <PortalOverviewErrorBoundary>
        <Suspense fallback={<PortalOverviewLoading name={actor.user.name} />}>
          <PortalOverview db={getDb()} actor={actor} />
        </Suspense>
      </PortalOverviewErrorBoundary>
    </PortalShell>;
  }
  if (area === "scheduler" && screen.length === 1) {
    const actor = await requirePeerAdviserPage();
    const query = await searchParams;
    const isManage = query.manage === "1";
    const mode = isManage ? "manage" : "sheet";
    const requestId = typeof query.request === "string" ? query.request : undefined;
    return <PortalShell area="scheduler" preview={false} showTasks showAdministration={actor.isAdministrator}>
      <SchedulerErrorBoundary key={mode} mode={mode}>
        <Suspense fallback={<SchedulerLoading mode={mode} />}>
          {isManage ? <RequestManager query={query} /> : <SheetLoader actor={actor} requestId={requestId} />}
        </Suspense>
      </SchedulerErrorBoundary>
    </PortalShell>;
  }
  if (area === "tasks" && screen.length <= 2) {
    const actor = await requirePeerAdviserPage();
    const db = getDb();

    if (!itemId) return <PortalShell area="tasks" preview={false} showTasks showAdministration={actor.isAdministrator}>
      <TasksProjectsErrorBoundary>
        <Suspense fallback={<TasksLoading />}><ProjectsContent db={db} actor={actor} /></Suspense>
      </TasksProjectsErrorBoundary>
    </PortalShell>;

    const context = await boardContext(db, actor, itemId).catch((error: unknown) => {
      console.error("Could not check Board access", error);
      return undefined;
    });
    if (context === null) notFound();
    return <PortalShell area="tasks" preview={false} showTasks showAdministration={actor.isAdministrator}>
      {context ? <Suspense fallback={<TasksLoading boardName={context.board.name} />}>
        <BoardContent db={db} actor={actor} context={context} />
      </Suspense> : <TasksLoadError board />}
    </PortalShell>;
  }

  if (process.env.NODE_ENV === "development") {
    if (area === "preview" && screen.length === 1) return <AdviserDesk area="home" />;
    if (area === "tasks-preview" && screen.length <= 2) {
      if (itemId && !["peer-advisers", "officers", "student-assistants"].includes(itemId)) notFound();
      const { view, task, role } = await searchParams;
      return <AdviserDesk area="tasks" tasksPrototype={{
        boardId: itemId,
        view: view === "focus" ? "focus" : "board",
        taskId: typeof task === "string" ? task : undefined,
        role: role === "assistant" || role === "administrator" ? role : "peer",
      }} />;
    }
    if (area === "profile" && screen.length === 1) return <AdviserDesk area="profile" profileEditor={await readCurrentProfileEditor()} />;
    if (area === "scheduler-preview" && screen.length === 1) {
      const { request } = await searchParams;
      return <AdviserDesk area="scheduler" requestId={typeof request === "string" ? request : undefined} />;
    }
  }
  notFound();
}
