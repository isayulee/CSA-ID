import { PortalShell } from "@/components/portal/portal-shell";
import { TasksBoard, TasksProjects } from "@/components/portal/tasks";
import { getDb } from "@/lib/db";
import { requirePeerAdviserPage } from "@/lib/portal/access";
import { listProjects, loadBoard } from "@/lib/portal/tasks";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Scheduler, SchedulerLoading } from "@/components/portal/scheduler";
import { SchedulerErrorBoundary } from "@/components/portal/scheduler-error";
import { loadScheduler } from "@/lib/portal/scheduler";
import { AdviserDesk } from "@/components/portal/adviser-desk";
import { readCurrentProfileEditor } from "@/lib/profile-editor-data";

const robots = { index: false, follow: false };

export async function generateMetadata({ params }: Pick<PortalPageProps, "params">) {
  const { screen = [] } = await params;
  return { title: screen[0] === "scheduler" ? "Scheduler" : "Adviser Desk", robots };
}

type PortalPageProps = {
  params: Promise<{ screen?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

type Query = Awaited<PortalPageProps["searchParams"]>;

async function LiveScheduler({ query }: { query: Query }) {
  return <Scheduler data={await loadScheduler(query)} />;
}

export default async function PortalPage({ params, searchParams }: PortalPageProps) {
  const { screen = [] } = await params;
  const [area, itemId, action] = screen;
  if (area === "tasks" && screen.length <= 2) {
    const actor = await requirePeerAdviserPage();
    const db = getDb();

    if (!itemId) {
      return <PortalShell area="tasks" preview={false} livePortal>
        <TasksProjects projects={await listProjects(db, actor)} />
      </PortalShell>;
    }

    const board = await loadBoard(db, actor, itemId);
    if (!board) notFound();
    return <PortalShell area="tasks" preview={false} livePortal>
      <TasksBoard data={board} viewerId={actor.user.id} />
    </PortalShell>;
  }

  if (area === "scheduler" && screen.length === 1) {
    await requirePeerAdviserPage();
    const query = await searchParams;
    // A new filter shows the loading state; opening a request keeps the list on screen while it loads.
    const filters = Object.entries(query).filter(([key]) => key !== "request");
    return <PortalShell area="scheduler" preview={false} livePortal>
      <SchedulerErrorBoundary>
        <Suspense key={JSON.stringify(filters)} fallback={<SchedulerLoading />}>
          <LiveScheduler query={query} />
        </Suspense>
      </SchedulerErrorBoundary>
    </PortalShell>;
  }

  if (process.env.NODE_ENV !== "development") notFound();
  if (!area) return <AdviserDesk area="home" />;
  if (area === "kits" && screen.length <= 3 && (!action || (action === "edit" && itemId !== "new"))) {
    return <AdviserDesk area="kits" kitId={itemId} editKit={action === "edit" || itemId === "new"} />;
  }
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
  if (screen.length !== 1) notFound();
  if (area === "profile") return <AdviserDesk area="profile" profileEditor={await readCurrentProfileEditor()} />;
  if (area === "directory" || area === "me") return <AdviserDesk area={area} />;
  notFound();
}
