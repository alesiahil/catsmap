import type { MetadataRoute } from "next";

/** Манифест для установки на экран «Домой» (вне Telegram). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CatsMap — кормим котиков",
    short_name: "CatsMap",
    description: "Кормили ли котиков сегодня? Точки кормления и совместный график.",
    lang: "ru",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#2481cc",
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
