"use client";
import { useEffect } from "react";
export default function ThemeManager() {
  useEffect(() => {
    const apply = () => {
      const saved = window.localStorage.getItem("prysm-theme");
      document.documentElement.dataset.theme = saved === "dark" ? "dark" : "light";
    };
    apply();
    window.addEventListener("storage", apply);
    return () => window.removeEventListener("storage", apply);
  }, []);
  return null;
}
