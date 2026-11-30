"use client";

import { useSyncExternalStore } from "react";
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

