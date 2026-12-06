import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Suspense } from "react";
import { ServiceWorker } from "@/components/ServiceWorker";
import { FullScreenMessage, SessionProvider } from "@/components/SessionProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "CatsMap",
  description: "Кормили ли котиков сегодня? Точки кормления и совместный график.",
  applicationName: "CatsMap",
  // Установка на экран «Домой» в iOS (манифест — app/manifest.ts)
  appleWebApp: { capable: true, title: "CatsMap", statusBarStyle: "default" },
  icons: { apple: "/pwa-icon/180" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#2481cc",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      </head>
      <body className="min-h-dvh bg-bg text-text antialiased">
        <Suspense fallback={<FullScreenMessage emoji="🐾" text="Загружаем…" />}>
          <SessionProvider>{children}</SessionProvider>
        </Suspense>
        <ServiceWorker />
      </body>
    </html>
  );
}
