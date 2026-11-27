"use client";

// Throwaway prototype: compare a visual overview and a denser ledger on the existing Portal routes.
import { useInView, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { DashboardEditor, type DashboardData } from "@/components/dashboard-editor";
import { PrototypeSwitcher } from "@/components/prototype-switcher";
import { AdviserDeskAvailability } from "./adviser-desk-availability";
import { academicTerm, campuses, courses, getSeed, peerId, statuses, weekdays, type Adviser, type AdvisingRequest, type Kit } from "./model";
import styles from "./adviser-desk-prototype.module.css";

const deskVariants = [
  { id: "desk", label: "Overview" },
  { id: "ledger", label: "Ledger" },
] as const;

const easeOutExpo = [0.16, 1, 0.3, 1] as const;

const screens = [
  { id: "home", label: "Home", href: "/portal", icon: "home" },
  { id: "scheduler", label: "Scheduler", href: "/portal/scheduler", icon: "calendar" },
  { id: "kits", label: "Teaching Kits", href: "/portal/kits", icon: "book" },
  { id: "directory", label: "Directory", href: "/portal/directory", icon: "people" },
  { id: "me", label: "Settings", href: "/portal/me", icon: "settings" },
  { id: "profile", label: "Profile", href: "/portal/profile", icon: "profile" },
] as const;

type Area = (typeof screens)[number]["id"];
type Variant = "desk" | "ledger";
type PrototypeState = { adviser: Adviser; photo: string | null; dark: boolean };
const sample = getSeed();
const initialState: PrototypeState = { adviser: sample.advisers[0], photo: null, dark: false };
const subscribers = new Set<() => void>();
let prototypeState = initialState;
const subscribe = (listener: () => void) => {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
};
const getState = () => prototypeState;
const getInitialState = () => initialState;

function updateState(patch: Partial<PrototypeState>) {
  prototypeState = { ...prototypeState, ...patch };
  subscribers.forEach((listener) => listener());
}

const icons = {
  home: "m3 10 9-7 9 7v10H3z M9 20v-6h6v6",
  calendar: "M4 6h16v14H4z M8 3v6m8-6v6M4 11h16m-12 4h3m2 0h3",
  book: "M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1v14",
  people: "M4 20v-2a4 4 0 0 1 4-4h3a4 4 0 0 1 4 4v2M16 14a4 4 0 0 1 4 4v2M13 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm3-3a3.5 3.5 0 0 1 0 7",
  settings: "M4 7h16M4 17h16M8 4v6m8 4v6",
  profile: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM7 17a6 6 0 0 1 10 0",
  moon: "M20.6 14A8.5 8.5 0 0 1 10 3.4 8.5 8.5 0 1 0 20.6 14Z",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  back: "M20 12H5m6-6-6 6 6 6",
  close: "m6 6 12 12M18 6 6 18",
  expand: "M14 4h6v6m0-6-6 6M10 20H4v-6m0 6 6-6",
  file: "M6 3h8l4 4v14H6z M14 3v5h4M9 12h6m-6 4h6",
} as const;

function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

function useMotionActive(ref: React.RefObject<HTMLElement | null>) {
  const inView = useInView(ref, { amount: 0.01 });
  const prefersReducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const sync = () => setVisible(document.visibilityState === "visible");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  return inView && visible && !prefersReducedMotion;
}

const tileOffsets = [
  { x: -2.5, y: -2.5 },
  { x: 2.5, y: -2.5 },
  { x: -2.5, y: 2.5 },
  { x: 2.5, y: 2.5 },
] as const;

function Mark({ animated = false, index = 0 }: { animated?: boolean; index?: number }) {
  const baseRotate = index % 2 === 1 ? 90 : 0;

  return (
    <m.span
      className={styles.mark}
      aria-hidden="true"
      initial={false}
      animate={
        animated
          ? {
              rotate: [baseRotate, baseRotate + 90, baseRotate + 90, baseRotate],
              x: [0, index % 2 === 0 ? 4 : -4, 0],
              y: [0, index % 3 === 0 ? -4 : 4, 0],
            }
          : { rotate: baseRotate, x: 0, y: 0 }
      }
      transition={
        animated
          ? {
              duration: 2.6,
              delay: index * 0.08,
              ease: easeOutExpo,
            }
          : { duration: 0.25 }
      }
    >
      {tileOffsets.map((offset, tileIndex) => (
        <m.i
          key={tileIndex}
          initial={false}
          animate={
            animated
              ? {
                  x: [0, offset.x, 0],
                  y: [0, offset.y, 0],
                  scale: [1, tileIndex === 1 || tileIndex === 2 ? 0.84 : 0.92, 1],
                }
              : { x: 0, y: 0, scale: 1 }
          }
          transition={
            animated
              ? {
                  duration: 2.4,
                  delay: index * 0.08 + tileIndex * 0.09,
                  ease: easeOutExpo,
                }
              : { duration: 0.2 }
          }
        />
      ))}
    </m.span>
  );
}

function SidebarPattern() {
  const ref = useRef<HTMLDivElement>(null);
  const active = useMotionActive(ref);

  return (
    <div ref={ref} className={styles.sidePattern} aria-hidden="true">
      {Array.from({ length: 8 }, (_, index) => (
        <Mark key={index} animated={active} index={index} />
      ))}
    </div>
  );
}

function GreetingPattern({ variant }: { variant: Variant }) {
  const ref = useRef<HTMLDivElement>(null);
  const active = useMotionActive(ref);

  return (
    <div ref={ref} className={styles.greetingPattern} aria-hidden="true">
      {[0, 1, 2, 3].map((index) => (
        <m.i
          key={index}
          initial={false}
          animate={
            active
              ? {
                  y: [0, index % 2 === 0 ? -5 : 5, 0],
                  rotate: [45, index % 2 === 0 ? 50 : 40, 45],
                  scale: [1, variant === "desk" ? 1.04 : 0.96, 1],
                }
              : { y: 0, rotate: 45, scale: 1 }
          }
          transition={
            active
              ? {
                  duration: 2.8,
                  delay: index * 0.1,
                  ease: easeOutExpo,
                }
              : { duration: 0.25 }
          }
        />
      ))}
    </div>
  );
}

function ManilaClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const refresh = () => setNow(new Date());
    refresh();
    const timer = window.setInterval(refresh, 15_000);
    return () => window.clearInterval(timer);
  }, []);
  if (!now) return <time className={styles.clock}>Manila time</time>;
  const date = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric" }).format(now);
  const time = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }).format(now);
  return <time className={styles.clock} dateTime={now.toISOString()}>{date} <span aria-hidden="true">·</span> {time} PHT</time>;
}

