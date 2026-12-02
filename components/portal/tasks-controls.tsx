"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { portalRequest } from "./portal-data";
import styles from "./tasks.module.css";

export function useTaskChanges(basePath = "/api/portal/tasks") {
  const router = useRouter();
  const active = useRef(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [result, setResult] = useState<{ message: string; failed: boolean; target?: string } | null>(null);
  async function change(endpoint: string, payload: object, { nextPage, onSaved, feedback }: {
    nextPage?: string;
    onSaved?: () => void;
    feedback?: { target: string; success: string };
  } = {}) {
    if (active.current || refreshing) return false;
    active.current = true;
    setSaving(true);
    setResult(null);
    try {
      await portalRequest(`${basePath}/${endpoint}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      setResult({ message: feedback?.success ?? "Saved.", failed: false, target: feedback?.target });
      onSaved?.();
      startTransition(() => {
        if (nextPage) router.push(nextPage);
        router.refresh();
      });
      return true;
    } catch (error) {
      setResult({ message: error instanceof Error ? error.message : "Try again.", failed: true, target: feedback?.target });
      return false;
    } finally {
      active.current = false;
      setSaving(false);
    }
  }
  return { change, busy: saving || refreshing, clearStatus: () => setResult(null),
    statusTarget: result?.target, status: result && <p role={result.failed ? "alert" : "status"}>{result.message}</p> };
}

export function NameForm({ label, button, initial, maxLength, disabled, primary, submit }: {
  label: string; button: string; initial?: string; maxLength: number; disabled: boolean; primary?: boolean;
  submit: (name: string) => Promise<boolean>;
}) {
  return <form className={styles.nameForm} onSubmit={async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get("name"));
    if (await submit(name.trim()) && initial === undefined && new FormData(form).get("name") === name) form.reset();
  }}>
    <label>{label} <input name="name" defaultValue={initial} maxLength={maxLength} required /></label>
    <button className={primary ? styles.primary : undefined} disabled={disabled}>{button}</button>
  </form>;
}
