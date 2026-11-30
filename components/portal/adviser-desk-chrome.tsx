"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import styles from "./adviser-desk.module.css";

const themeKey = "csa-adviser-desk-theme";
const themeListeners = new Set<() => void>();
let darkPreference: boolean | undefined;

function watchTheme(listener: () => void) {
  themeListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== themeKey) return;
    darkPreference = undefined;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    themeListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function isDark() {
  if (darkPreference !== undefined) return darkPreference;
  try { return localStorage.getItem(themeKey) === "dark"; } catch { return false; }
}

function setDark(dark: boolean) {
  darkPreference = dark;
  try { localStorage.setItem(themeKey, dark ? "dark" : "light"); } catch { /* Keep the in-memory choice. */ }
  themeListeners.forEach((listener) => listener());
}

const lightTheme = () => false;

export function useAdviserDeskTheme() {
  return useSyncExternalStore(watchTheme, isDark, lightTheme);
}

export function AdviserDeskTheme({ dark }: { dark: boolean }) {
  return <button className={styles.theme} type="button" aria-pressed={dark} aria-label="Dark mode" onClick={() => setDark(!dark)}>
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 13a8 8 0 0 1-9-9 8 8 0 1 0 9 9Z" />
    </svg>
    <span>Dark mode</span>
  </button>;
}

export function AdviserDeskMark() {
  return <span className={styles.mark} aria-hidden="true"><i /><i /><i /><i /></span>;
}

export function AdviserDeskPattern() {
  return <div className={styles.sidePattern} aria-hidden="true">
    {Array.from({ length: 8 }, (_, index) => <AdviserDeskMark key={index} />)}
  </div>;
}

function ManilaClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const refresh = () => setNow(new Date());
    refresh();
    const timer = window.setInterval(refresh, 15_000);
    return () => window.clearInterval(timer);
  }, []);
  if (!now) return <time className={styles.clock}>Manila time</time>;
  const date = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric" }).format(now);
  const time = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }).format(now);
  return <time className={styles.clock} dateTime={now.toISOString()}>{date} <span aria-hidden="true">·</span> {time} PHT</time>;
}

export function AdviserDeskGreeting({ name }: { name?: string }) {
  const firstName = name?.trim().split(/\s+/)[0];

  return <header className={styles.greeting}>
    <div><ManilaClock /><h1>{firstName ? `Hello, ${firstName}.` : "Adviser Desk"}</h1></div>
    <div className={styles.greetingPattern} aria-hidden="true"><i /><i /><i /><i /></div>
  </header>;
}
