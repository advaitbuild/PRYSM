"use client";

import { memo, useEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";

/**
 * Focus clock lives in a tiny external store so the per-second tick only
 * re-renders the clock displays, not the whole dashboard.
 */
let seconds = 25 * 60;
const listeners = new Set<() => void>();

export function setFocusClockSeconds(next: number) {
  seconds = Math.max(0, Math.floor(next));
  listeners.forEach((listener) => listener());
}

export function getFocusClockSeconds() {
  return seconds;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFocusClockSeconds() {
  return useSyncExternalStore(subscribe, getFocusClockSeconds, getFocusClockSeconds);
}

export const formatFocusTime = (total: number) =>
  `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

/** Invisible ticker: owns the interval, reports completion once. */
export function FocusTicker({
  running,
  onComplete,
}: {
  running: boolean;
  onComplete: () => void;
}) {
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (seconds <= 1) {
        setFocusClockSeconds(0);
        completeRef.current();
      } else {
        setFocusClockSeconds(seconds - 1);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);
  return null;
}

export const FocusTimeText = memo(function FocusTimeText() {
  const value = useFocusClockSeconds();
  return <>{formatFocusTime(value)}</>;
});

export const FocusRing = memo(function FocusRing({
  totalSeconds,
  running,
  label,
}: {
  totalSeconds: number;
  running: boolean;
  label: string;
}) {
  const value = useFocusClockSeconds();
  const progress = Math.min(
    100,
    Math.max(0, 100 - (value / Math.max(1, totalSeconds)) * 100),
  );
  return (
    <div
      className={`timer-ring ${running ? "is-running" : ""}`}
      style={{ "--p": progress } as CSSProperties}
    >
      <span>{formatFocusTime(value)}</span>
      <small>{label}</small>
    </div>
  );
});
