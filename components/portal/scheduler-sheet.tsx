"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { loadScheduler } from "@/lib/portal/advising-requests";
import { statuses, weekdays } from "./model";
import { SchedulerHeader } from "./scheduler-header";
import deskStyles from "./adviser-desk.module.css";
import styles from "./scheduler.module.css";

type SheetData = Awaited<ReturnType<typeof loadScheduler>>;
type SheetRequest = SheetData["requests"][number];
type SheetName = SheetRequest["sheet"];

export type SchedulerSheetProps = SheetData & {
  requestId?: string;
  isAdministrator?: boolean;
};

type EmptySheetState =
  | { kind: "none" }
  | { kind: "filtered" }
  | { kind: "sheet"; current: SheetName; other: SheetName };

function emptySheetState(totalCount: number, hasFilters: boolean, sheet: SheetName): EmptySheetState {
  if (totalCount === 0) return { kind: "none" };
  if (hasFilters) return { kind: "filtered" };
  return { kind: "sheet", current: sheet, other: sheet === "schedule" ? "plan-ahead" : "schedule" };
}

function displaySlot(slot: string) {
  const [day, hour] = slot.split("-").map(Number);
  const dayLabel = weekdays[day]?.slice(0, 3) ?? "";
  return `${dayLabel} ${String(hour).padStart(2, "0")}:00`.trim();
}

function ArrowIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h15m-6-6 6 6-6 6" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

function AvailabilityDialog({ request, isAdministrator, onClose }: {
  request: SheetRequest;
  isAdministrator?: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }, []);

  function closeDialog() {
    const dialog = dialogRef.current;
    if (dialog?.open && typeof dialog.close === "function") {
      dialog.close();
    } else {
      onClose();
    }
  }

  const metadata = [
    request.course,
    request.campus,
    statuses[request.status],
    request.date ? `${request.date}${request.time ? ` · ${request.time}` : ""}` : "",
  ].filter(Boolean).join(" · ");

  return (
    <dialog
      ref={dialogRef}
      className={deskStyles.dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeDialog();
      }}
    >
      <header className={deskStyles.dialogBar}>
        <h2 id={titleId}>Available Peer Advisers</h2>
        <div>
          <button type="button" className={deskStyles.iconButton} aria-label="Close availability preview" onClick={closeDialog}>
            <CloseIcon />
          </button>
        </div>
      </header>
      <div className={deskStyles.dialogBody}>
        <p className={`${deskStyles.metadata} ${styles.dialogMeta}`}>{metadata}</p>
        {request.matches.length > 0 ? (
          <ul className={`${deskStyles.availabilityMatches} ${styles.availabilityMatches}`}>
            {request.matches.map(({ id, name, slots }) => (
              <li key={id}>
                <strong>{name}</strong>
                <small>{slots.map(displaySlot).join(" · ")}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.note}>
            {request.slots.length > 0
              ? "No Peer Advisers have overlapping hours for this Course and Campus."
              : "This Advising Request has no usable time slots to compare."}
          </p>
        )}
        <div className={styles.dialogActions}>
          <Link
            className={deskStyles.primary}
            href={`/portal/scheduler?manage=1&request=${encodeURIComponent(request.id)}`}
          >
            {isAdministrator ? "Manage or assign request" : "Manage this request"}
          </Link>
        </div>
      </div>
    </dialog>
  );
}

