// The Scheduler's Notify on Teams link (§14.7). It runs in the browser: the Worker sends no message
// and stores nothing about it.

/** The parts of an opened Advising Request the link needs. */
export type NotifiableRequest = {
  access: "full" | "open" | "claimed";
  claimant: { userId: string; name: string | null } | null;
  courseCode: string | null;
  courseText: string;
  scheduledOn: string | null;
  scheduledStart: string | null;
  contact: { cardinalMail: string } | null;
};

/** A link to open, a reason the button is disabled, or null when the viewer gets no button. */
export type TeamsNotice = { href: string } | { reason: string } | null;

const CHAT = "https://teams.microsoft.com/l/chat/0/0";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `2026-12-07` as `Mon, 7 Dec 2026`. Read as UTC, because `scheduled_on` is a calendar date and the viewer's time zone must not move it. */
export function scheduledDate(on: string) {
  const date = new Date(`${on}T00:00:00Z`);
  return `${WEEKDAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** `14:00` as `2:00 PM`. */
export function scheduledTime(start: string) {
  const [hour, minute] = start.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

/**
 * What the Notify on Teams button does for this viewer. Only the claimant gets it; an Administrator who
 * sees the request does not. Spaces go out as `%20`: Teams shows a `+` in the message literally.
 */
export function teamsNotice(request: NotifiableRequest, viewerId: string): TeamsNotice {
  if (request.access !== "full" || request.claimant?.userId !== viewerId || !request.contact) return null;
  if (!request.scheduledOn) return { reason: "Set a date first, then notify the Advisee." };
  const who = request.claimant.name ? `I'm ${request.claimant.name}, your` : "I'm your";
  const when = request.scheduledStart
    ? `${scheduledDate(request.scheduledOn)} at ${scheduledTime(request.scheduledStart)}`
    : scheduledDate(request.scheduledOn);
  const message = `Hi! ${who} CSA Peer Adviser for ${request.courseCode ?? request.courseText}. Our session is on ${when}.`;
  return { href: `${CHAT}?users=${encodeURIComponent(request.contact.cardinalMail)}&message=${encodeURIComponent(message)}` };
}
