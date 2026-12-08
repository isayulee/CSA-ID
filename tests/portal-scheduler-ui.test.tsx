// @vitest-environment happy-dom
import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { SchedulerSheetProps } from "@/components/portal/scheduler-sheet";
import type { SchedulerData } from "@/lib/portal/scheduler";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const { Scheduler, SchedulerLoading } = await import("@/components/portal/scheduler");
const { SchedulerSheet } = await import("@/components/portal/scheduler-sheet");
const { SchedulerErrorView } = await import("@/components/portal/scheduler-error");

type SheetRequest = SchedulerSheetProps["requests"][number];

const sheetRequest = (overrides: Partial<SheetRequest> = {}): SheetRequest => ({
  id: "req-1",
  course: "CS210",
  campus: "Intramuros",
  topic: "Binary search trees",
  sheet: "schedule",
  status: "pending",
  date: "2026-11-25",
  time: "14:00",
  slots: ["2-14"],
  restricted: false,
  matches: [{ id: "pa-1", name: "Alex Santos", slots: ["2-14"] }],
  ...overrides,
});

const sheetProps = (overrides: Partial<SchedulerSheetProps> = {}): SchedulerSheetProps => ({
  requests: [
    sheetRequest(),
    sheetRequest({
      id: "req-2",
      course: "MATH146",
      campus: "Makati",
      topic: "Integration by parts",
      sheet: "plan-ahead",
      date: "",
      time: "",
      slots: ["0-10", "3-14"],
      matches: [{ id: "pa-2", name: "Toni Cruz", slots: ["0-10"] }],
    }),
  ],
  courseOptions: ["CS210", "MATH146"],
  campusOptions: ["Intramuros", "Makati"],
  hasMore: false,
  ...overrides,
});

const manageData = (overrides: Partial<SchedulerData> = {}): SchedulerData => ({
  viewer: { userId: "pa-1", isPeerAdviser: true, isAdministrator: false },
  filters: {},
  options: {
    courses: [{ code: "CS210", title: "Data Structures" }, { code: "MATH146", title: "Calculus 1" }],
    campuses: [{ id: "intramuros", name: "Intramuros" }, { id: "makati", name: "Makati" }],
    claimants: [{ userId: "pa-1", name: "Alex Santos" }, { userId: "pa-2", name: "Ren Mendoza" }],
  },
  assignees: [],
  requests: [
    {
      access: "open",
      id: "req-open",
      submittedAt: 1_700_000_000,
      status: "pending",
      courseCode: "CS210",
      courseText: "CS210",
      campusId: "intramuros",
      campusText: "Intramuros",
      topic: "Graphs",
      attendeeCount: 1,
      availableDayText: "Monday",
      availableTimeText: "10:00-11:00",
      timesUnclear: false,
      claimant: null,
    },
  ],
  hasMore: false,
  filterError: null,
  requestId: null,
  selected: null,
  matching: null,
  ...overrides,
});

const openSelected: NonNullable<SchedulerData["selected"]> = {
  access: "open",
  id: "req-open",
  submittedAt: 1_700_000_000,
  status: "pending",
  courseCode: "CS210",
  courseText: "CS210",
  campusId: "intramuros",
  campusText: "Intramuros",
  topic: "Graphs",
  attendeeCount: 1,
  availableDayText: "Monday",
  availableTimeText: "10:00-11:00",
  timesUnclear: false,
  claimant: null,
  slots: [{ weekday: 1, onDate: "", hour: 10 }],
};

