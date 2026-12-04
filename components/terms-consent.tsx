"use client";

import { useId } from "react";
import styles from "./terms-consent.module.css";

export type TermsStatus = { version: string; accepted: boolean };

/** The accept step a User sees before publishing while they have not accepted the current Terms version. */
export function TermsConsent({ version, checked, disabled, onChange }: { version: string; checked: boolean; disabled: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className={styles.consent}>
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <label htmlFor={id}>
        <span>I have read and accept the <a href="/terms" target="_blank" rel="noopener">Terms of Use</a> (version {version}) and the <a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a>.</span>
        <small>Publishing needs this once, and again whenever the Terms change.</small>
      </label>
    </div>
  );
}

/** Records acceptance of `version` for the signed-in User. Resolves to the route's error message, or null once accepted. */
export async function acceptTerms(version: string): Promise<string | null> {
  try {
    const response = await fetch("/api/profile/terms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version }) });
    if (response.ok) return null;
    const result = await response.json().catch(() => ({})) as { error?: string };
    return result.error || "Your acceptance of the Terms could not be saved";
  } catch {
    return "Check your connection and try again.";
  }
}
