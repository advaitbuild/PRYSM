"use client";
import { useEffect } from "react";
export default function PWARegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // updateViaCache:"none" stops a stale sw.js (and its old static
    // cache) from surviving deploys on iPhone Safari.
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then(registration => registration.update())
      .catch(() => undefined);
  }, []);
  return null;
}