function QuickPreview({ title, close, children, action }: {
  title: string; close: () => void; children: ReactNode; action?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
  }, []);
  return <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId} onClose={close}>
    <m.div
      initial={{ opacity: 0.85, scale: 0.98, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.22, ease: easeOutExpo }}
    >
      <header className={styles.dialogBar}>
        <h2 id={titleId}>{title}</h2>
        <div>{action}<button type="button" className={styles.iconButton} aria-label="Close preview" onClick={() => ref.current?.close()}><Icon name="close" /></button></div>
      </header>
      <div className={styles.dialogBody}>{children}</div>
    </m.div>
  </dialog>;
}

function KitList({ kits, open }: { kits: readonly Kit[]; open: (kit: Kit) => void }) {
  return kits.length ? <ul className={styles.kitList}>{kits.map((kit) =>
    <li key={kit.id}><button type="button" onClick={() => open(kit)} aria-haspopup="dialog">
      <span className={styles.kitIcon}><Icon name="book" /></span>
      <span className={styles.kitTitle}><strong>{kit.title}</strong><small>{kit.course} · {academicTerm(kit.year, kit.term)}</small></span>
      <Icon name="arrow" />
    </button></li>
  )}</ul> : <p className={styles.empty}>No Teaching Kits match.</p>;
}

