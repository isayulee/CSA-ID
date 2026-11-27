"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import styles from "./prototype-switcher.module.css";

export type PrototypeVariantOption = {
  id: string;
  label: string;
};

type PrototypeSwitcherProps = {
  variants: readonly PrototypeVariantOption[];
  current: string;
  paramName?: string;
  ariaLabel?: string;
};

export function PrototypeSwitcher({
  variants,
  current,
  paramName = "variant",
  ariaLabel = "Prototype variant",
}: PrototypeSwitcherProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const currentIndex = Math.max(0, variants.findIndex((item) => item.id === current));
  const prevVariant = variants[(currentIndex - 1 + variants.length) % variants.length];
  const nextVariant = variants[(currentIndex + 1) % variants.length];
  const active = variants[currentIndex] ?? variants[0];

  const buildHref = (variantId: string) => {
    const params = new URLSearchParams(searchParams);
    params.set(paramName, variantId);
    return `${pathname}?${params.toString()}`;
  };

  const prevHref = buildHref(prevVariant.id);
  const nextHref = buildHref(nextVariant.id);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        !["ArrowLeft", "ArrowRight"].includes(event.key) ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        document.querySelector("dialog[open]") ||
        (event.target instanceof HTMLElement &&
          event.target.closest("input, textarea, select, [contenteditable]"))
      ) {
        return;
      }
      event.preventDefault();
      router.replace(event.key === "ArrowLeft" ? prevHref : nextHref, { scroll: false });
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [prevHref, nextHref, router]);

  if (process.env.NODE_ENV === "production") return null;

  return (
    <div
      className={styles.switcher}
      role="group"
      aria-label={ariaLabel}
    >
      <Link href={prevHref} replace scroll={false} aria-label={`Previous variant (${prevVariant.label})`}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 12H5m6-6-6 6 6 6" />
        </svg>
      </Link>
      <span className={styles.label} aria-live="polite">
        Prototype · <strong>{active.label}</strong>
      </span>
      <Link href={nextHref} replace scroll={false} aria-label={`Next variant (${nextVariant.label})`}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 12h15m-6-6 6 6-6 6" />
        </svg>
      </Link>
    </div>
  );
}
