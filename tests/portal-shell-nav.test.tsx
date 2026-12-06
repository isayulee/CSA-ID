// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PortalShell } from "@/components/portal/portal-shell";

afterEach(cleanup);

const desk = (showAdministration: boolean, area: "kits" | "reports" = "kits") =>
  render(<PortalShell area={area} preview={false} showTasks showAdministration={showAdministration}><p>Content</p></PortalShell>);

describe("Adviser Desk navigation", () => {
  it("links an Administrator to Peer Adviser approvals, Kit Draft reviews, and Abuse Reports", () => {
    desk(true);
    const admin = screen.getByRole("navigation", { name: "Administration" });
    expect(admin.querySelector('a[href="/admin/peer-advisers"]')?.textContent).toBe("Peer Adviser approvals");
    expect(admin.querySelector('a[href="/admin/kit-drafts"]')?.textContent).toBe("Kit Draft reviews");
    expect(admin.querySelector('a[href="/admin"]')?.textContent).toBe("Abuse Reports");
  });

  it("marks Abuse Reports as the current page when area is reports", () => {
    desk(true, "reports");
    const admin = screen.getByRole("navigation", { name: "Administration" });
    expect(admin.querySelector('a[href="/admin"]')?.getAttribute("aria-current")).toBe("page");
    expect(admin.querySelector('a[href="/admin/peer-advisers"]')?.getAttribute("aria-current")).toBeNull();
    expect(admin.querySelector('a[href="/admin/kit-drafts"]')?.getAttribute("aria-current")).toBeNull();
  });

  it("hides all Administration links from a Peer Adviser who is not an Administrator", () => {
    desk(false);
    expect(screen.queryByRole("navigation", { name: "Administration" })).toBeNull();
    expect(document.querySelector('a[href="/admin/peer-advisers"]')).toBeNull();
    expect(document.querySelector('a[href="/admin/kit-drafts"]')).toBeNull();
    expect(document.querySelector('a[href="/admin"]')).toBeNull();
  });
});
