import Link from "next/link";
import type { ListedAdvisingRequest, OpenedAdvisingRequest } from "@/lib/portal/advising-requests";
import type { advisingRequests } from "@/lib/db/schema";
import type { MatchingSuggestions, SchedulerData, SchedulerFilters } from "@/lib/portal/scheduler";
import { statuses, weekdays } from "./model";
import { AssignAction, OpenedRequestHeading, SchedulerAction } from "./scheduler-action";
import { RequestEditor } from "./scheduler-editor";
import { SchedulerHeader, type SchedulerMode } from "./scheduler-header";
import { scheduledDate, scheduledTime } from "@/lib/portal/teams-chat-link";
import deskStyles from "./adviser-desk.module.css";
import styles from "./scheduler.module.css";

const manilaDate = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric" });
const statusLabel = (status: typeof advisingRequests.$inferSelect.status) => statuses[status];
const courseOf = (request: Pick<ListedAdvisingRequest, "courseCode" | "courseText">) => request.courseCode ?? request.courseText;
const campusOf = (request: Pick<ListedAdvisingRequest, "campusId" | "campusText">, names: Map<string, string>) =>
  (request.campusId && names.get(request.campusId)) || request.campusText;

function ManilaDate({ at }: { at: number }) {
  return <time dateTime={new Date(at * 1000).toISOString()}>{manilaDate.format(at * 1000)}</time>;
}

function schedulerHref(filters: SchedulerFilters, requestId?: string) {
  const params = new URLSearchParams(filters);
  if (requestId) params.set("request", requestId);
  const query = params.toString();
  return query ? `/portal/scheduler?manage=1&${query}` : "/portal/scheduler?manage=1";
}

function claimantLabel(request: Pick<ListedAdvisingRequest, "claimant">, viewerId: string) {
  if (!request.claimant) return "Unclaimed";
  return request.claimant.userId === viewerId ? "You" : request.claimant.name ?? "A Peer Adviser";
}

