"use client";

import { catchError, type ErrorInfo } from "next/error";
import Link from "next/link";
import deskStyles from "./adviser-desk.module.css";
import styles from "./tasks.module.css";

export function TasksLoading({ boardName }: { boardName?: string }) {
  return <div className={styles.tasks}>
    <header className={styles.heading}>
      {boardName && <Link href="/portal/tasks">All Projects</Link>}
      <h1>{boardName ?? "Tasks"}</h1>
    </header>
    <p role="status">Loading {boardName ? "Board" : "Projects"}…</p>
    <div className={boardName ? styles.board : styles.projectList} aria-hidden="true">
      {[1, 2, 3].map((item) => <div key={item} className={boardName ? styles.column : styles.projectSkeleton} />)}
    </div>
  </div>;
}

export function TasksLoadError({ board }: { board?: boolean }) {
  return <div className={styles.tasks}>
    <header className={styles.heading}>
      {board && <Link href="/portal/tasks">All Projects</Link>}
      <h1>{board ? "Board" : "Tasks"}</h1>
    </header>
    <div className={deskStyles.panel}>
      <p role="alert">Could not load {board ? "the Board" : "your Projects"}.</p>
      <div><button type="button" className={deskStyles.primary} onClick={() => window.location.reload()}>Try again</button></div>
    </div>
  </div>;
}

function ProjectsError(_props: object, { retry }: ErrorInfo) {
  return <div className={styles.tasks}>
    <h1>Tasks</h1>
    <div className={deskStyles.panel}>
      <p role="alert">Could not load your Projects.</p>
      <div><button className={deskStyles.primary} onClick={() => retry()}>Try again</button></div>
    </div>
  </div>;
}

export const TasksProjectsErrorBoundary = catchError(ProjectsError);
