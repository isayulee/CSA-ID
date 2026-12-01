import { describe, expect, it } from "vitest";
import { teamsNotice, type NotifiableRequest } from "@/lib/portal/teams-chat-link";

// The Notify on Teams link (§14.7, #191): built in the browser for the claiming Peer Adviser only.

const CHAT = "https://teams.microsoft.com/l/chat/0/0";

function request(overrides: Partial<NotifiableRequest> = {}): NotifiableRequest {
  return {
    access: "full",
    claimant: { userId: "amy", name: "Amy Reyes" },
    courseCode: "MATH146",
    courseText: "Calculus 1/MATH146",
    scheduledOn: "2026-12-07",
    scheduledStart: "14:00",
    contact: { cardinalMail: "advisee@mymail.mapua.edu.ph" },
    ...overrides,
  };
}

/** The link's recipient and message, decoded the way Teams reads them. */
function parts(href: string) {
  const url = new URL(href);
  return { chat: `${url.origin}${url.pathname}`, users: url.searchParams.get("users"), message: url.searchParams.get("message"), raw: url.search };
}

describe("Notify on Teams", () => {
  it("opens a chat with the advisee, naming the Peer Adviser, the Course and the scheduled date and time", () => {
    const notice = teamsNotice(request(), "amy");
    expect(notice).toEqual({ href: expect.any(String) });
    const { chat, users, message } = parts((notice as { href: string }).href);
    expect(chat).toBe(CHAT);
    expect(users).toBe("advisee@mymail.mapua.edu.ph");
    expect(message).toBe("Hi! I'm Amy Reyes, your CSA Peer Adviser for MATH146. Our session is on Mon, 7 Dec 2026 at 2:00 PM.");
  });

  it("encodes spaces as %20, not +, and keeps & and , inside the message", () => {
    const notice = teamsNotice(request({ claimant: { userId: "amy", name: "Ma. José Cruz & Co, Jr." }, courseCode: null, courseText: "Physics 1 + Lab" }), "amy");
    const { message, raw } = parts((notice as { href: string }).href);
    expect(raw).not.toContain("+");
    expect(raw.match(/&/g)).toHaveLength(1);
    expect(message).toBe("Hi! I'm Ma. José Cruz & Co, Jr., your CSA Peer Adviser for Physics 1 + Lab. Our session is on Mon, 7 Dec 2026 at 2:00 PM.");
  });

  it("leaves out the time when only a date is set, and the name when the Peer Adviser has none", () => {
    const notice = teamsNotice(request({ claimant: { userId: "amy", name: null }, scheduledStart: null }), "amy");
    expect(parts((notice as { href: string }).href).message).toBe("Hi! I'm your CSA Peer Adviser for MATH146. Our session is on Mon, 7 Dec 2026.");
  });

  it.each([
    ["08:00", "8:00 AM"], ["11:30", "11:30 AM"], ["12:00", "12:00 PM"], ["00:15", "12:15 AM"], ["16:45", "4:45 PM"],
  ])("writes %s as %s", (start, shown) => {
    const notice = teamsNotice(request({ scheduledStart: start }), "amy");
    expect(parts((notice as { href: string }).href).message).toContain(`at ${shown}.`);
  });

  it("shows the stored date itself in every time zone, never the day before or after", () => {
    // scheduled_on is a calendar date, so the viewer's time zone must not move it.
    const notice = teamsNotice(request({ scheduledOn: "2026-01-01", scheduledStart: null }), "amy");
    expect(parts((notice as { href: string }).href).message).toContain("on Thu, 1 Jan 2026.");
  });

  it("asks for a date first when nothing is scheduled", () => {
    expect(teamsNotice(request({ scheduledOn: null, scheduledStart: null }), "amy")).toEqual({ reason: "Set a date first, then notify the Advisee." });
  });

  it("is missing for anyone but the claimant, including an Administrator who can see the request", () => {
    expect(teamsNotice(request(), "admin")).toBeNull();
    expect(teamsNotice(request({ claimant: null }), "amy")).toBeNull();
    expect(teamsNotice(request({ access: "claimed" }), "amy")).toBeNull();
  });

  it("is missing when the intake Sheet sent no contact", () => {
    expect(teamsNotice(request({ contact: null }), "amy")).toBeNull();
  });
});
