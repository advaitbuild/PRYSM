"use client";

import { memo, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { Check, Trash2 } from "lucide-react";
import { haptic } from "@/lib/premium";

/** Elegant empty state: one calm line, optional single action. */
export const EmptyState = memo(function EmptyState({
  title,
  text,
  actionLabel,
  onAction,
  exampleLabel,
  onExample,
}: {
  title?: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  exampleLabel?: string;
  onExample?: () => void;
}) {
  return (
    <div className="empty-state premium-empty" role="status">
      <svg className="fine-line-art" viewBox="0 0 92 64" aria-hidden="true">
        <path d="M8 52 C 26 52, 30 18, 46 18 C 62 18, 66 52, 84 52" />
        <circle cx="46" cy="14" r="4" />
        <path d="M18 58 H74" />
      </svg>
      {title ? <h4>{title}</h4> : null}
      <p>{text}</p>
      {actionLabel && onAction ? (
        <button type="button" className="outline-button premium-empty-action" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
      {exampleLabel && onExample ? (
        <button type="button" className="outline-button premium-empty-example" onClick={onExample}>
          Try an example · {exampleLabel}
        </button>
      ) : null}
    </div>
  );
});

/**
 * Phone swipe actions for list rows.
 * Swipe right -> primary action (e.g. complete), swipe left -> delete.
 * Vertical scrolling wins: a mostly-vertical gesture cancels the swipe.
 * Desktop/mouse is untouched; buttons inside keep working.
 */
export function SwipeRow({
  children,
  onSwipeRight,
  onSwipeLeft,
  rightLabel = "Done",
  leftLabel = "Delete",
  className = "",
}: {
  children: ReactNode;
  onSwipeRight?: () => void;
  onSwipeLeft?: () => void;
  rightLabel?: string;
  leftLabel?: string;
  className?: string;
}) {
  const [dx, setDx] = useState(0);
  const [settling, setSettling] = useState(false);
  const start = useRef<{ x: number; y: number; active: boolean; locked: boolean } | null>(null);
  const THRESHOLD = 72;

  const buzz = () => haptic("settle");

  const onTouchStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    start.current = { x: touch.clientX, y: touch.clientY, active: true, locked: false };
    setSettling(false);
  };

  const onTouchMove = (event: TouchEvent) => {
    const state = start.current;
    if (!state?.active) return;
    const touch = event.touches[0];
    const moveX = touch.clientX - state.x;
    const moveY = touch.clientY - state.y;
    if (!state.locked) {
      if (Math.abs(moveY) > 14 && Math.abs(moveY) > Math.abs(moveX)) {
        state.active = false;
        setDx(0);
        return;
      }
      if (Math.abs(moveX) > 12) state.locked = true;
      else return;
    }
    const allowed =
      (moveX > 0 && onSwipeRight) || (moveX < 0 && onSwipeLeft) ? moveX : moveX * 0.25;
    setDx(Math.max(-120, Math.min(120, allowed)));
  };

  const finish = () => {
    const state = start.current;
    start.current = null;
    setSettling(true);
    if (state?.locked && dx >= THRESHOLD && onSwipeRight) {
      buzz();
      onSwipeRight();
    } else if (state?.locked && dx <= -THRESHOLD && onSwipeLeft) {
      buzz();
      onSwipeLeft();
    }
    setDx(0);
  };

  return (
    <div className={`swipe-row ${className}`.trim()}>
      <div className="swipe-row-under swipe-row-under-right" aria-hidden="true">
        <Check size={16} />
        <span>{rightLabel}</span>
      </div>
      <div className="swipe-row-under swipe-row-under-left" aria-hidden="true">
        <span>{leftLabel}</span>
        <Trash2 size={16} />
      </div>
      <div
        className="swipe-row-content"
        style={{
          transform: `translateX(${dx}px)`,
          transition: settling ? "transform 360ms cubic-bezier(.22,1.12,.36,1)" : "none",
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={finish}
        onTouchCancel={finish}
      >
        {children}
      </div>
    </div>
  );
}
