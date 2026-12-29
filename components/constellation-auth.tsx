"use client";

import { useEffect, useRef } from "react";

/**
 * Constellation sign-in backdrop (Priyansh's pick: crazy edition,
 * A · Ivory Editorial light). Stars stream in, gather into PRYSM,
 * react to the pointer, scatter on error and burst on success.
 * Canvas only — auth logic lives in the login page, untouched.
 * Respects prefers-reduced-motion (static starfield, no animation).
 */
export type ConstellationPhase = "idle" | "error" | "success";

type Star = {
  x: number; y: number; vx: number; vy: number;
  tx: number; ty: number; // letter target (or home point)
  r: number; hue: number; tw: number; letter: boolean;
};

const PALETTE_LIGHT = ["#6d5578", "#b08d4f", "#8a9a7b", "#4a3f55", "#c2a15c"];
const PALETTE_DARK = ["#d8c9a3", "#b7a6cc", "#e8e2d4", "#9db38f", "#c2a15c"];

function letterTargets(w: number, h: number, count: number) {
  const off = document.createElement("canvas");
  const scale = Math.min(w / 900, 1);
  off.width = Math.max(320, Math.floor(760 * scale));
  off.height = Math.floor(150 * scale) || 60;
  const ctx = off.getContext("2d");
  if (!ctx) return [] as { x: number; y: number }[];
  ctx.font = `600 ${Math.floor(118 * scale)}px Inter, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("PRYSM", off.width / 2, off.height / 2);
  const data = ctx.getImageData(0, 0, off.width, off.height).data;
  const pts: { x: number; y: number }[] = [];
  const step = 4;
  for (let y = 0; y < off.height; y += step) {
    for (let x = 0; x < off.width; x += step) {
      if (data[(y * off.width + x) * 4 + 3] > 128) pts.push({ x, y });
    }
  }
  // Shuffle + sample evenly so letters form uniformly.
  for (let i = pts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pts[i], pts[j]] = [pts[j], pts[i]];
  }
  const picked = pts.slice(0, count);
  const originX = w / 2 - off.width / 2;
  const originY = Math.max(56, h * 0.13) - off.height / 2;
  return picked.map((p) => ({ x: originX + p.x, y: originY + p.y }));
}

export default function ConstellationAuth({ phase }: { phase: ConstellationPhase }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<ConstellationPhase>(phase);
  const burstAtRef = useRef(0);

  useEffect(() => {
    phaseRef.current = phase;
    if (phase !== "idle") burstAtRef.current = performance.now();
  }, [phase]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dark = document.documentElement.dataset.theme === "dark";
    const palette = dark ? PALETTE_DARK : PALETTE_LIGHT;
    let w = 0, h = 0, raf = 0, stars: Star[] = [];
    const pointer = { x: -9999, y: -9999 };
    const start = performance.now();

    function build() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      canvas!.width = w * dpr; canvas!.height = h * dpr;
      canvas!.style.width = `${w}px`; canvas!.style.height = `${h}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const mobile = w < 640;
      const letterCount = mobile ? 420 : 800;
      const ambientCount = mobile ? 60 : 110;
      const targets = letterTargets(w, h, letterCount);
      stars = [];
      targets.forEach((t, i) => {
        stars.push({
          x: Math.random() * w, y: Math.random() * h,
          vx: 0, vy: 0, tx: t.x, ty: t.y,
          r: 0.9 + Math.random() * 0.9, hue: i % palette.length,
          tw: Math.random() * Math.PI * 2, letter: true,
        });
      });
      for (let i = 0; i < ambientCount; i++) {
        const x = Math.random() * w, y = Math.random() * h;
        stars.push({
          x, y, vx: (Math.random() - 0.5) * 0.12, vy: (Math.random() - 0.5) * 0.12,
          tx: x, ty: y, r: 0.6 + Math.random() * 1.3,
          hue: i % palette.length, tw: Math.random() * Math.PI * 2, letter: false,
        });
      }
    }

    function draw(now: number) {
      const t = (now - start) / 1000;
      const gather = Math.min(1, Math.max(0, (t - 0.15) / 1.6)); // entrance
      const ease = 1 - Math.pow(1 - gather, 3);
      const phaseNow = phaseRef.current;
      const sinceBurst = (now - burstAtRef.current) / 1000;
      ctx!.clearRect(0, 0, w, h);

      for (const s of stars) {
        if (!reduced) {
          if (phaseNow === "success" && sinceBurst < 1.2) {
            const cx = w / 2, cy = h / 2;
            const dx = s.x - cx, dy = s.y - cy;
            const d = Math.max(24, Math.hypot(dx, dy));
            s.vx += (dx / d) * 0.55; s.vy += (dy / d) * 0.55;
          } else if (phaseNow === "error" && sinceBurst < 0.7) {
            s.vx += (Math.random() - 0.5) * 0.9; s.vy += (Math.random() - 0.5) * 0.9;
          } else if (s.letter) {
            const k = 0.028 + ease * 0.05;
            s.vx += (s.tx - s.x) * k * 0.16;
            s.vy += (s.ty - s.y) * k * 0.16;
          }
          // Pointer gravity + linking handled below.
          const pdx = pointer.x - s.x, pdy = pointer.y - s.y;
          const pd = Math.hypot(pdx, pdy);
          if (pd < 170 && pd > 1) {
            const pull = (1 - pd / 170) * 0.045;
            s.vx += (pdx / pd) * pull; s.vy += (pdy / pd) * pull;
          }
          s.vx *= 0.9; s.vy *= 0.9;
          s.x += s.vx; s.y += s.vy;
          if (!s.letter) {
            if (s.x < 0) s.x = w; if (s.x > w) s.x = 0;
            if (s.y < 0) s.y = h; if (s.y > h) s.y = 0;
          }
        }
        const twinkle = reduced ? 0.85 : 0.62 + 0.38 * Math.sin(t * 1.7 + s.tw);
        ctx!.globalAlpha = (s.letter ? (0.35 + ease * 0.6) * (0.5 + twinkle * 0.5) : 0.5 * twinkle);
        ctx!.fillStyle = palette[s.hue];
        ctx!.beginPath();
        ctx!.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx!.fill();
      }

      // Constellation lines between near letter stars + to pointer.
      if (!reduced && ease > 0.55) {
        ctx!.lineWidth = 0.6;
        const lineAlpha = (ease - 0.55) * 0.5;
        for (let i = 0; i < stars.length; i += 2) {
          const a = stars[i];
          if (!a.letter) continue;
          for (let j = i + 2; j < Math.min(stars.length, i + 26); j += 2) {
            const b = stars[j];
            if (!b.letter) continue;
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d < 34) {
              ctx!.globalAlpha = lineAlpha * (1 - d / 34);
              ctx!.strokeStyle = palette[1];
              ctx!.beginPath(); ctx!.moveTo(a.x, a.y); ctx!.lineTo(b.x, b.y); ctx!.stroke();
            }
          }
          const pd = Math.hypot(pointer.x - a.x, pointer.y - a.y);
          if (pd < 150) {
            ctx!.globalAlpha = 0.28 * (1 - pd / 150);
            ctx!.strokeStyle = palette[0];
            ctx!.beginPath(); ctx!.moveTo(pointer.x, pointer.y); ctx!.lineTo(a.x, a.y); ctx!.stroke();
          }
        }
      }
      ctx!.globalAlpha = 1;
      if (!reduced && !document.hidden) raf = requestAnimationFrame(draw);
    }

    function onPointer(e: PointerEvent) { pointer.x = e.clientX; pointer.y = e.clientY; }
    function onLeave() { pointer.x = -9999; pointer.y = -9999; }
    function onVisibility() {
      if (!document.hidden && !reduced) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }
    }
    build();
    if (reduced) {
      // Static settled constellation.
      for (const s of stars) if (s.letter) { s.x = s.tx; s.y = s.ty; }
      draw(performance.now() + 4000);
    } else {
      raf = requestAnimationFrame(draw);
    }
    window.addEventListener("resize", build);
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", build);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} className="constellation-canvas constellation-depth" aria-hidden="true"
    onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5; const y = (e.clientY - r.top) / r.height - .5; e.currentTarget.style.transform = `translate(${x * -10}px, ${y * -8}px) scale(1.02)`; }}
    onPointerLeave={(e) => { e.currentTarget.style.transform = ""; }} />;
}