function KitContents({ kit, full }: { kit: Kit; full?: boolean }) {
  return <div className={styles.kitContents}>
    <p className={styles.metadata}>{kit.course} · {academicTerm(kit.year, kit.term)}</p>
    <h3>{full ? "Resources" : "Recent resources"}</h3>
    <details className={styles.resource} open>
      <summary><Icon name="file" /> Teaching notes</summary>
      <p>{kit.body || "No teaching notes in this kit."}</p>
    </details>
    {kit.link && <a href={kit.link} className={styles.resource}>Open teaching material <Icon name="arrow" /></a>}
    {kit.pdf && <p className={styles.resource}><Icon name="file" /> {kit.pdf}</p>}
  </div>;
}

function Library({ variant, kitId, open }: { variant: Variant; kitId?: string; open: (kit: Kit) => void }) {
  const [query, setQuery] = useState("");
  const [course, setCourse] = useState("");
  const [term, setTerm] = useState("");
  if (kitId) {
    const kit = sample.kits.find((item) => item.id === kitId);
    return <>
      <Link className={styles.back} href={`/portal/kits?variant=${variant}`}><Icon name="back" /> All Teaching Kits</Link>
      <h1>{kit?.title ?? "Teaching Kit unavailable"}</h1>
      {kit && <section className={styles.panel}><KitContents kit={kit} full /></section>}
    </>;
  }
  const terms = [...new Set(sample.kits.map((kit) => academicTerm(kit.year, kit.term)))];
  const visibleKits = sample.kits.filter((kit) => (!course || kit.course === course) && (!term || term === academicTerm(kit.year, kit.term))
    && `${kit.course} ${kit.title}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <div className={styles.heading}><h1>Teaching Kits</h1><p>Browse approved materials by title or Course.</p></div>
    <div className={`${styles.filters} ${styles.libraryFilters}`}>
      <label>Search Teaching Kits<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Title or Course code" /></label>
      <label>Course<select value={course} onChange={(event) => setCourse(event.target.value)}><option value="">All Courses</option>{courses.map(({ code }) => <option key={code}>{code}</option>)}</select></label>
      <label>Academic Term<select value={term} onChange={(event) => setTerm(event.target.value)}><option value="">All terms</option>{terms.map((item) => <option key={item}>{item}</option>)}</select></label>
    </div>
    <KitList kits={visibleKits} open={open} />
  </>;
}

function Home({ adviser, variant, openKit }: { adviser: Adviser; variant: Variant; openKit: (kit: Kit) => void }) {
  const kits = sample.kits.filter((kit) => adviser.courses.includes(kit.course));
  const sheets = <Link href={`/portal/scheduler?variant=${variant}`} className={styles.sheetLink}>
    <span className={styles.kitIcon}><Icon name="calendar" /></span>
    <span><strong>Scheduler</strong><small>Browse the schedule and find available Peer Advisers.</small></span>
    <Icon name="arrow" />
  </Link>;
  const materials = <section aria-labelledby="desk-kits">
    <div className={styles.sectionTitle}><h2 id="desk-kits">Teaching Kits for your Courses</h2><Link href={`/portal/kits?variant=${variant}`}>View all</Link></div>
    <KitList kits={kits} open={openKit} />
  </section>;

  return <div className={styles.home}>
    <header className={styles.greeting}>
      <div><ManilaClock /><h1>Hello, {adviser.name.split(" ")[0]}.</h1></div>
      <GreetingPattern variant={variant} />
    </header>
    <div key={variant} className={variant === "desk" ? styles.overview : styles.ledger}>
      {variant === "desk" ? <>{materials}{sheets}</> : <>{sheets}{materials}</>}
    </div>
  </div>;
}

function displaySlot(slot: string) {
  const [day, hour] = slot.split("-").map(Number);
  return `${weekdays[day]?.slice(0, 3)} ${String(hour).padStart(2, "0")}:00`;
}

function ReadOnlyScheduler({ advisers, requestId }: { advisers: readonly Adviser[]; requestId?: string }) {
  const initial = sample.requests.find((request) => request.id === requestId);
  const [sheet, setSheet] = useState<AdvisingRequest["sheet"]>(initial?.sheet ?? "schedule");
  const [course, setCourse] = useState("");
  const [campus, setCampus] = useState("");
  const [selected, setSelected] = useState<AdvisingRequest | undefined>(initial);
  const rows = sample.requests.filter((request) => request.sheet === sheet && (!course || course === request.course) && (!campus || campus === request.campus));
  const available = selected ? advisers.filter((adviser) => adviser.campus === selected.campus && adviser.courses.includes(selected.course))
    .map((adviser) => ({ adviser, slots: selected.slots.filter((slot) => adviser.slots.includes(slot)) }))
    .filter(({ slots }) => slots.length > 0).sort((a, b) => b.slots.length - a.slots.length || a.adviser.name.localeCompare(b.adviser.name)) : [];

  return <>
    <div className={styles.heading}><h1>Scheduler</h1><p>View the schedule sheets and check Peer Adviser Availability.</p></div>
    <div className={styles.sheetControls}>
      <div className={styles.tabs} role="group" aria-label="Schedule sheet">
        <button type="button" aria-pressed={sheet === "schedule"} onClick={() => setSheet("schedule")}>
          Sheet View
          {sheet === "schedule" && <m.span className={styles.tabUnderline} layoutId="scheduler-sheet-tab" transition={{ duration: 0.2, ease: easeOutExpo }} />}
        </button>
        <button type="button" aria-pressed={sheet === "plan-ahead"} onClick={() => setSheet("plan-ahead")}>
          Plan Ahead
          {sheet === "plan-ahead" && <m.span className={styles.tabUnderline} layoutId="scheduler-sheet-tab" transition={{ duration: 0.2, ease: easeOutExpo }} />}
        </button>
      </div>
      <span className={styles.readOnly}>Read-only</span>
    </div>
    <div className={styles.filters}>
      <label>Course<select value={course} onChange={(event) => setCourse(event.target.value)}><option value="">All Courses</option>{courses.map(({ code }) => <option key={code}>{code}</option>)}</select></label>
      <label>Campus<select value={campus} onChange={(event) => setCampus(event.target.value)}><option value="">All Campuses</option>{campuses.map((item) => <option key={item}>{item}</option>)}</select></label>
    </div>
    {rows.length ? <div className={styles.sheetTable} tabIndex={0} role="region" aria-label="Schedule sheet">
      <table><thead><tr><th scope="col">Session</th><th scope="col">Date and time</th><th scope="col">Campus</th><th scope="col">Status</th></tr></thead>
        <tbody>{rows.map((request) => <tr key={request.id}>
          <th scope="row"><button type="button" onClick={() => setSelected(request)} aria-haspopup="dialog"><span>{request.topic}<small>{request.course}</small></span><Icon name="arrow" /></button></th>
          <td>{request.date ? <time dateTime={request.date}>{request.date}{request.time ? ` · ${request.time}` : ""}</time> : "To be set"}</td>
          <td>{request.campus}</td><td>{statuses[request.status]}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p className={styles.empty}>No rows match these filters.</p>}
    {selected && <QuickPreview title="Available Peer Advisers" close={() => setSelected(undefined)}>
      <p className={styles.metadata}>{selected.course} · {selected.campus}</p>
      {available.length > 0 ? <ul className={styles.availabilityMatches}>{available.map(({ adviser, slots }) => <li key={adviser.id}><strong>{adviser.name}</strong><small>{slots.map(displaySlot).join(" · ")}</small></li>)}</ul> :
        <p>{selected.slots.length ? "No Peer Advisers have overlapping hours for this Course and Campus." : "This row has no usable time slots to compare."}</p>}
    </QuickPreview>}
  </>;
}

function Avatar({ adviser, photo, large }: { adviser: Adviser; photo: string | null; large?: boolean }) {
  const initials = adviser.name.split(/\s+/).slice(0, 2).map((name) => name[0]).join("");
  return <span aria-hidden="true" className={styles.avatar} data-large={large || undefined}
    style={photo ? { backgroundImage: `url("${photo}")` } : undefined}>{photo ? "" : initials}</span>;
}

function Directory({ advisers, photo }: { advisers: readonly Adviser[]; photo: string | null }) {
  const [selected, setSelected] = useState<Adviser>();
  const people = advisers.toSorted((a, b) => (a.order || 100) - (b.order || 100) || a.name.localeCompare(b.name));
  const slug = selected?.id === peerId ? "demo" : null;
  return <>
    <div className={styles.heading}><h1>Directory</h1><p>Find Peer Advisers by Campus and Course.</p></div>
    <ul className={styles.people}>{people.map((adviser) => <li key={adviser.id}>
      <button type="button" onClick={() => setSelected(adviser)} aria-haspopup="dialog">
        <Avatar adviser={adviser} photo={adviser.id === peerId ? photo : null} />
        <span><strong>{adviser.name}</strong><small>{adviser.position || "Peer Adviser"} · {adviser.campus}</small><small>{adviser.courses.join(" · ") || "No Courses listed"}</small></span>
        <Icon name="arrow" />
      </button>
    </li>)}</ul>
    {selected && <QuickPreview title="Profile preview" close={() => setSelected(undefined)}
      action={slug && <Link href={`/id/${slug}`} className={styles.iconButton} aria-label="Open full Published Profile"><Icon name="expand" /></Link>}>
      <div className={styles.profileHeader}>
        <Avatar adviser={selected} photo={selected.id === peerId ? photo : null} large />
        <div><h3>{selected.name}</h3><p>{selected.position || "Peer Adviser"} · {selected.campus}</p></div>
      </div>
      <h3>Courses taught</h3>
      <ul className={styles.profileCourses}>{selected.courses.map((code) => <li key={code}><strong>{code}</strong> {courses.find((course) => course.code === code)?.title}</li>)}</ul>
      {slug ? <Link className={styles.textLink} href={`/id/${slug}`}>Open Published Profile <Icon name="expand" /></Link> :
        <p className={styles.metadata}>No Published Profile is available in this preview.</p>}
    </QuickPreview>}
  </>;
}

function Settings({ adviser, photo }: { adviser: Adviser; photo: string | null }) {
  const [notice, setNotice] = useState("");
  const [photoError, setPhotoError] = useState("");
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    updateState({ adviser: { ...adviser, campus: String(form.get("campus")), courses: form.getAll("course").map(String), slots: form.getAll("slot").map(String) } });
    setNotice("Settings saved in this prototype.");
  }
  function setPhoto(file?: File) {
    setPhotoError("");
    if (file && (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setPhotoError("Choose a JPG, PNG, WebP, or GIF up to 5 MB.");
      return;
    }
    if (photo) URL.revokeObjectURL(photo);
    updateState({ photo: file ? URL.createObjectURL(file) : null });
  }
  return <>
    <div className={styles.heading}><h1>Settings</h1><p>Manage your Directory photo, Courses, and weekly Availability.</p></div>
    <div className={styles.settings}>
      <section className={styles.panel}>
        <h2>Directory photo</h2>
        <div className={styles.photoControls}>
          <Avatar adviser={adviser} photo={photo} large />
          <div><label className={styles.photoPicker}><span>{photo ? "Change photo" : "Add optional photo"}</span><input className="srOnly" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) setPhoto(file);
            event.target.value = "";
          }} /></label>
            {photo && <button type="button" className={styles.textLink} onClick={() => setPhoto()}>Remove photo</button>}
          </div>
        </div>
        {photoError && <p role="alert">{photoError}</p>}
      </section>
      <form onSubmit={save} className={styles.settings}>
        <section className={styles.panel}>
          <h2>Tutoring details</h2>
          <label>Campus<select name="campus" defaultValue={adviser.campus}>{campuses.map((campus) => <option key={campus}>{campus}</option>)}</select></label>
          <fieldset><legend>Courses taught</legend><div className={styles.checkItems}>{courses.map((course) => <label key={course.code}><input type="checkbox" name="course" value={course.code} defaultChecked={adviser.courses.includes(course.code)} /> {course.code} · {course.title}</label>)}</div></fieldset>
        </section>
        <section className={styles.panel} id="availability">
          <h2>Weekly Availability</h2><p>Monday to Saturday, 08:00–17:00 Manila time.</p>
          <AdviserDeskAvailability slots={adviser.slots} />
        </section>
        <div className={styles.save}><button type="submit" className={styles.primary}>Save settings</button><span role="status">{notice}</span></div>
      </form>
    </div>
  </>;
}

export function AdviserDeskPrototype({ area, variant, kitId, requestId, profileEditor }: {
  area: Area;
  variant: Variant;
  kitId?: string;
  requestId?: string;
  profileEditor?: DashboardData | null;
}) {
  const { adviser, photo, dark } = useSyncExternalStore(subscribe, getState, getInitialState);
  const [kit, setKit] = useState<Kit | null>(null);
  const advisers = sample.advisers.map((person) => person.id === peerId ? adviser : person);
  return <div className={styles.desk} data-theme={dark ? "dark" : "light"} data-variant={variant}>
    <a className={styles.skip} href="#adviser-desk-main">Skip to content</a>
    <aside className={styles.sidebar}>
      <Link className={styles.brand} href={`/portal?variant=${variant}`}><Mark /> <span>Adviser Desk</span></Link>
      <nav aria-label="Adviser Desk">{screens.map((screen) =>
        <Link key={screen.id} href={`${screen.href}?variant=${variant}`} aria-current={screen.id === area ? "page" : undefined}><Icon name={screen.icon} /><span>{screen.label}</span></Link>
      )}</nav>
      <SidebarPattern />
    </aside>
    <div className={styles.work}>
      <header className={styles.topBar}>
        <div className={styles.topActions}>
          <button className={styles.theme} type="button" aria-pressed={dark} aria-label="Dark mode" onClick={() => updateState({ dark: !dark })}>
            <Icon name="moon" /><span>Dark mode</span>
          </button>
          <Link href={`/portal/profile?variant=${variant}`} aria-label="Open Profile editor"><Avatar adviser={adviser} photo={photo} /></Link>
        </div>
      </header>
      <main id="adviser-desk-main" className={styles.main}>
        {area === "home" && <Home adviser={adviser} variant={variant} openKit={setKit} />}
        {area === "kits" && <Library variant={variant} kitId={kitId} open={setKit} />}
        {area === "scheduler" && <ReadOnlyScheduler key={requestId} advisers={advisers} requestId={requestId} />}
        {area === "directory" && <Directory advisers={advisers} photo={photo} />}
        {area === "me" && <Settings adviser={adviser} photo={photo} />}
        {area === "profile" && (profileEditor ? <div className={styles.profileWorkspace}>
          <DashboardEditor key={profileEditor.user.email} initial={profileEditor} />
        </div> : <>
          <div className={styles.heading}><h1>Profile</h1><p>Sign in to edit, preview, and publish a Profile.</p></div>
          <div className={styles.panel}>
            <p>Use the local development account to try the full Profile editor in Adviser Desk.</p>
            <div><a className={styles.primary} href={`/login/demo?profileVariant=${variant}`}>Sign in with local development account</a></div>
          </div>
        </>)}
      </main>
    </div>
    {kit && <QuickPreview title={kit.title} close={() => setKit(null)}
      action={<Link href={`/portal/kits/${kit.id}?variant=${variant}`} className={styles.iconButton} onClick={() => setKit(null)} aria-label="Open full Teaching Kit"><Icon name="expand" /></Link>}>
      <KitContents kit={kit} />
      <Link className={styles.textLink} href={`/portal/kits/${kit.id}?variant=${variant}`} onClick={() => setKit(null)}>Open full Teaching Kit <Icon name="expand" /></Link>
    </QuickPreview>}
    <PrototypeSwitcher variants={deskVariants} current={variant} ariaLabel="Prototype layout" />
  </div>;
}
