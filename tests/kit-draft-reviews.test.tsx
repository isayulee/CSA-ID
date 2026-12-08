// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync } from "node:fs";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { PendingKitDraft } from "@/lib/portal/kits";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const { KitDraftReviews, KitDraftReviewsLoading } = await import("@/components/portal/kit-draft-reviews");

const draft = (overrides: Partial<PendingKitDraft> = {}): PendingKitDraft => ({
  versionId: "v-1", kitId: "kit-1", courseCode: "MATH146", academicYear: 2026, term: 1,
  title: "Limits, revised", body: "Week 1 notes", authorName: "Ana Reyes", baseVersionId: "v-0",
  createdAt: 1, updatedAt: 1, stale: false,
  items: [{ kind: "drive", label: "Slides", url: "https://drive.google.com/file/d/abc/view", fileId: null }],
  ...overrides,
});

const reply = (status: number, body: object) => vi.fn(async () => Response.json(body, { status }));
const card = (title: string) => screen.getByRole("form", { name: title });
/** Focus sits on the result region (not the page body), so the next Tab continues from the outcome. */
const focusIsOn = (node: HTMLElement) => document.activeElement !== document.body && document.activeElement!.contains(node);

beforeEach(() => refresh.mockClear());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Kit Draft reviews screen", () => {
  it("flags only the out-of-date Kit Draft", () => {
    render(<KitDraftReviews drafts={[draft({ versionId: "v-old", title: "Old base", stale: true }), draft({ versionId: "v-new", title: "Current base" })]} />);
    expect(within(card("Old base")).getByText("Out of date.")).toBeTruthy();
    expect(within(card("Current base")).queryByText("Out of date.")).toBeNull();
  });

  it("opens a Kit Draft's materials in a new tab, so a half-written note survives", () => {
    render(<KitDraftReviews drafts={[draft()]} />);
    const link = screen.getByRole("link", { name: /Slides/ });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noreferrer");
  });

  it("tells an empty queue apart from one that failed to load", () => {
    render(<KitDraftReviews drafts={[]} />);
    expect(screen.getByText("No Kit Drafts are waiting for review.")).toBeTruthy();
    cleanup();
    render(<KitDraftReviews drafts={null} />);
    expect(screen.getByText("Could not load the Kit Drafts. Reload to try again.").getAttribute("role")).toBe("alert");
  });

  it("retries loading the queue when the load failed", () => {
    render(<KitDraftReviews drafts={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("keeps the heading while loading and announces the load", () => {
    render(<KitDraftReviewsLoading />);
    expect(screen.getByRole("heading", { level: 1, name: "Kit Draft reviews" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Loading Kit Drafts…");
  });

  it("will not reject without a note for the author", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(<KitDraftReviews drafts={[draft()]} />);
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(within(card("Limits, revised")).getByRole("alert").textContent).toBe("Write a note for the author before rejecting.");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects with the note, then announces the result and moves focus to it", async () => {
    const fetch = reply(200, { ok: true });
    vi.stubGlobal("fetch", fetch);
    render(<KitDraftReviews drafts={[draft()]} />);
    fireEvent.change(screen.getByRole("textbox", { name: /Note for the author/ }), { target: { value: "Add Week 2." } });
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Rejected “Limits, revised”. Its author can read your note."));
    expect(fetch).toHaveBeenCalledWith("/api/admin/kit-drafts/reject", expect.objectContaining({ body: JSON.stringify({ versionId: "v-1", note: "Add Week 2." }) }));
    expect(focusIsOn(screen.getByRole("status"))).toBe(true);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("announces in-flight status, labels only the active Reject button, and lets another card submit", async () => {
    let finishFirst!: () => void;
    const fetch = vi.fn((url: string, init?: RequestInit) => {
      if (String(init?.body).includes("v-1")) {
        return new Promise<Response>((resolve) => {
          finishFirst = () => resolve(Response.json({ ok: true }, { status: 200 }));
        });
      }
      return Promise.resolve(Response.json({ ok: true }, { status: 200 }));
    });
    vi.stubGlobal("fetch", fetch);
    render(<KitDraftReviews drafts={[draft({ versionId: "v-1", title: "Draft one" }), draft({ versionId: "v-2", title: "Draft two" })]} />);

    fireEvent.change(within(card("Draft one")).getByRole("textbox", { name: /Note for the author/ }), { target: { value: "Needs examples." } });
    fireEvent.click(within(card("Draft one")).getByRole("button", { name: "Reject" }));

    expect(screen.getByRole("status").textContent).toBe("Saving review…");
    expect(within(card("Draft one")).getByRole("button", { name: "Rejecting…" }).hasAttribute("disabled")).toBe(true);
    expect(within(card("Draft one")).getByRole("button", { name: "Approve" }).hasAttribute("disabled")).toBe(true);
    expect(within(card("Draft two")).getByRole("button", { name: "Approve" }).hasAttribute("disabled")).toBe(false);

    fireEvent.click(within(card("Draft two")).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));

    finishFirst();
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Rejected “Draft one”. Its author can read your note."));
  });

  it("reloads the queue and shows the reason when another Administrator reviewed it first", async () => {
    vi.stubGlobal("fetch", reply(409, { error: "This Kit Draft has already been reviewed" }));
    render(<KitDraftReviews drafts={[draft()]} />);
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    const alert = screen.getAllByRole("alert").find((node) => node.textContent);
    expect(alert?.textContent).toBe("Could not review “Limits, revised”. This Kit Draft has already been reviewed");
    expect(focusIsOn(alert!)).toBe(true);
  });
});

describe("/admin/kit-drafts access", () => {
  it("has no route-level loading file, which would stream the Administrator frame to anyone with a 200", () => {
    // Measured on 2026-12-03: with app/admin/[screen]/loading.tsx, a signed-out visitor,
    // a plain User and a Peer Adviser each got 200 plus the frame instead of the 404.
    expect(existsSync("app/admin/[screen]/loading.tsx")).toBe(false);
    expect(existsSync("app/admin/loading.tsx")).toBe(false);
  });
});
