"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import type { PeerAdviserApprovals as Approvals } from "@/lib/portal/peer-advisers";
import styles from "./admin.module.css";

type UnapprovedUser = Approvals["unapprovedUsers"][number];
type ApprovedPeerAdviser = Approvals["advisers"][number];
type Course = Approvals["courses"][number];

const FAILED = "The change could not be saved. Try again.";

type AdminAction = `peer-advisers/${"approve" | "revoke" | "campus" | "officer" | "student-assistant"}` | `courses/${"update" | "merge" | "delete"}` | "campuses";

/** Posts one Administrator action; throws with the server's message when it fails. */
async function post(action: AdminAction, body: object) {
  let response: Response;
  try {
    response = await fetch(`/api/admin/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("The change could not be saved. Check your connection and try again.");
  }
  if (response.ok) return;
  const result = await response.json().catch(() => ({})) as { error?: string };
  throw new Error(result.error || FAILED);
}

function Heading() {
  return <header className={styles.heading}>
    <h1>Peer Adviser approvals</h1>
    <p>Approve Peer Advisers, manage Campus and Officer positions, and keep the Campus and Course lists tidy. Every change is recorded in the audit log.</p>
  </header>;
}

/** Shown while the approvals screen loads; the heading stays put so the page does not jump. */
export function PeerAdviserApprovalsLoading() {
  return <div className={styles.page}>
    <Heading />
    <p role="status" className={styles.loadingStatus}>Loading Peer Adviser approvals…</p>
    <div className={styles.skeletonList} aria-hidden="true">
      <div className={styles.skeletonCard}>
        <span className={styles.skeletonHeading} />
        <span className={styles.skeletonLine} />
        <span className={styles.skeletonControl} />
      </div>
      <div className={styles.skeletonCard}>
        <span className={styles.skeletonHeading} />
        <span className={styles.skeletonLine} />
        <span className={styles.skeletonControl} />
      </div>
    </div>
  </div>;
}

export function PeerAdviserApprovals({ approvals }: { approvals: Approvals | null }) {
  const router = useRouter();
  const submitting = useRef(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<{ text: string; failed: boolean } | null>(null);
  const [fieldError, setFieldError] = useState<{ key: string; message: string } | null>(null);
  const [removingAssistant, setRemovingAssistant] = useState<string | null>(null);
  const [merge, setMerge] = useState({ from: "", into: "" });

  if (approvals === null) {
    return <div className={styles.page}>
      <Heading />
      <div className={styles.errorPanel}>
        <p role="alert">Could not load Peer Adviser approvals. Try again in a moment.</p>
        <button type="button" className={styles.secondary} onClick={() => router.refresh()}>Try again</button>
      </div>
    </div>;
  }

  const { unapprovedUsers, advisers, campuses, courses } = approvals;
  // A choice whose Course is gone after a refresh falls back to "Choose", never to whichever Course is listed first.
  const listed = (code: string) => (courses.some((course) => course.code === code) ? code : "");
  const mergeFrom = listed(merge.from);
  const mergeInto = listed(merge.into);

  async function submit(key: string, run: () => Promise<string>) {
    if (submitting.current) return;
    submitting.current = true;
    setActiveKey(key);
    setFieldError(null);
    setOutcome(null);
    try {
      setOutcome({ text: await run(), failed: false });
    } catch (failure) {
      setOutcome({ text: failure instanceof Error ? failure.message : FAILED, failed: true });
    } finally {
      submitting.current = false;
      setActiveKey(null);
      router.refresh();
    }
  }

  function approve(event: FormEvent<HTMLFormElement>, person: UnapprovedUser) {
    event.preventDefault();
    const campusId = String(new FormData(event.currentTarget).get("campus"));
    void submit(`approve:${person.id}`, async () => {
      await post("peer-advisers/approve", { userId: person.id, campusId });
      return `Approved ${person.name} as a Peer Adviser.`;
    });
  }

  function update(event: FormEvent<HTMLFormElement>, adviser: ApprovedPeerAdviser) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    setOutcome(null);
    setFieldError(null);
    if (action === "remove-assistant") {
      const reason = String(fields.get("assistantReason") ?? "").trim();
      if (!reason) {
        setFieldError({ key: `remove-assistant:${adviser.id}`, message: "Give a reason before removing Student Assistant access." });
        return;
      }
      void submit(`adviser:${adviser.id}`, async () => {
        await post("peer-advisers/student-assistant", { userId: adviser.id, studentAssistant: false, reason });
        setRemovingAssistant(null);
        return `Removed Student Assistant access for ${adviser.name}.`;
      });
      return;
    }
    if (action === "revoke") {
      const reason = String(fields.get("reason") ?? "").trim();
      if (!reason) {
        setFieldError({ key: `revoke:${adviser.id}`, message: "Give a reason before revoking approval." });
        return;
      }
      void submit(`adviser:${adviser.id}`, async () => {
        await post("peer-advisers/revoke", { userId: adviser.id, reason });
        return `Revoked approval for ${adviser.name}.`;
      });
      return;
    }

    const campusId = String(fields.get("campus"));
    const position = String(fields.get("position") ?? "").trim();
    const order = position ? Number(fields.get("order")) : null;
    if (order !== null && (!Number.isInteger(order) || order < 1 || order > 99)) {
      setFieldError({ key: `order:${adviser.id}`, message: "Enter a Directory order from 1 to 99 for an Officer." });
      return;
    }
    const officerPosition = position || null;
    const campusChanged = campusId !== adviser.campusId;
    const officerChanged = officerPosition !== adviser.officerPosition || order !== adviser.officerOrder;
    if (!campusChanged && !officerChanged) {
      setOutcome({ text: `No changes to save for ${adviser.name}.`, failed: false });
      return;
    }
    void submit(`adviser:${adviser.id}`, async () => {
      if (campusChanged) await post("peer-advisers/campus", { userId: adviser.id, campusId });
      if (officerChanged) {
        try {
          await post("peer-advisers/officer", { userId: adviser.id, officerPosition, officerOrder: order });
        } catch (failure) {
          // The Campus change before it is already saved; say so instead of implying nothing was.
          if (campusChanged && failure instanceof Error) throw new Error(`Campus saved, but the Officer position was not: ${failure.message}`);
          throw failure;
        }
      }
      return `Saved changes for ${adviser.name}.`;
    });
  }

  function addCampus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const id = String(fields.get("id") ?? "").trim();
    const name = String(fields.get("name") ?? "").trim();
    void submit("campus:add", async () => {
      await post("campuses", { id, name });
      form.reset();
      return `Added the Campus ${name}.`;
    });
  }

  function updateCourse(event: FormEvent<HTMLFormElement>, course: Course) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    // The same normalization the server applies, so "math 146" counts as no change to MATH146.
    const newCode = String(fields.get("code") ?? "").replace(/\s+/g, "").toUpperCase();
    const title = String(fields.get("title") ?? "").trim();
    if (newCode === course.code && title === course.title) {
      setFieldError(null);
      setOutcome({ text: `No changes to save for ${course.code}.`, failed: false });
      return;
    }
    void submit(`course:${course.code}`, async () => {
      await post("courses/update", { code: course.code, newCode, title });
      return newCode === course.code ? `Saved changes to ${course.code}.` : `Renamed ${course.code} to ${newCode}.`;
    });
  }

  function deleteCourse(event: FormEvent<HTMLFormElement>, course: Course) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
    if (!reason) {
      setOutcome(null);
      setFieldError({ key: `delete:${course.code}`, message: `Give a reason before deleting ${course.code}.` });
      return;
    }
    void submit(`course:delete:${course.code}`, async () => {
      await post("courses/delete", { code: course.code, reason });
      return `Deleted ${course.code}.`;
    });
  }

  function mergeCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const reason = String(new FormData(form).get("reason") ?? "").trim();
    const fail = (message: string) => {
      setOutcome(null);
      setFieldError({ key: "merge", message });
    };
    if (!mergeFrom || !mergeInto) return fail("Choose the duplicate Course and the Course to keep.");
    if (mergeFrom === mergeInto) return fail("Choose two different Courses.");
    if (!reason) return fail(`Give a reason before merging ${mergeFrom}.`);
    void submit("course:merge", async () => {
      await post("courses/merge", { code: mergeFrom, into: mergeInto, reason });
      form.reset();
      setMerge({ from: "", into: "" });
      return `Merged ${mergeFrom} into ${mergeInto}.`;
    });
  }

  function campusField(initialCampus?: string) {
    return <label className={styles.field}>Campus
      <select name="campus" defaultValue={initialCampus} required>
        {campuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}
      </select>
    </label>;
  }

  return <div className={styles.page}>
    <Heading />
    {/* Sticky, so the result stays in view after acting on a form further down the list. */}
    <div className={styles.stickyStatus}>
      <p role="status" className={styles.statusBanner}>{activeKey !== null ? "Saving changes…" : outcome && !outcome.failed ? outcome.text : ""}</p>
      <p role="alert" className={styles.alertBanner}>{outcome?.failed ? outcome.text : ""}</p>
    </div>
    {campuses.length === 0 && <p className={styles.callout}>Add a Campus before approving Peer Advisers.</p>}

    <section className={styles.section} aria-labelledby="awaiting-heading">
      <div className={styles.sectionHeader}>
        <h2 id="awaiting-heading">Awaiting approval</h2>
        <span className={styles.count}>{unapprovedUsers.length} awaiting</span>
      </div>
      {unapprovedUsers.length === 0
        ? <div className={styles.emptyPanel}><p>No Users awaiting approval.</p></div>
        : <div className={styles.stack}>
          {unapprovedUsers.map((person) => <form className={styles.panel} key={person.id} onSubmit={(event) => approve(event, person)}>
            <fieldset className={styles.fieldset} disabled={activeKey === `approve:${person.id}`}>
              <legend>{person.name} <small>{person.email}</small></legend>
              <div className={styles.inlineForm}>
                {campusField()}
                <button className={styles.button} disabled={campuses.length === 0}>Approve {person.name}</button>
              </div>
            </fieldset>
          </form>)}
        </div>}
    </section>

    <section className={styles.section} aria-labelledby="approved-heading">
      <div className={styles.sectionHeader}>
        <h2 id="approved-heading">Approved Peer Advisers</h2>
        <span className={styles.count}>{advisers.length} approved</span>
      </div>
      {advisers.length === 0
        ? <div className={styles.emptyPanel}><p>No approved Peer Advisers.</p></div>
        : <div className={styles.stack}>
          {advisers.map((adviser) => <form key={adviser.id} className={styles.panel} onSubmit={(event) => update(event, adviser)}>
            <fieldset className={styles.fieldset} disabled={activeKey === `adviser:${adviser.id}`}>
              <legend>{adviser.name} <small>{adviser.email}</small></legend>
              <div className={styles.formGrid}>
                {campusField(adviser.campusId)}
                <label className={styles.field}>Officer position<input name="position" defaultValue={adviser.officerPosition ?? ""} maxLength={64} /></label>
                <label className={styles.field}>Directory order<input name="order" type="number" min={1} max={99} defaultValue={adviser.officerOrder ?? ""} /></label>
              </div>
              {fieldError?.key === `order:${adviser.id}` && <p role="alert" className={styles.fieldAlert}>{fieldError.message}</p>}
              <div className={styles.actions}>
                <button className={styles.button} value="save" disabled={campuses.length === 0}>Save changes</button>
              </div>
              <div className={styles.stack}>
                <div className={styles.actions}>
                  <button type="button" role="switch" aria-checked={adviser.studentAssistant}
                    aria-label={`Student Assistant for ${adviser.name}`}
                    className={`${styles.secondary} ${styles.switchButton}`}
                    onClick={() => {
                      setFieldError(null);
                      if (adviser.studentAssistant) { setRemovingAssistant(adviser.id); return; }
                      void submit(`adviser:${adviser.id}`, async () => {
                        await post("peer-advisers/student-assistant", { userId: adviser.id, studentAssistant: true });
                        return `Granted Student Assistant access to ${adviser.name}.`;
                      });
                    }}>Student Assistant <strong>{adviser.studentAssistant ? "On" : "Off"}</strong></button>
                </div>
                {removingAssistant === adviser.id && <div className={styles.stack}>
                  <label className={styles.field}>Reason for removing Student Assistant access
                    <input name="assistantReason" maxLength={1000} />
                  </label>
                  {fieldError?.key === `remove-assistant:${adviser.id}` && <p role="alert" className={styles.fieldAlert}>{fieldError.message}</p>}
                  <div className={styles.actions}>
                    <button className={styles.button} value="remove-assistant" formNoValidate>Remove Student Assistant access</button>
                    <button type="button" className={styles.secondary} onClick={() => { setFieldError(null); setRemovingAssistant(null); }}>Cancel</button>
                  </div>
                </div>}
              </div>
              <details className={styles.disclosure}>
                <summary>Revoke approval</summary>
                <div className={styles.disclosureBody}>
                  <p id={`revoke-${adviser.id}`}>Revoking gives back {adviser.name}&apos;s pending and rescheduled Advising Requests, removes their courses taught and Availability, and takes them off every Project and Task.</p>
                  <label className={styles.field}>Reason for revocation<input name="reason" maxLength={1000} /></label>
                  {fieldError?.key === `revoke:${adviser.id}` && <p role="alert" className={styles.fieldAlert}>{fieldError.message}</p>}
                  <div className={styles.actions}>
                    <button className={styles.secondary} value="revoke" formNoValidate aria-describedby={`revoke-${adviser.id}`}>Revoke approval for {adviser.name}</button>
                  </div>
                </div>
              </details>
            </fieldset>
          </form>)}
        </div>}
    </section>

    <section className={styles.section} aria-labelledby="campuses-heading">
      <div className={styles.sectionHeader}>
        <h2 id="campuses-heading">Campuses</h2>
        <span className={styles.count}>{campuses.length} {campuses.length === 1 ? "Campus" : "Campuses"}</span>
      </div>
      {campuses.length > 0 && <ul className={styles.campusList}>{campuses.map((campus) => <li key={campus.id}>{campus.name} <small>{campus.id}</small></li>)}</ul>}
      <form className={styles.panel} onSubmit={addCampus}>
        <fieldset className={styles.fieldset} disabled={activeKey === "campus:add"}>
          <legend>Add a Campus</legend>
          <div className={styles.formGrid}>
            <label className={styles.field}>Campus name<input name="name" required maxLength={64} /></label>
            <label className={styles.field}>Campus ID<input name="id" required pattern="[a-z0-9\-]{2,32}" maxLength={32} aria-describedby="campus-id-hint" /></label>
          </div>
          <p id="campus-id-hint" className={styles.hint}>2 to 32 lowercase letters, digits and hyphens, like makati. It can&apos;t be changed later.</p>
          <div className={styles.actions}><button className={styles.button}>Add Campus</button></div>
        </fieldset>
      </form>
    </section>

    <section className={styles.section} aria-labelledby="courses-heading">
      <div className={styles.sectionHeader}>
        <h2 id="courses-heading">Courses</h2>
        <span className={styles.count}>{courses.length} {courses.length === 1 ? "Course" : "Courses"}</span>
      </div>
      {courses.length === 0 && <div className={styles.emptyPanel}><p>No Courses yet. Peer Advisers add Courses from Settings.</p></div>}
      {courses.length > 1 && <form className={styles.panel} onSubmit={mergeCourse} noValidate>
        <fieldset className={styles.fieldset} disabled={activeKey === "course:merge"}>
          <legend>Merge a duplicate Course</legend>
          <p id="merge-hint" className={styles.hint}>Merging moves the duplicate&apos;s Peer Advisers, Teaching Kits and Advising Requests to the Course you keep, then removes the duplicate.</p>
          <div className={styles.formGrid}>
            <label className={styles.field}>Duplicate Course<select value={mergeFrom} onChange={(event) => {
              setFieldError((current) => (current?.key === "merge" ? null : current));
              setMerge({ ...merge, from: event.target.value });
            }}>
              <option value="" disabled>Choose a Course</option>
              {courses.map((course) => <option key={course.code} value={course.code}>{course.code}: {course.title}</option>)}
            </select></label>
            <label className={styles.field}>Course to keep<select value={mergeInto} onChange={(event) => {
              setFieldError((current) => (current?.key === "merge" ? null : current));
              setMerge({ ...merge, into: event.target.value });
            }}>
              <option value="" disabled>Choose a Course</option>
              {courses.map((course) => <option key={course.code} value={course.code} disabled={course.code === mergeFrom}>{course.code}: {course.title}</option>)}
            </select></label>
          </div>
          <label className={styles.field}>Reason for merging<input name="reason" maxLength={1000} /></label>
          {fieldError?.key === "merge" && <p role="alert" className={styles.fieldAlert}>{fieldError.message}</p>}
          <div className={styles.actions}><button className={styles.secondary} aria-describedby="merge-hint">{mergeFrom && mergeInto ? `Merge ${mergeFrom} into ${mergeInto}` : "Merge Courses"}</button></div>
        </fieldset>
      </form>}
      {courses.length > 0 && <div className={styles.stack}>
        {courses.map((course) => <section key={course.code} className={styles.panel} aria-label={`${course.code} ${course.title}`}>
          <form onSubmit={(event) => updateCourse(event, course)}>
            <fieldset className={styles.fieldset} disabled={activeKey === `course:${course.code}`}>
              <legend>{course.code} <small>{course.title}</small></legend>
              <div className={styles.formGrid}>
                <label className={styles.field}>Course code<input name="code" defaultValue={course.code} required maxLength={64} /></label>
                <label className={styles.field}>Course title<input name="title" defaultValue={course.title} required maxLength={128} /></label>
              </div>
              <div className={styles.actions}><button className={styles.button}>Save {course.code}</button></div>
            </fieldset>
          </form>
          <details className={styles.disclosure}>
            <summary>Delete {course.code}</summary>
            <div className={styles.disclosureBody}>
              <form onSubmit={(event) => deleteCourse(event, course)} noValidate>
                <fieldset className={styles.fieldset} disabled={activeKey === `course:delete:${course.code}`}>
                  <p id={`delete-${course.code}`}>Only a Course nothing uses can be deleted. Merge a Course that is in use instead.</p>
                  <label className={styles.field}>Reason for deleting {course.code}<input name="reason" maxLength={1000} /></label>
                  {fieldError?.key === `delete:${course.code}` && <p role="alert" className={styles.fieldAlert}>{fieldError.message}</p>}
                  <div className={styles.actions}><button className={styles.secondary} aria-describedby={`delete-${course.code}`}>Delete {course.code}</button></div>
                </fieldset>
              </form>
            </div>
          </details>
        </section>)}
      </div>}
    </section>
  </div>;
}
