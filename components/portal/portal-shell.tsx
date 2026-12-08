"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { AdviserDeskMark, AdviserDeskPattern, AdviserDeskTheme, useAdviserDeskTheme } from "./adviser-desk-chrome";
import styles from "./adviser-desk.module.css";

const navigation = [
  { area: "home", href: "/portal", label: "Overview", live: true },
  { area: "scheduler", href: "/portal/scheduler", label: "Scheduler", live: true },
  { area: "tasks", href: "/portal/tasks", label: "Tasks" },
  { area: "kits", href: "/portal/kits", label: "Teaching Kits", live: true },
  { area: "directory", href: "/portal/directory", label: "Directory", live: true },
  { area: "me", href: "/portal/me", label: "Settings", live: true },
  { area: "profile", href: "/dashboard", label: "Profile" },
] as const;

const administration = [
  { area: "peer-advisers", href: "/admin/peer-advisers", label: "Peer Adviser approvals", live: true },
  { area: "kit-drafts", href: "/admin/kit-drafts", label: "Kit Draft reviews", live: true },
  { area: "reports", href: "/admin", label: "Abuse Reports", live: true },
] as const;

const icons = {
  home: "M3 10l9-7 9 7v10h-6v-6H9v6H3z",
  scheduler: "M4 6h16v14H4z M8 3v6 M16 3v6 M4 11h16 M8 15h4 M8 18h7",
  tasks: "M4 5h16M4 12h10M4 19h16m-4-8 2 2 3-4",
  kits: "M3 6h7l2 2h9v12H3z",
  directory: "M16 20H3v-2a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4z M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z M18 4a3 3 0 0 1 0 6 M18 14a4 4 0 0 1 3 4v2",
  me: "M4 6h16 M4 12h16 M4 18h16 M8 4v4 M16 10v4 M10 16v4",
  profile: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0z M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z M7 17a6 6 0 0 1 10 0",
} as const;

function Icon({ name }: { name: keyof typeof icons }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>;
}

type PortalArea = (typeof navigation)[number]["area"] | (typeof administration)[number]["area"];

export function PortalShell({ area, preview, showTasks = false, showAdministration = false, children }: {
  area: PortalArea;
  preview: boolean;
  showTasks?: boolean;
  showAdministration?: boolean;
  children: ReactNode;
}) {
  const dark = useAdviserDeskTheme();
  const isAdmin = administration.some((item) => item.area === area);
  const items = navigation.filter((item) => {
    if (item.area === "tasks") return showTasks;
    return preview || (showTasks && "live" in item) || item.area === "profile";
  });
  const adminItems = administration.filter((item) => preview || (showAdministration && "live" in item));
  const home = showTasks ? "/portal" : "/dashboard";

  return (
    <div className={styles.desk} data-theme={dark ? "dark" : "light"}>
      <a className={styles.skip} href="#portal-main">Skip to content</a>
      <aside className={styles.sidebar}>
        <Link className={styles.brand} href={home}><AdviserDeskMark /><span>Adviser Desk</span></Link>
        <nav aria-label="Adviser Desk">
          {items.map((item) => (
            <Link key={item.area} href={item.href} aria-current={area === item.area ? "page" : undefined}>
              <Icon name={item.area} /><span>{item.label}</span>
            </Link>
          ))}
        </nav>
        {adminItems.length > 0 && <nav className={styles.adminNavigation} aria-label={preview ? "Administrator preview" : "Administration"}>
          {adminItems.map((item) => <Link key={item.area} href={item.href} aria-current={area === item.area ? "page" : undefined}>{item.label}</Link>)}
        </nav>}
        <AdviserDeskPattern />
      </aside>
      <div className={styles.work}>
        <header className={styles.topBar} aria-label="Adviser Desk">
          {preview && area !== "profile"
            ? <span className={styles.previewNotice}>Local preview · {isAdmin ? "Administrator" : "Peer Adviser"}</span>
            : <span className={styles.topBarName}>Adviser Desk</span>}
          <div className={styles.topActions}>
            <AdviserDeskTheme dark={dark} />
            <Link className={styles.iconButton} href="/dashboard" aria-label="Open Profile editor"><Icon name="profile" /></Link>
          </div>
        </header>
        <main id="portal-main" tabIndex={-1} className={styles.main}>
          {area === "profile" ? <div className={styles.profileWorkspace}>{children}</div> : children}
        </main>
      </div>
    </div>
  );
}
