// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { PeerAdviserApprovals as Approvals } from "@/lib/portal/peer-advisers";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const { PeerAdviserApprovals, PeerAdviserApprovalsLoading } = await import("@/components/portal/peer-adviser-approvals");

const emptyApprovals: Approvals = {
  unapprovedUsers: [],
  advisers: [],
  campuses: [{ id: "intramuros", name: "Intramuros" }],
  courses: [],
};

const populatedApprovals: Approvals = {
  unapprovedUsers: [{ id: "u-una", name: "Una Cruz", email: "una@example.test" }],
  advisers: [{ id: "u-ana", name: "Ana Reyes", email: "ana@example.test", campusId: "intramuros", officerPosition: null, officerOrder: null, studentAssistant: false }],
  campuses: [{ id: "intramuros", name: "Intramuros" }, { id: "makati", name: "Makati" }],
  courses: [{ code: "MATH146", title: "Calculus 1" }],
};

beforeEach(() => refresh.mockClear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Peer Adviser approvals screen", () => {
  it("keeps the heading while loading and announces the load", () => {
    render(<PeerAdviserApprovalsLoading />);
    expect(screen.getByRole("heading", { level: 1, name: "Peer Adviser approvals" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Loading Peer Adviser approvals…");
  });

  it("tells empty sections apart from a failed load and retries on click", () => {
    render(<PeerAdviserApprovals approvals={emptyApprovals} />);
    expect(screen.getByText("No Users awaiting approval.")).toBeTruthy();
    expect(screen.getByText("No approved Peer Advisers.")).toBeTruthy();
    expect(screen.getByText("No Courses yet. Peer Advisers add Courses from Settings.")).toBeTruthy();
    cleanup();

    render(<PeerAdviserApprovals approvals={null} />);
    expect(screen.getByRole("heading", { level: 1, name: "Peer Adviser approvals" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("Could not load Peer Adviser approvals. Try again in a moment.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("validates revocation reason inline and approves a waiting User", async () => {
    const fetchMock = vi.fn(async () => Response.json({ ok: true }, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<PeerAdviserApprovals approvals={populatedApprovals} />);

    fireEvent.click(screen.getByRole("button", { name: "Revoke approval for Ana Reyes" }));
    expect(screen.getAllByRole("alert").some((node) => node.textContent === "Give a reason before revoking approval.")).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Approve Una Cruz" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Approved Una Cruz as a Peer Adviser."));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/peer-advisers/approve",
      expect.objectContaining({ body: JSON.stringify({ userId: "u-una", campusId: "intramuros" }) }),
    );
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("disables only the form in flight and allows another enabled form to submit", async () => {
    let finishFirst!: () => void;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if (String(init?.body).includes("u-una")) {
        return new Promise<Response>((resolve) => {
          finishFirst = () => resolve(Response.json({ ok: true }, { status: 200 }));
        });
      }
      return Promise.resolve(Response.json({ ok: true }, { status: 200 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<PeerAdviserApprovals approvals={{
      ...populatedApprovals,
      unapprovedUsers: [
        { id: "u-una", name: "Una Cruz", email: "una@example.test" },
        { id: "u-bo", name: "Bo Lim", email: "bo@example.test" },
      ],
    }} />);

    const unaButton = screen.getByRole("button", { name: "Approve Una Cruz" });
    const boButton = screen.getByRole("button", { name: "Approve Bo Lim" });
    fireEvent.click(unaButton);

    expect(screen.getByRole("status").textContent).toBe("Saving changes…");
    expect(unaButton.closest("fieldset")?.hasAttribute("disabled")).toBe(true);
    expect(boButton.closest("fieldset")?.hasAttribute("disabled")).toBe(false);

    fireEvent.click(boButton);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    finishFirst();
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Approved Una Cruz as a Peer Adviser."));
  });
});

