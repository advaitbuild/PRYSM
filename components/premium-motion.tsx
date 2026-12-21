"use client";

import { useEffect, useRef, useState } from "react";

/** Elegant skeleton shell in theme colours — replaces blank/loading states. */
export function SkeletonView({ label = "Loading" }: { label?: string }) {
  return (
    <div className="skeleton-view" role="status" aria-label={label}>
      <div className="skeleton-line skeleton-eyebrow" />
      <div className="skeleton-line skeleton-title" />
      <div className="skeleton-line skeleton-subtitle" />
      <div className="skeleton-grid">
        <div className="skeleton-card" />
        <div className="skeleton-card" />
        <div className="skeleton-card" />
        <div className="skeleton-card" />
      </div>
      <div className="skeleton-panel">
        <div className="skeleton-line skeleton-row" />
        <div className="skeleton-line skeleton-row" />
        <div className="skeleton-line skeleton-row short" />
      </div>
    </div>
  );
}

export function SkeletonShell() {
  return (
    <main className="skeleton-shell" role="status" aria-label="Loading your workspace">
      <div className="skeleton-rail" aria-hidden="true">
        <div className="skeleton-dot" />
        <div className="skeleton-dot" />
        <div className="skeleton-dot" />
        <div className="skeleton-dot" />
        <div className="skeleton-dot" />
      </div>
      <div className="skeleton-main">
        <div className="skeleton-line skeleton-eyebrow" />
        <div className="skeleton-line skeleton-title" />
        <div className="skeleton-line skeleton-subtitle" />
        <div className="skeleton-grid">
          <div className="skeleton-card" />
          <div className="skeleton-card" />
          <div className="skeleton-card" />
          <div className="skeleton-card" />
        </div>
        <div className="skeleton-panel">
          <div className="skeleton-line skeleton-row" />
          <div className="skeleton-line skeleton-row" />
          <div className="skeleton-line skeleton-row short" />
        </div>
      </div>
    </main>
  );
}

/**
 * Animated figure in clean tabular Inter — numbers ease to their value.
 * Respects prefers-reduced-motion by snapping instantly.
 */
export function AnimatedNumber({
  value,
  format,
  className,
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const from = fromRef.current;
    if (from === value) { setDisplay(value); return; }
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      fromRef.current = value;
      setDisplay(value);
      return;
    }
    const start = performance.now();
    const duration = 650;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const current = from + (value - from) * eased;
      setDisplay(current);
      if (p < 1) rafRef.current = requestAnimationFrame(tick);
      else fromRef.current = value;
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value]);

  const rounded = Math.round(display);
  return <span className={`figure-number ${className ?? ""}`}>{format ? format(rounded) : rounded.toLocaleString("en-IN")}</span>;
}
