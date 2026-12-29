"use client";

import { useEffect } from "react";

/**
 * Browser-zoom compensation for app chrome.
 *
 * At 125% browser zoom the sidebar dock and top bar grow 25% and
 * dominate the screen while content is squeezed. Priyansh wants the
 * opposite: chrome stays near its 100% physical size (at most ~5%
 * bigger) and the content/empty space fills out.
 *
 * Detection: on desktop browsers window.outerWidth is reported in
 * unzoomed CSS pixels while innerWidth shrinks with zoom, so their
 * ratio tracks the zoom level (1.25 at 125%). Pinch zoom on touch
 * devices does not change this ratio and is left alone; compensation
 * also only applies with a fine pointer above phone widths.
 *
 * Publishes --chrome-scale (<=1) and data-zoom-compensated on <html>;
 * app/styles/zoom.css counter-scales the chrome with it.
 */
export default function ZoomCompensation() {
  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)");
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const root = document.documentElement;
        const zoom =
          window.innerWidth > 0 ? window.outerWidth / window.innerWidth : 1;
        const active =
          fine.matches && window.innerWidth > 760 && zoom > 1.06 && zoom < 2.6;
        if (!active) {
          root.style.removeProperty("--chrome-scale");
          root.style.removeProperty("--browser-zoom");
          delete root.dataset.zoomCompensated;
          return;
        }
        // Allow chrome to grow at most ~5% physically vs 100% zoom.
        const scale = Math.min(1, Math.max(0.55, 1.05 / zoom));
        root.style.setProperty("--chrome-scale", scale.toFixed(4));
        root.style.setProperty("--browser-zoom", zoom.toFixed(3));
        root.dataset.zoomCompensated = "true";
      });
    };
    update();
    window.addEventListener("resize", update);
    window.visualViewport?.addEventListener("resize", update);
    fine.addEventListener?.("change", update);
    // devicePixelRatio changes fire this when zoom crosses a step.
    let dprQuery: MediaQueryList | null = null;
    const watchDpr = () => {
      dprQuery?.removeEventListener?.("change", onDpr);
      dprQuery = window.matchMedia(
        `(resolution: ${window.devicePixelRatio}dppx)`,
      );
      dprQuery.addEventListener?.("change", onDpr);
    };
    const onDpr = () => {
      update();
      watchDpr();
    };
    watchDpr();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("resize", update);
      fine.removeEventListener?.("change", update);
      dprQuery?.removeEventListener?.("change", onDpr);
      const root = document.documentElement;
      root.style.removeProperty("--chrome-scale");
      root.style.removeProperty("--browser-zoom");
      delete root.dataset.zoomCompensated;
    };
  }, []);
  return null;
}
