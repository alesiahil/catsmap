// Вход вне Telegram (браузер / установленное приложение): «Вход через Telegram» и сессия на устройстве.
// Внутри Mini App не используется — там вход по initData при каждом открытии.

import type { SessionUser } from "./types";

const STORAGE_KEY = "catsmap.session";

export type StoredSession = { token: string; user: SessionUser };

export function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as StoredSession;
    return tokenExpired(session.token) ? null : session;
  } catch {
    return null;
  }
}

export function saveSession(session: StoredSession) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(STORAGE_KEY);
}

/** Срок из JWT; подпись проверяет сервер, здесь только чтобы не ходить с заведомо истёкшим токеном. */
function tokenExpired(token: string) {
  const { exp } = JSON.parse(decodeBase64(token.split(".")[1])) as { exp?: number };
  return !exp || exp * 1000 < Date.now() + 60_000;
}

/** Переход на страницу входа Telegram; вернёт на текущий адрес. */
export function startTelegramLogin() {
  const returnTo = window.location.pathname + window.location.search;
  // Полный переход: API-маршрут перенаправит на oauth.telegram.org
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = `/api/auth/telegram/login?returnTo=${encodeURIComponent(returnTo)}`;
}

/**
 * Данные входа, если Telegram только что вернул пользователя (#tgAuthResult=<base64 JSON>).
 * Убирает их из адресной строки. undefined — возврата не было, null — вход отменён или данные битые.
 */
export function takeLoginResult(): Record<string, string | number> | null | undefined {
  const match = window.location.hash.match(/tgAuthResult=([^&]*)/);
  if (!match) return undefined;
  history.replaceState(null, "", window.location.pathname + window.location.search);
  try {
    const data = JSON.parse(decodeBase64(decodeURIComponent(match[1])));
    return data && typeof data === "object" && data.hash ? data : null;
  } catch {
    return null;
  }
}

/** base64 / base64url → строка UTF-8 (имена бывают на кириллице). */
function decodeBase64(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Открыто как установленное приложение (с экрана «Домой»). */
export function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
