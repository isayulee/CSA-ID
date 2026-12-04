import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "@/app/page";
import PrivacyPage from "@/app/privacy/page";
import TermsPage from "@/app/terms/page";
import { hasOwnerPlaceholders, PRIVACY, TERMS, TERMS_VERSION } from "@/lib/legal";
import { checkSlug } from "@/lib/profile-validation";

const render = (page: () => React.ReactElement) => renderToStaticMarkup(createElement(page));

describe("Terms and Privacy Policy pages", () => {
  it("shows the Terms with the version Users accept", () => {
    const html = render(TermsPage);
    expect(TERMS.version).toBe(TERMS_VERSION);
    expect(html).toContain(`Version ${TERMS_VERSION}`);
    expect(html).toContain(`Effective ${TERMS.effectiveDate}`);
  });

  it("lists every prohibition the Terms must carry", () => {
    const html = render(TermsPage);
    for (const prohibition of ["Impersonation", "Malicious links", "Illegal material", "Harassment", "Infringement"]) {
      expect(html).toContain(prohibition);
    }
  });

  it("shows the Privacy Policy with its version and date", () => {
    const html = render(PrivacyPage);
    expect(html).toContain(`Version ${PRIVACY.version}`);
    expect(html).toContain(`Effective ${PRIVACY.effectiveDate}`);
  });

  it("ships final text with no owner placeholders or draft notice", () => {
    expect(hasOwnerPlaceholders(TERMS)).toBe(false);
    expect(hasOwnerPlaceholders(PRIVACY)).toBe(false);
    expect(render(TermsPage)).not.toContain("nothing on this page is in force");
    expect(render(PrivacyPage)).not.toContain("nothing on this page is in force");
  });

  it("links both pages from the site footer", () => {
    const footer = render(Home).split("<footer")[1];
    expect(footer).toContain('href="/terms"');
    expect(footer).toContain('href="/privacy"');
  });

  it("keeps both addresses out of the Slug space", () => {
    expect(checkSlug("terms")).toMatchObject({ ok: false, reason: "reserved" });
    expect(checkSlug("privacy")).toMatchObject({ ok: false, reason: "reserved" });
  });
});
