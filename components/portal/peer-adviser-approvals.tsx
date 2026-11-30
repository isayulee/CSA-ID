"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import type { PeerAdviserApprovals as Approvals } from "@/lib/portal/peer-advisers";
import styles from "./portal.module.css";

type UnapprovedUser = Approvals["unapprovedUsers"][number];
type ApprovedPeerAdviser = Approvals["advisers"][number];

const FAILED = "The change could not be saved. Try again.";

/** Posts one Administrator action; throws with the server's message when it fails. */
async function post(action: "approve" | "revoke" | "campus" | "officer", body: object) {
  let response: Response;
  try {
    response = await fetch(`/api/admin/peer-advisers/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("The change could not be saved. Check your connection and try again.");
  }
  if (response.ok) return;
  const result = await response.json().catch(() => ({})) as { error?: string };
  throw new Error(result.error || FAILED);
}

export function PeerAdviserApprovals({ unapprovedUsers, advisers, campuses }: Approvals) {
  const router = useRouter();
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function submit(run: () => Promise<string>) {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setNotice("");
    setError("");
    try {
      setNotice(await run());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : FAILED);
    } finally {
      submitting.current = false;
      setPending(false);
      router.refresh();
    }
  }

  function approve(event: FormEvent<HTMLFormElement>, person: UnapprovedUser) {
    event.preventDefault();
    const campusId = String(new FormData(event.currentTarget).get("campus"));
    void submit(async () => {
      await post("approve", { userId: person.id, campusId });
      return `Approved ${person.name} as a Peer Adviser.`;
    });
  }

  function update(event: FormEvent<HTMLFormElement>, adviser: ApprovedPeerAdviser) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const revoke = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "revoke";
    setNotice("");
    setError("");
    if (revoke) {
      const reason = String(fields.get("reason") ?? "").trim();
      if (!reason) { setError("Give a reason before revoking approval."); return; }
      void submit(async () => {
        await post("revoke", { userId: adviser.id, reason });
        return `Revoked approval for ${adviser.name}.`;
      });
      return;
    }

    const campusId = String(fields.get("campus"));
    const position = String(fields.get("position") ?? "").trim();
    const order = position ? Number(fields.get("order")) : null;
    if (order !== null && (!Number.isInteger(order) || order < 1 || order > 99)) {
      setError("Enter a Directory order from 1 to 99 for an Officer.");
      return;
    }
    const officerPosition = position || null;
    const campusChanged = campusId !== adviser.campusId;
    const officerChanged = officerPosition !== adviser.officerPosition || order !== adviser.officerOrder;
    if (!campusChanged && !officerChanged) { setNotice(`No changes to save for ${adviser.name}.`); return; }
    void submit(async () => {
      if (campusChanged) await post("campus", { userId: adviser.id, campusId });
      if (officerChanged) {
        try {
          await post("officer", { userId: adviser.id, officerPosition, officerOrder: order });
        } catch (failure) {
          // The Campus change before it is already saved; say so instead of implying nothing was.
          if (campusChanged && failure instanceof Error) throw new Error(`Campus saved, but the Officer position was not: ${failure.message}`);
          throw failure;
        }
      }
      return `Saved changes for ${adviser.name}.`;
    });
  }

  function campusField(initialCampus?: string) {
    return <label className={styles.field}>Campus
      <select name="campus" defaultValue={initialCampus} required>
        {campuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}
      </select>
    </label>;
  }

  return <>
    <header className={styles.pageHeading}><div><h1>Peer Adviser approvals</h1><p>Approve Peer Advisers and manage Campus and Officer positions. Every change is recorded in the audit log.</p></div></header>
    {/* Sticky, so the result stays in view after acting on a form further down the list. */}
    <div className={styles.actionResult}>
      <p role="status">{pending ? "Saving changes…" : notice}</p>
      <p role="alert" className={styles.error}>{error}</p>
    </div>
    {campuses.length === 0 && <p className={styles.panel}>Add a Campus before approving Peer Advisers.</p>}
    <div className={styles.stack}>
      <h2>Awaiting approval</h2>
      {unapprovedUsers.length === 0 && <p className={styles.panel}>No Users awaiting approval.</p>}
      {unapprovedUsers.map((person) => <form className={styles.panel} key={person.id} onSubmit={(event) => approve(event, person)}>
        <fieldset className={`${styles.fieldset} ${styles.flex}`} disabled={pending}>
          <legend>{person.name} <small>{person.email}</small></legend>
          {campusField()}
          <button className={styles.button} disabled={campuses.length === 0}>Approve {person.name}</button>
        </fieldset>
      </form>)}
      <h2>Approved Peer Advisers</h2>
      {advisers.length === 0 && <p className={styles.panel}>No approved Peer Advisers.</p>}
      {advisers.map((adviser) => <form key={adviser.id} className={styles.panel} onSubmit={(event) => update(event, adviser)}>
        <fieldset className={`${styles.fieldset} ${styles.stack}`} disabled={pending}>
          <legend>{adviser.name} <small>{adviser.email}</small></legend>
          <div className={styles.formGrid}>
            {campusField(adviser.campusId)}
            <label className={styles.field}>Officer position<input name="position" defaultValue={adviser.officerPosition ?? ""} maxLength={64} /></label>
            <label className={styles.field}>Directory order<input name="order" type="number" min={1} max={99} defaultValue={adviser.officerOrder ?? ""} /></label>
          </div>
          <div><button className={styles.button} value="save" disabled={campuses.length === 0}>Save changes</button></div>
          <details><summary>Revoke approval</summary><div className={styles.stack}>
            <p id={`revoke-${adviser.id}`}>Revoking gives back {adviser.name}&apos;s pending and rescheduled Advising Requests, removes their courses taught and Availability, and takes them off every Project and Task.</p>
            <label className={styles.field}>Reason for revocation<input name="reason" maxLength={1000} /></label>
            <div><button className={styles.secondary} value="revoke" formNoValidate aria-describedby={`revoke-${adviser.id}`}>Revoke approval for {adviser.name}</button></div>
          </div></details>
        </fieldset>
      </form>)}
    </div>
  </>;
}
