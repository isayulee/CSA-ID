// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { OpenReport } from "@/lib/admin";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const { AdminReports, AdminReportsLoading } = await import("@/components/admin-reports");

const report = (overrides: Partial<OpenReport> = {}): OpenReport => ({
  id: "report-1",
  reason: "impersonation",
  details: "Impersonating another Peer Adviser.",
  createdAt: 1700000000,
  profileId: "profile-1",
  slug: "juan-dela-cruz",
  displayName: "Juan Dela Cruz",
  profileStatus: "published",
  ...overrides,
});

const reply = (status: number, body: object) => vi.fn(async () => Response.json(body, { status }));

beforeEach(() => refresh.mockClear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Abuse Reports screen", () => {
  it("keeps the heading while loading and announces the load", () => {
    render(<AdminReportsLoading />);
    expect(screen.getByRole("heading", { level: 1, name: "Abuse Reports" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Loading Abuse Reports…");
  });

  it("tells an empty queue apart from a failed load and retries on click", () => {
    render(<AdminReports reports={[]} />);
    expect(screen.getByRole("heading", { level: 1, name: "Abuse Reports" })).toBeTruthy();
    expect(screen.getByText("No open Abuse Reports.")).toBeTruthy();
    cleanup();

    render(<AdminReports reports={null} />);
    expect(screen.getByRole("heading", { level: 1, name: "Abuse Reports" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("Could not load Abuse Reports. Try again in a moment.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("suspends, lifts suspension, and resolves a report with status updates", async () => {
    const fetchMock = reply(200, { ok: true });
    vi.stubGlobal("fetch", fetchMock);
    render(<AdminReports reports={[report()]} />);

    const input = screen.getByRole("textbox", { name: "Reason for the audit log" }) as HTMLInputElement;
    const suspendButton = screen.getByRole("button", { name: "Suspend Profile for Juan Dela Cruz" });
    expect(suspendButton.hasAttribute("disabled")).toBe(true);

    fireEvent.change(input, { target: { value: "Confirmed impersonation" } });
    expect(suspendButton.hasAttribute("disabled")).toBe(false);
    fireEvent.click(suspendButton);

    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Profile suspended"));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/suspend",
      expect.objectContaining({ body: JSON.stringify({ profileId: "profile-1", reason: "Confirmed impersonation" }) }),
    );
    expect(input.value).toBe("");
    expect(screen.getByText("suspended").getAttribute("data-tone")).toBe("suspended");

    fireEvent.change(input, { target: { value: "Verified identity" } });
    fireEvent.click(screen.getByRole("button", { name: "Lift suspension for Juan Dela Cruz" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Suspension lifted. The Profile is a draft again"));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/unsuspend",
      expect.objectContaining({ body: JSON.stringify({ profileId: "profile-1", reason: "Verified identity" }) }),
    );
    expect(screen.getByText("draft").getAttribute("data-tone")).toBe("pending");

    fireEvent.change(input, { target: { value: "Handled with user" } });
    fireEvent.click(screen.getByRole("button", { name: "Resolve report about Juan Dela Cruz" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Report resolved"));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/reports/close",
      expect.objectContaining({ body: JSON.stringify({ reportId: "report-1", outcome: "resolved", reason: "Handled with user" }) }),
    );
    expect(screen.getByText("Resolved")).toBeTruthy();
    expect(input.disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Dismiss report about Juan Dela Cruz" }).hasAttribute("disabled")).toBe(true);
  });

  it("announces action errors with role alert and keeps the entered reason", async () => {
    vi.stubGlobal("fetch", reply(409, { error: "This Profile is already suspended" }));
    render(<AdminReports reports={[report()]} />);

    const input = screen.getByRole("textbox", { name: "Reason for the audit log" }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Duplicate check" } });
    fireEvent.click(screen.getByRole("button", { name: "Suspend Profile for Juan Dela Cruz" }));

    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("This Profile is already suspended"));
    expect(input.value).toBe("Duplicate check");
  });
});
