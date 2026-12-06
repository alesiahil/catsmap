"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { catCoatBackground, catTitle, pointStatusView } from "@/lib/format";
import { compressPhoto } from "@/lib/photo";
import { telegram } from "@/lib/telegram";
import type { CatSummary, PointSummary } from "@/lib/types";
import { useSession } from "./SessionProvider";

// Длина истории при открытии приложения: если она не выросла, «назад» внутри приложения некуда
const startHistoryLength = typeof window === "undefined" ? 0 : window.history.length;

/**
 * «Назад» внутри приложения; если экран открыт первым (по ссылке-приглашению, из уведомления) — на карту,
 * а не закрытие мини-приложения.
 */
function useGoBack() {
  const router = useRouter();
  // Стабильная ссылка: кнопка Telegram переподписывается только при смене роутера
  return useCallback(() => (window.history.length > startHistoryLength ? router.back() : router.replace("/")), [router]);
}

/** Экран с заголовком. На вложенных экранах — кнопка «Назад» Telegram (или своя вне Telegram). */
export function Screen({ title, back = true, children, footer }: { title: ReactNode; back?: boolean; children: ReactNode; footer?: ReactNode }) {
  const goBack = useGoBack();
  const inTelegram = telegram() !== null;

  useEffect(() => {
    const tg = telegram();
    if (!tg || !back) return;
    tg.BackButton.show();
    tg.BackButton.onClick(goBack);
    return () => {
      tg.BackButton.offClick(goBack);
      tg.BackButton.hide();
    };
  }, [back, goBack]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <header className="flex items-center gap-2 px-4 pt-4 pb-2">
        {back && !inTelegram && (
          <button onClick={goBack} className="-ml-1 px-1 text-2xl text-link" aria-label="Назад">
            ‹
          </button>
        )}
        <h1 className="text-xl font-semibold">{title}</h1>
      </header>
      <main className="flex flex-1 flex-col gap-4 px-4 pb-6">{children}</main>
      {footer && <div className="sticky bottom-0 bg-bg px-4 pt-2 pb-(--bottom-inset)">{footer}</div>}
    </div>
  );
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" }) {
  const styles =
    variant === "primary" ? "bg-accent text-accent-text" : "bg-section text-link";
  return (
    <button
      {...props}
      className={`w-full rounded-xl px-4 py-3 text-base font-medium transition active:scale-[0.98] disabled:opacity-50 ${styles} ${className}`}
    />
  );
}

export function Section({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      {(title || action) && (
        <div className="flex items-center justify-between">
          {title && <h2 className="text-sm font-medium tracking-wide text-hint uppercase">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Кнопка-переключатель для быстрых отметок. */
export function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`rounded-full border px-4 py-2 text-sm transition active:scale-95 ${
        selected ? "border-accent bg-accent text-accent-text" : "border-hint/30 bg-section"
      }`}
    >
      {children}
    </button>
  );
}

export function StatusLine({ point }: { point: Pick<PointSummary, "status" | "lastFedAt" | "lastVisitAt"> }) {
  const view = pointStatusView(point);
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: view.color }} />
      {view.label}
    </span>
  );
}

export function CatAvatar({ cat, size = 64 }: { cat: Pick<CatSummary, "id" | "name" | "color" | "photoUrl">; size?: number }) {
  if (cat.photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- подписанные ссылки Supabase, оптимизация не нужна
    return <img src={cat.photoUrl} alt={catTitle(cat)} width={size} height={size} className="shrink-0 rounded-2xl object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-2xl text-white"
      style={{ width: size, height: size, background: catCoatBackground(cat.color), fontSize: size * 0.45 }}
      aria-label={catTitle(cat)}
    >
      🐈
    </div>
  );
}

/** Выбор фото с камеры/галереи: сжимает, удаляет EXIF, загружает. Возвращает путь в хранилище. */
/** Выбор и загрузка фото. onBusyChange — пока фото грузится, сохранять форму рано. */
export function PhotoPicker({
  onUploaded,
  onBusyChange,
  label = "📷 Добавить фото",
}: {
  onUploaded: (path: string | null) => void;
  onBusyChange?: (busy: boolean) => void;
  label?: string;
}) {
  const { api } = useSession();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "uploading" | "error">("idle");

  async function onChange(file: File | undefined) {
    if (!file) return;
    setState("uploading");
    onBusyChange?.(true);
    try {
      const blob = await compressPhoto(file);
      setPreview(URL.createObjectURL(blob));
      onUploaded(await api.uploadPhoto(blob));
      setState("idle");
    } catch {
      setState("error");
      onUploaded(null);
    } finally {
      onBusyChange?.(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element -- локальный blob-превью
        <img src={preview} alt="" className="h-16 w-16 rounded-xl object-cover" />
      )}
      <button type="button" onClick={() => input.current?.click()} className="rounded-xl bg-section px-4 py-3 text-sm text-link">
        {state === "uploading" ? "Загружаем…" : preview ? "Заменить фото" : label}
      </button>
      {state === "error" && <span className="text-sm text-danger">Не удалось загрузить</span>}
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => onChange(e.target.files?.[0])} />
    </div>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{children}</p>;
}

export function LoadingOrError({ error }: { error: string | null }) {
  return error ? <ErrorText>{error}</ErrorText> : <p className="py-8 text-center text-hint">Загружаем…</p>;
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-sm text-link">
      {children}
    </Link>
  );
}
