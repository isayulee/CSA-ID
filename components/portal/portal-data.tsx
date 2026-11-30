"use client";

import { useEffect, useState, type ReactNode } from "react";
import styles from "./portal.module.css";

export async function portalRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    const result: unknown = await response.json().catch(() => null);
    const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
      ? result.error : "Try again in a moment.";
    throw new Error(message);
  }
  return response.json();
}

export function PortalData<T>({ label, load, children }: {
  label: string;
  load: (signal: AbortSignal) => Promise<T>;
  children: (data: T) => ReactNode;
}) {
  const [result, setResult] = useState<{ load: typeof load; data: T } | { load: typeof load; failed: true }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setResult({ load, data }); },
      () => { if (!controller.signal.aborted) setResult({ load, failed: true }); },
    );
    return () => controller.abort();
  }, [attempt, load]);

  if (!result || result.load !== load) return <p role="status">Loading {label}…</p>;
  if ("failed" in result) return <div className={styles.panel}>
    <p role="alert">Could not load {label}.</p>
    <button className={styles.secondary} type="button" onClick={() => { setResult(undefined); setAttempt(attempt + 1); }}>Try again</button>
  </div>;
  return children(result.data);
}