function Filters({ data }: { data: SchedulerData }) {
  const { filters, options, viewer } = data;
  return (
    <form className={styles.filters} method="get" action="/portal/scheduler" aria-label="Filter Advising Requests">
      <input type="hidden" name="manage" value="1" />
      <label>Status
        <select name="status" defaultValue={filters.status ?? ""}>
          <option value="">Any status</option>
          {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Course
        <select name="course" defaultValue={filters.course ?? ""}>
          <option value="">Any Course</option>
          {options.courses.map(({ code, title }) => <option key={code} value={code}>{code} · {title}</option>)}
        </select>
      </label>
      <label>Campus
        <select name="campus" defaultValue={filters.campus ?? ""}>
          <option value="">Any Campus</option>
          {options.campuses.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label>Claimed by
        <select name="claimant" defaultValue={filters.claimant ?? ""}>
          <option value="">Anyone or no one</option>
          {viewer.isPeerAdviser && <option value="me">Me</option>}
          <option value="none">Unclaimed</option>
          {options.claimants.filter(({ userId }) => userId !== viewer.userId).map(({ userId, name }) => <option key={userId} value={userId}>{name}</option>)}
        </select>
      </label>
      <div className={styles.filterButtons}>
        <button type="submit" className={deskStyles.primary}>Show requests</button>
        {Object.keys(filters).length > 0 && <Link className={styles.secondaryButton} href="/portal/scheduler?manage=1">Clear filters</Link>}
      </div>
    </form>
  );
}

function RequestList({ data, campusNames }: { data: SchedulerData; campusNames: Map<string, string> }) {
  const { requests, filters, viewer, hasMore, requestId, filterError } = data;
  if (filterError) return null;
  if (!requests.length) {
    const filtered = Object.keys(filters).length > 0;
    return (
      <div className={styles.emptyState}>
        <p>{filtered ? "No Advising Requests match these filters." : "No Advising Requests yet. New ones appear here when Advisees fill in the intake Google Form."}</p>
        {filtered && <div><Link className={styles.secondaryButton} href="/portal/scheduler?manage=1">Clear filters</Link></div>}
      </div>
    );
  }
  return (
    <>
      <p className={styles.count}>
        {requests.length === 1 ? "1 Advising Request" : `${requests.length} Advising Requests`}
        {hasMore ? ", newest first. Narrow the filters to see older ones." : ""}
      </p>
      <div className={styles.table} role="region" aria-label="Advising Requests" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">Course</th>
              <th scope="col">Campus</th>
              <th scope="col">Status</th>
              <th scope="col">Claimed by</th>
              <th scope="col">Submitted</th>
            </tr>
          </thead>
          <tbody>
            {requests.map((request) => (
              <tr key={request.id} data-open={request.id === requestId || undefined}>
                <th scope="row">
                  <Link href={schedulerHref(filters, request.id)} aria-current={request.id === requestId ? "true" : undefined}>
                    {courseOf(request)}
                    {"topic" in request && request.topic && <small>{request.topic}</small>}
                  </Link>
                </th>
                <td data-label="Campus">{campusOf(request, campusNames)}</td>
                <td data-label="Status"><span className={styles.status} data-status={request.status}>{statusLabel(request.status)}</span></td>
                <td data-label="Claimed by">{claimantLabel(request, viewer.userId)}</td>
                <td data-label="Submitted">{"submittedAt" in request ? <ManilaDate at={request.submittedAt} /> : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function slotLabel(slot: { weekday: number; onDate: string; hour: number }) {
  const time = `${String(slot.hour).padStart(2, "0")}:00`;
  return slot.onDate ? `${slot.onDate} · ${time}` : `${weekdays[slot.weekday - 1]} · ${time}`;
}

const noSuggestionReasons = {
  course_missing: "The Course on the form doesn't match a Course in the Portal.",
  campus_missing: "The Campus on the form doesn't match a Campus in the Portal.",
  times_unclear: "The Advisee's times are unclear, so there are no hours to compare.",
} as const;

function Suggestions({ matching }: { matching: MatchingSuggestions }) {
  return (
    <div>
      <h3>Suggested Peer Advisers</h3>
      {!matching.ok ? (
        <>
          <p className={styles.note}>No suggestions for this request:</p>
          <ul className={styles.reasons}>{matching.reasons.map((reason) => <li key={reason}>{noSuggestionReasons[reason]}</li>)}</ul>
        </>
      ) : matching.suggestions.length === 0 ? (
        <p className={styles.note}>No Peer Adviser on this Campus tutors this Course.</p>
      ) : (
        <ol className={styles.suggestions}>
          {matching.suggestions.map((suggestion) => (
            <li key={suggestion.userId}>
              <strong>{suggestion.name}</strong>
              <small>
                Free for {suggestion.matchingSlots} of {matching.slotCount} {matching.slotCount === 1 ? "hour" : "hours"}
                {" · "}
                {suggestion.claimedPendingOrRescheduledCount === 0
                  ? "no open requests"
                  : suggestion.claimedPendingOrRescheduledCount === 1
                    ? "1 open request"
                    : `${suggestion.claimedPendingOrRescheduledCount} open requests`}
              </small>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function OpenRequest({ request, data, campusNames }: { request: OpenedAdvisingRequest; data: SchedulerData; campusNames: Map<string, string> }) {
  const { viewer, filters } = data;
  const mine = request.claimant?.userId === viewer.userId;
  return (
    <section className={styles.detail} aria-labelledby="open-request">
      <header>
        <OpenedRequestHeading id="open-request" claimantId={request.claimant?.userId ?? null}>{courseOf(request)}</OpenedRequestHeading>
        <Link className={styles.closeLink} href={schedulerHref(filters)}>Close</Link>
      </header>
      <dl>
        <div><dt>Status</dt><dd><span className={styles.status} data-status={request.status}>{statusLabel(request.status)}</span></dd></div>
        <div><dt>Campus</dt><dd>{campusOf(request, campusNames)}</dd></div>
        <div><dt>Claimed by</dt><dd>{claimantLabel(request, viewer.userId)}</dd></div>
        {request.access !== "claimed" && (
          <>
            {request.topic && <div><dt>Topic</dt><dd>{request.topic}</dd></div>}
            {request.attendeeCount !== null && <div><dt>Attendees</dt><dd>{request.attendeeCount}</dd></div>}
            <div><dt>Days the Advisee can meet</dt><dd>{request.availableDayText}</dd></div>
            <div><dt>Times the Advisee can meet</dt><dd>{request.availableTimeText}{request.timesUnclear && " (times unclear)"}</dd></div>
          </>
        )}
        {request.access === "full" && request.scheduledOn && (
          <div><dt>Scheduled</dt><dd>{scheduledDate(request.scheduledOn)}{request.scheduledStart && ` · ${scheduledTime(request.scheduledStart)}`}</dd></div>
        )}
      </dl>
      {request.access === "claimed" && <p className={styles.note}>Only the Peer Adviser who claimed this request sees the Advisee&apos;s details.</p>}
      {request.access !== "claimed" && request.slots.length > 0 && (
        <div>
          <h3>Hours the Advisee can meet</h3>
          <ul className={styles.slots}>{request.slots.map((slot) => <li key={`${slot.weekday}-${slot.onDate}-${slot.hour}`}>{slotLabel(slot)}</li>)}</ul>
        </div>
      )}
      {data.matching && <Suggestions matching={data.matching} />}
      {request.access === "full" && (
        <>
          <div>
            <h3>Advisee</h3>
            {request.contact ? (
              <dl>
                <div><dt>Name</dt><dd>{request.contact.fullName}</dd></div>
                {request.contact.programYear && <div><dt>Program and year</dt><dd>{request.contact.programYear}</dd></div>}
                <div><dt>Email</dt><dd><a href={`mailto:${request.contact.email}`}>{request.contact.email}</a></dd></div>
                <div><dt>Cardinal Mail</dt><dd>{request.contact.cardinalMail}</dd></div>
              </dl>
            ) : <p className={styles.note}>The intake Sheet sent no contact details for this request.</p>}
          </div>
          <div>
            <h3>Notes</h3>
            {request.notes.length ? (
              <ul className={styles.notes}>
                {request.notes.map((note) => (
                  <li key={note.id}>
                    <p>{note.body}</p>
                    <small>{note.authorName ?? "A former Peer Adviser"} · <ManilaDate at={note.createdAt} /></small>
                  </li>
                ))}
              </ul>
            ) : <p className={styles.note}>No notes yet.</p>}
          </div>
        </>
      )}
      {request.access === "full" && <RequestEditor key={request.id} request={request} viewerId={viewer.userId} />}
      {request.access === "open" && viewer.isPeerAdviser && <SchedulerAction action="claim" requestId={request.id} />}
      {viewer.isAdministrator && (request.status === "pending" || request.status === "rescheduled") && (
        <AssignAction requestId={request.id} assignees={data.assignees} claimantName={request.claimant ? claimantLabel(request, viewer.userId) : null} />
      )}
      {mine && <SchedulerAction action="give-back" requestId={request.id} />}
    </section>
  );
}

export function Scheduler({ data }: { data: SchedulerData }) {
  const campusNames = new Map(data.options.campuses.map(({ id, name }) => [id, name]));
  return (
    <div className={styles.scheduler}>
      <SchedulerHeader mode="manage" />
      <Filters data={data} />
      {data.filterError && <p className={styles.error} role="alert">{data.filterError}. Pick from the lists above.</p>}
      <div className={styles.layout}>
        <div className={styles.list}><RequestList data={data} campusNames={campusNames} /></div>
        {data.selected && <OpenRequest key={data.selected.id} request={data.selected} data={data} campusNames={campusNames} />}
        {data.requestId && !data.selected && <p className={styles.error} role="alert">That Advising Request doesn&apos;t exist. It may have been deleted.</p>}
      </div>
    </div>
  );
}

export function SchedulerLoading({ mode = "sheet" }: { mode?: SchedulerMode }) {
  return (
    <div className={styles.scheduler}>
      <SchedulerHeader mode={mode} />
      <p className={styles.note} role="status" aria-live="polite">Loading Advising Requests…</p>
      <div className={styles.loading} aria-hidden="true">
        <div className={styles.loadingFilters}>
          <span />
          <span />
          {mode === "manage" && <><span /><span /></>}
        </div>
        <div className={styles.loadingTable}>
          <span />
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}
