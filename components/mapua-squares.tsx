"use client";

import { useInView, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";

type MapuaSquaresProps = {
  className?: string;
  mode?: "static" | "ambient" | "cascade" | "drift";
};

const colors = [
  "red", "gold", "ink", "muted", "red", "gold",
  "muted", "ink", "gold", "red", "ink", "muted",
  "gold", "red", "muted", "gold", "ink", "red",
] as const;

export function MapuaSquares({ className = "", mode = "static" }: MapuaSquaresProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inView = useInView(containerRef, { amount: 0.1 });
  const prefersReducedMotion = useReducedMotion();
  const [pageVisible, setPageVisible] = useState(true);

  useEffect(() => {
    const syncVisibility = () => setPageVisible(document.visibilityState === "visible");
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => document.removeEventListener("visibilitychange", syncVisibility);
  }, []);

  const shouldAnimate = mode !== "static" && inView && pageVisible && !prefersReducedMotion;

  return (
    <div ref={containerRef} className={`mapuaSquares ${className}`} aria-hidden="true">
      {colors.map((color, index) => {
        const columns = mode === "cascade" ? 3 : 6;
        const row = Math.floor(index / columns);
        const col = index % columns;
        const waveDelay = (row + col) * 0.07;
        const lift = mode === "drift" ? (index % 2 === 0 ? -4 : 4) : mode === "cascade" ? -3 : -2.5;
        const shiftX = mode === "drift" ? (col % 2 === 0 ? 2 : -2) : 0;

        return (
          <m.span
            className={color}
            key={`${color}-${index}`}
            initial={false}
            animate={
              shouldAnimate
                ? {
                    y: [0, lift, 0],
                    x: shiftX ? [0, shiftX, 0] : 0,
                    scale: [1, color === "gold" || color === "red" ? 0.9 : 0.94, 1],
                    rotate: mode === "cascade" && (index % 5 === 0) ? [0, 90, 0] : 0,
                  }
                : { y: 0, x: 0, scale: 1, rotate: 0 }
            }
            transition={
              shouldAnimate
                ? {
                    duration: mode === "drift" ? 3.2 : 2.8,
                    delay: waveDelay,
                    ease: [0.16, 1, 0.3, 1],
                  }
                : { duration: 0.25 }
            }
          />
        );
      })}
    </div>
  );
}
