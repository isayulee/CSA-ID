import "server-only";

import { asc, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { kitVersions, peerAdviserCourses, teachingKits } from "@/lib/db/schema";
import type { PortalActor, PortalDb } from "@/lib/portal/access";
import { listMyTasks } from "@/lib/portal/tasks";
import { AdviserDeskGreeting } from "./adviser-desk-chrome";
import styles from "./adviser-desk.module.css";

export async function PortalOverview({ db, actor }: { db: PortalDb; actor: PortalActor }) {
  const [kits, tasks] = await Promise.all([
    db.select({ id: teachingKits.id, title: kitVersions.title, course: teachingKits.courseCode })
      .from(peerAdviserCourses)
      .innerJoin(teachingKits, eq(teachingKits.courseCode, peerAdviserCourses.courseCode))
      .innerJoin(kitVersions, eq(kitVersions.id, teachingKits.currentVersionId))
      .where(eq(peerAdviserCourses.userId, actor.user.id))
      .orderBy(desc(teachingKits.academicYear), desc(teachingKits.term), asc(teachingKits.id))
      .limit(5),
    listMyTasks(db, actor),
  ]);

  return <>
    <AdviserDeskGreeting name={actor.user.name} />
    <div className={styles.overview}>
      <section aria-labelledby="overview-kits">
        <div className={styles.sectionTitle}>
          <h2 id="overview-kits">Teaching Kits for your Courses</h2>
          <Link href="/portal/kits">View all Teaching Kits</Link>
        </div>
        {kits.length ? <ul className={styles.kitList}>
          {kits.map((kit) => <li key={kit.id}>
            <Link className={styles.overviewKitLink} href={`/portal/kits/${encodeURIComponent(kit.id)}`}>
              <strong>{kit.title}</strong>
              <small>{kit.course}</small>
            </Link>
          </li>)}
        </ul> : <p>No approved Teaching Kits for your Courses yet.</p>}
      </section>
      <section aria-labelledby="overview-tasks">
        <div className={styles.sectionTitle}>
          <h2 id="overview-tasks">My Tasks</h2>
          <Link href="/portal/tasks">Open Tasks</Link>
        </div>
        {tasks.length ? <ol className={`${styles.kitList} ${styles.overviewTasks}`}>
          {tasks.map(({ id, title, dueOn, overdue, project, board }) => <li key={id}>
            <Link className={styles.overviewKitLink} href={`/portal/tasks/${encodeURIComponent(board.id)}`}>
              <strong>{title}</strong>
              <small>{project.name} · {board.name}</small>
              <small>{dueOn ? <>
                {overdue && <span className={styles.overdue}>Overdue · </span>}
                Due <time dateTime={dueOn}>{dueOn}</time>
              </> : "No due date"}</small>
            </Link>
          </li>)}
        </ol> : <p>No open Tasks assigned to you.</p>}
      </section>
    </div>
  </>;
}
