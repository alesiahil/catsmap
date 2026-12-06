"use client";

import { useEffect } from "react";
import { telegram } from "@/lib/telegram";

/** Регистрирует service worker для установки на экран «Домой». Внутри Telegram не нужен. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || telegram() || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(console.error);
  }, []);
  return null;
}
