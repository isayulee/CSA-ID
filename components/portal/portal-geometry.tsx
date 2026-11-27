"use client";

import { useInView, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";
import styles from "./portal.module.css";

const tiles = [
  { row: 1, column: 3, color: "sand", shape: "square" },
  { row: 1, column: 5, color: "gold", shape: "circle" },
  { row: 2, column: 2, color: "sand", shape: "square" },
  { row: 2, column: 3, color: "red", shape: "circle" },
  { row: 2, column: 4, color: "sand", shape: "top-quarter" },
  { row: 2, column: 5, color: "sand", shape: "square" },
  { row: 3, column: 1, color: "red", shape: "circle" },
  { row: 3, column: 3, color: "sand", shape: "square" },
  { row: 3, column: 4, color: "gold", shape: "outer-quarter" },
  { row: 3, column: 5, color: "red", shape: "square" },
  { row: 4, column: 2, color: "sand", shape: "circle" },
  { row: 4, column: 4, color: "sand", shape: "inner-quarter" },
  { row: 4, column: 5, color: "sand", shape: "square" },
] as const;

export function PortalGeometry({ corner }: { corner: "sidebar" | "workspace" }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.01 });
  const prefersReducedMotion = useReducedMotion();
  const [pageVisible, setPageVisible] = useState(true);

  useEffect(() => {
    const syncVisibility = () => setPageVisible(document.visibilityState === "visible");
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => document.removeEventListener("visibilitychange", syncVisibility);
  }, []);

  const shouldAnimate = inView && pageVisible && !prefersReducedMotion;

  return (
    <div ref={ref} className={styles.cornerPattern} data-corner={corner} aria-hidden="true">
      <div className={styles.cornerTiles}>
        {tiles.map(({ row, column, color, shape }) => {
          const isQuarter = shape.includes("quarter");
          const isCircle = shape === "circle";
          const delay = (row + column) * 0.16;
          const shiftDir = (row + column) % 2 === 0 ? 1 : -1;

          return (
            <m.span
              key={`${row}-${column}`}
              data-color={color}
              data-shape={shape}
              style={{ gridRow: row, gridColumn: column }}
              initial={false}
              animate={
                shouldAnimate
                  ? isQuarter
                    ? {
                        rotate: [0, corner === "sidebar" ? 90 : -90, corner === "sidebar" ? 90 : -90, 0],
                        scale: [1, 0.9, 1],
                      }
                    : isCircle
                      ? {
                          scale: [1, 0.82, 1],
                          x: [0, 4 * shiftDir, 0],
                          y: [0, -4 * shiftDir, 0],
                        }
                      : {
                          x: [0, corner === "sidebar" ? 5 * shiftDir : -4 * shiftDir, 0],
                          y: [0, corner === "sidebar" ? -4 * shiftDir : 4 * shiftDir, 0],
                          scale: [1, 0.92, 1],
                        }
                  : { rotate: 0, scale: 1, x: 0, y: 0 }
              }
              transition={
                shouldAnimate
                  ? {
                      duration: isQuarter ? 4.8 : 3.8,
                      repeat: Infinity,
                      delay,
                      ease: [0.16, 1, 0.3, 1],
                    }
                  : { duration: 0.25 }
              }
            />
          );
        })}
      </div>
    </div>
  );
}
