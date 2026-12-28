"use client";

import { useEffect } from "react";

/**
 * Keyboard awareness: publishes the on-screen keyboard height as
 * --keyboard-inset on <html> so fixed bars, the music player, toasts
 * and the chat composer lift above the keyboard instead of hiding
 * behind it (iOS Safari does not shrink 100dvh for the keyboard).
 * Returns to 0px when the keyboard closes; no layout jump at rest.
 */
export default function KeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const inset = Math.max(
          0,
          Math.round(window.innerHeight - vv.height - vv.offsetTop),
        );
        // Ignore tiny browser-chrome wobble; real keyboards are >80px.
        const value = inset > 80 ? inset : 0;
        document.documentElement.style.setProperty(
          "--keyboard-inset",
          `${value}px`,
        );
        document.documentElement.dataset.keyboardOpen =
          value > 0 ? "true" : "false";
      });
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("orientationchange", update);
    return () => {
      cancelAnimationFrame(raf);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("orientationchange", update);
      document.documentElement.style.removeProperty("--keyboard-inset");
      delete document.documentElement.dataset.keyboardOpen;
    };
  }, []);
  return null;
}