beforeEach(() => refresh.mockClear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Scheduler Sheet View", () => {
  it("switches between Sheet View and Plan Ahead and updates row counts", () => {
    render(<SchedulerSheet {...sheetProps()} />);

    const sheetTab = screen.getByRole("button", { name: /Sheet View/ });
    const planTab = screen.getByRole("button", { name: /Plan Ahead/ });
    expect(sheetTab.getAttribute("aria-pressed")).toBe("true");
    expect(planTab.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText("Binary search trees")).toBeTruthy();
    expect(screen.queryByText("Integration by parts")).toBeNull();

    fireEvent.click(planTab);
    expect(planTab.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Integration by parts")).toBeTruthy();
    expect(screen.queryByText("Binary search trees")).toBeNull();
  });

  it("filters by Course and Campus and clears active filters", () => {
    render(<SchedulerSheet {...sheetProps({
      requests: [
        sheetRequest({ id: "r1", course: "CS210", campus: "Intramuros", topic: "Trees" }),
        sheetRequest({ id: "r2", course: "MATH146", campus: "Makati", topic: "Limits" }),
      ],
    })} />);

    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Course"), { target: { value: "CS210" } });
    expect(screen.getByText("Trees")).toBeTruthy();
    expect(screen.queryByText("Limits")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByText("Trees")).toBeTruthy();
    expect(screen.getByText("Limits")).toBeTruthy();
  });

  it("shows distinct empty states for no requests, filtered empty, and an empty sheet", () => {
    render(<SchedulerSheet {...sheetProps({ requests: [] })} />);
    expect(screen.getByText("No Advising Requests yet. New ones appear here when Advisees fill in the intake Google Form.")).toBeTruthy();
    cleanup();

    render(<SchedulerSheet {...sheetProps({
      requests: [sheetRequest({ id: "r-plan", sheet: "plan-ahead", topic: "Matrices", date: "", time: "" })],
    })} />);
    expect(screen.getByText("No Advising Requests in Sheet View yet.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show Plan Ahead" }));
    expect(screen.getByText("Matrices")).toBeTruthy();
    cleanup();

    render(<SchedulerSheet {...sheetProps()} />);
    fireEvent.change(screen.getByLabelText("Course"), { target: { value: "MATH146" } });
    expect(screen.getByText("No Advising Requests match these filters.")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Clear filters" })[0]);
    expect(screen.getByText("Binary search trees")).toBeTruthy();
  });

  it("opens the Available Peer Advisers dialog with overlapping hours and the Manage link", () => {
    render(<SchedulerSheet {...sheetProps()} />);
    fireEvent.click(screen.getByRole("button", { name: /Binary search trees/ }));

    const dialog = document.querySelector("dialog");
    expect(dialog).toBeTruthy();
    const body = within(dialog!);
    expect(body.getByRole("heading", { name: "Available Peer Advisers" })).toBeTruthy();
    expect(body.getByText("Alex Santos")).toBeTruthy();
    expect(body.getByText("Wed 14:00")).toBeTruthy();

    const manageLink = body.getByRole("link", { name: "Manage this request" });
    expect(manageLink.getAttribute("href")).toBe("/portal/scheduler?manage=1&request=req-1");

    fireEvent.click(body.getByRole("button", { name: "Close availability preview" }));
    expect(document.querySelector("dialog")).toBeNull();
  });

  it("shows the Administrator action label in the Availability dialog", () => {
    render(<SchedulerSheet {...sheetProps({ isAdministrator: true })} />);
    fireEvent.click(screen.getByRole("button", { name: /Binary search trees/ }));
    const dialog = document.querySelector("dialog");
    expect(within(dialog!).getByRole("link", { name: "Manage or assign request" }).getAttribute("href"))
      .toBe("/portal/scheduler?manage=1&request=req-1");
  });

  it("keeps restricted rows non-clickable and hides times", () => {
    render(<SchedulerSheet {...sheetProps({
      requestId: "req-restricted",
      requests: [
        sheetRequest({
          id: "req-restricted",
          topic: "Claimed by Ren Mendoza",
          restricted: true,
          date: "2026-11-30",
          time: "15:00",
          matches: [],
        }),
      ],
    })} />);

    expect(screen.getByText("Claimed by Ren Mendoza")).toBeTruthy();
    expect(screen.getByText("Restricted")).toBeTruthy();
    expect(screen.queryByText(/2026-11-30/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Claimed by Ren Mendoza/ })).toBeNull();
    expect(document.querySelector("dialog")).toBeNull();
  });
});

