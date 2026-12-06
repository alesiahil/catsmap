import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Suspense } from "react";
import { FullScreenMessage, SessionProvider } from "@/components/SessionProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "CatMap",
  description: "Кормили ли котиков сегодня? Точки кормления и совместный график.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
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
      </body>
    </html>
  );
}
