// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PortalShell } from "@/components/portal/portal-shell";

afterEach(cleanup);

const desk = (showAdministration: boolean) =>
  render(<PortalShell area="kits" preview={false} showTasks showAdministration={showAdministration}><p>Kits</p></PortalShell>);

describe("Adviser Desk navigation", () => {
  it("links an Administrator to the Kit Draft reviews", () => {
    desk(true);
    const admin = screen.getByRole("navigation", { name: "Administration" });
    expect(admin.querySelector('a[href="/admin/kit-drafts"]')?.textContent).toBe("Kit Draft reviews");
  });

  it("hides the Kit Draft reviews link from a Peer Adviser who is not an Administrator", () => {
    desk(false);
    expect(screen.queryByRole("navigation", { name: "Administration" })).toBeNull();
    expect(document.querySelector('a[href="/admin/kit-drafts"]')).toBeNull();
  });
});
