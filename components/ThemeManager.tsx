"use client";
import { useEffect } from "react";
import { applyTheme, readTheme, THEME_EVENT } from "@/lib/theme";

export default function ThemeManager() {
  useEffect(() => {
    const apply = () => {
      const { variant, mode } = readTheme();
      applyTheme(variant, mode);
    };
    apply();
    window.addEventListener("storage", apply);
    window.addEventListener(THEME_EVENT, apply);
    return () => {
      window.removeEventListener("storage", apply);
      window.removeEventListener(THEME_EVENT, apply);
    };
  }, []);
  return null;
}