describe("Scheduler Manage view", () => {
  it("shows Matching suggestions and Claim button for a Peer Adviser on an unclaimed request", () => {
    render(<Scheduler data={manageData({
      requestId: "req-open",
      selected: openSelected,
      matching: {
        ok: true,
        slotCount: 1,
        suggestions: [{ userId: "pa-2", name: "Ren Mendoza", matchingSlots: 1, claimedPendingOrRescheduledCount: 0 }],
      },
    })} />);

    const detail = screen.getByRole("region", { name: "CS210" });
    expect(within(detail).getByRole("heading", { name: "Suggested Peer Advisers" })).toBeTruthy();
    expect(within(detail).getByText("Ren Mendoza")).toBeTruthy();
    expect(within(detail).getByText(/Free for 1 of 1 hour · no open requests/)).toBeTruthy();
    expect(within(detail).getByRole("button", { name: "Claim this request" })).toBeTruthy();
    expect(within(detail).queryByRole("button", { name: "Assign" })).toBeNull();
  });

  it("lets an Administrator assign an Advising Request via the admin endpoint", async () => {
    const fetchMock = vi.fn(async () => Response.json({ ok: true }, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    render(<Scheduler data={manageData({
      viewer: { userId: "admin-1", isPeerAdviser: false, isAdministrator: true },
      requestId: "req-open",
      selected: openSelected,
      assignees: [
        { userId: "pa-1", name: "Alex Santos", group: "campus" },
        { userId: "pa-2", name: "Ren Mendoza", group: "other" },
      ],
    })} />);

    expect(screen.queryByRole("button", { name: "Claim this request" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Assign to"), { target: { value: "pa-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Assign" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/advising-requests/assign",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ requestId: "req-open", userId: "pa-1" }),
      }),
    ));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  });

  it("groups assign picker options into Suggested Peer Advisers, campus, and other campuses with fallbacks (#217)", () => {
    const renderAssign = (assignees: SchedulerData["assignees"]) => render(<Scheduler data={manageData({
      viewer: { userId: "admin-1", isPeerAdviser: false, isAdministrator: true },
      requestId: "req-open",
      selected: openSelected,
      assignees,
    })} />);

    const readGroups = () => {
      const select = screen.getByLabelText("Assign to");
      const optgroups = Array.from(select.querySelectorAll("optgroup")).map((group) => ({
        label: group.getAttribute("label"),
        options: Array.from(group.querySelectorAll("option")).map((opt) => ({
          value: opt.getAttribute("value"),
          text: opt.textContent,
        })),
      }));
      const allValues = Array.from(select.querySelectorAll("option"))
        .map((opt) => opt.getAttribute("value"))
        .filter((value) => value !== "");
      return { optgroups, allValues };
    };

    // All three groups present; suggested keeps rank order (pa-3 ahead of pa-1).
    renderAssign([
      { userId: "pa-3", name: "Zoe Reyes", group: "suggested" },
      { userId: "pa-1", name: "Alex Santos", group: "suggested" },
      { userId: "pa-4", name: "Dan Cruz", group: "campus" },
      { userId: "pa-2", name: "Ren Mendoza", group: "other" },
    ]);
    let snapshot = readGroups();
    expect(snapshot.optgroups).toEqual([
      {
        label: "Suggested Peer Advisers",
        options: [
          { value: "pa-3", text: "Zoe Reyes" },
          { value: "pa-1", text: "Alex Santos" },
        ],
      },
      {
        label: "On this request's campus",
        options: [{ value: "pa-4", text: "Dan Cruz" }],
      },
      {
        label: "Other campuses",
        options: [{ value: "pa-2", text: "Ren Mendoza" }],
      },
    ]);
    expect(new Set(snapshot.allValues).size).toBe(snapshot.allValues.length);
    cleanup();

    // (a) All same-campus Peer Advisers are suggested: no empty campus optgroup.
    renderAssign([
      { userId: "pa-3", name: "Zoe Reyes", group: "suggested" },
      { userId: "pa-2", name: "Ren Mendoza", group: "other" },
    ]);
    expect(readGroups().optgroups).toEqual([
      { label: "Suggested Peer Advisers", options: [{ value: "pa-3", text: "Zoe Reyes" }] },
      { label: "Other campuses", options: [{ value: "pa-2", text: "Ren Mendoza" }] },
    ]);
    cleanup();

    // (b) No suggestions: only campus groups.
    renderAssign([
      { userId: "pa-1", name: "Alex Santos", group: "campus" },
      { userId: "pa-2", name: "Ren Mendoza", group: "other" },
    ]);
    expect(readGroups().optgroups).toEqual([
      { label: "On this request's campus", options: [{ value: "pa-1", text: "Alex Santos" }] },
      { label: "Other campuses", options: [{ value: "pa-2", text: "Ren Mendoza" }] },
    ]);
    cleanup();

    // (c) All assignees are "other": flat options directly in <select>, no <optgroup>.
    renderAssign([
      { userId: "pa-1", name: "Alex Santos", group: "other" },
      { userId: "pa-2", name: "Ren Mendoza", group: "other" },
    ]);
    snapshot = readGroups();
    expect(snapshot.optgroups).toEqual([]);
    expect(snapshot.allValues).toEqual(["pa-1", "pa-2"]);
  });

  it("distinguishes empty, filtered-empty, and filter-error states", () => {
    render(<Scheduler data={manageData({ requests: [] })} />);
    expect(screen.getByText("No Advising Requests yet. New ones appear here when Advisees fill in the intake Google Form.")).toBeTruthy();
    cleanup();

    render(<Scheduler data={manageData({ requests: [], filters: { course: "CS210" } })} />);
    expect(screen.getByText("No Advising Requests match these filters.")).toBeTruthy();
    cleanup();

    render(<Scheduler data={manageData({
      requests: [],
      filters: { status: "invalid" },
      filterError: "Filter by a status, Course, campus or claimant",
    })} />);
    expect(screen.getByRole("alert").textContent).toBe("Filter by a status, Course, campus or claimant. Pick from the lists above.");
    expect(screen.queryByText("No Advising Requests match these filters.")).toBeNull();
  });
});

describe("Scheduler loading, error, and access safety", () => {
  it("keeps the Scheduler heading visible while loading and announces status", () => {
    render(<SchedulerLoading mode="sheet" />);
    expect(screen.getByRole("heading", { level: 1, name: "Scheduler" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Loading Advising Requests…");
  });

  it("shows an alert in SchedulerErrorView and invokes retry on click", () => {
    const onRetry = vi.fn();
    render(<SchedulerErrorView onRetry={onRetry} />);
    expect(screen.getByRole("heading", { level: 1, name: "Scheduler" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("The Peer Advising Scheduler couldn't load Advising Requests. Nothing was changed.");

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("has no route-level loading file under app/portal so unauthorized Users still receive 404", () => {
    expect(existsSync("app/portal/loading.tsx")).toBe(false);
    expect(existsSync("app/portal/[[...screen]]/loading.tsx")).toBe(false);
  });
});