export function SchedulerSheet({ requests, courseOptions, campusOptions, hasMore, requestId, isAdministrator }: SchedulerSheetProps) {
  const initial = requests.find((request) => request.id === requestId);
  const [sheet, setSheet] = useState<SheetName>(initial?.sheet ?? "schedule");
  const [course, setCourse] = useState("");
  const [campus, setCampus] = useState("");
  const [selected, setSelected] = useState<SheetRequest | undefined>(initial?.restricted ? undefined : initial);

  const hasFilters = Boolean(course || campus);
  const filtered = requests.filter(
    (request) => (!course || course === request.course) && (!campus || campus === request.campus),
  );
  const scheduleCount = filtered.filter((request) => request.sheet === "schedule").length;
  const planAheadCount = filtered.filter((request) => request.sheet === "plan-ahead").length;
  const rows = filtered.filter((request) => request.sheet === sheet);
  const empty = rows.length === 0 ? emptySheetState(requests.length, hasFilters, sheet) : null;

  function clearFilters() {
    setCourse("");
    setCampus("");
  }

  return (
    <div className={styles.scheduler}>
      <SchedulerHeader mode="sheet" />
      <div className={`${deskStyles.sheetControls} ${styles.sheetControls}`}>
        <div className={deskStyles.tabs} role="group" aria-label="Schedule sheet">
          <button type="button" aria-pressed={sheet === "schedule"} onClick={() => setSheet("schedule")}>
            <span>Sheet View</span>
            <span className={styles.tabCount}>{scheduleCount}</span>
          </button>
          <button type="button" aria-pressed={sheet === "plan-ahead"} onClick={() => setSheet("plan-ahead")}>
            <span>Plan Ahead</span>
            <span className={styles.tabCount}>{planAheadCount}</span>
          </button>
        </div>
        <span className={styles.sheetCount}>
          {rows.length === 1 ? "1 Advising Request" : `${rows.length} Advising Requests`}
        </span>
      </div>

      <div className={styles.sheetFilters}>
        <label>
          Course
          <select value={course} onChange={(event) => setCourse(event.target.value)}>
            <option value="">All Courses</option>
            {courseOptions.map((code) => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>
        <label>
          Campus
          <select value={campus} onChange={(event) => setCampus(event.target.value)}>
            <option value="">All Campuses</option>
            {campusOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        {hasFilters && (
          <div className={styles.sheetFilterAction}>
            <button type="button" className={styles.secondaryButton} onClick={clearFilters}>
              Clear filters
            </button>
          </div>
        )}
      </div>

      {hasMore && <p className={deskStyles.metadata}>Showing the 100 most recent Advising Requests.</p>}

      {empty ? (
        <div className={styles.emptyState}>
          {empty.kind === "none" && (
            <p>No Advising Requests yet. New ones appear here when Advisees fill in the intake Google Form.</p>
          )}
          {empty.kind === "filtered" && (
            <>
              <p>No Advising Requests match these filters.</p>
              <div>
                <button type="button" className={styles.secondaryButton} onClick={clearFilters}>
                  Clear filters
                </button>
              </div>
            </>
          )}
          {empty.kind === "sheet" && (
            <>
              <p>
                {empty.current === "schedule"
                  ? "No Advising Requests in Sheet View yet."
                  : "No Advising Requests in Plan Ahead yet."}
              </p>
              <div>
                <button type="button" className={styles.secondaryButton} onClick={() => setSheet(empty.other)}>
                  {empty.other === "plan-ahead" ? "Show Plan Ahead" : "Show Sheet View"}
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className={deskStyles.sheetTable} tabIndex={0} role="region" aria-label="Schedule sheet">
          <table>
            <thead>
              <tr>
                <th scope="col">Session</th>
                <th scope="col">Date and time</th>
                <th scope="col">Campus</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((request) => (
                <tr key={request.id}>
                  <th scope="row">
                    {request.restricted ? (
                      <span>{request.topic}<small>{request.course}</small></span>
                    ) : (
                      <button type="button" onClick={() => setSelected(request)} aria-haspopup="dialog">
                        <span>{request.topic}<small>{request.course}</small></span>
                        <ArrowIcon />
                      </button>
                    )}
                  </th>
                  <td>
                    {request.restricted ? (
                      "Restricted"
                    ) : request.date ? (
                      <time dateTime={request.date}>
                        {request.date}{request.time ? ` · ${request.time}` : ""}
                      </time>
                    ) : (
                      "To be set"
                    )}
                  </td>
                  <td>{request.campus}</td>
                  <td><span className={styles.status} data-status={request.status}>{statuses[request.status]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <AvailabilityDialog
          key={selected.id}
          request={selected}
          isAdministrator={isAdministrator}
          onClose={() => setSelected(undefined)}
        />
      )}
    </div>
  );
}
