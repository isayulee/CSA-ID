import Link from "next/link";
import deskStyles from "./adviser-desk.module.css";
import styles from "./scheduler.module.css";

export type SchedulerMode = "sheet" | "manage";

export function SchedulerHeader({ mode }: { mode: SchedulerMode }) {
  return (
    <header className={`${deskStyles.libraryHeading} ${styles.header}`}>
      <div className={deskStyles.heading}>
        <h1>Scheduler</h1>
        <p>
          {mode === "sheet"
            ? "View Advising Request sheets and check Peer Adviser Availability."
            : "Claim Advising Requests, plan sessions, and assign Peer Advisers."}
        </p>
      </div>
      <nav className={styles.viewSwitch} aria-label="Scheduler views">
        <Link href="/portal/scheduler" aria-current={mode === "sheet" ? "page" : undefined}>
          Schedule sheets
        </Link>
        <Link href="/portal/scheduler?manage=1" aria-current={mode === "manage" ? "page" : undefined}>
          Manage Advising Requests
        </Link>
      </nav>
    </header>
  );
}
