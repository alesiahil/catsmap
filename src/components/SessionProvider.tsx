"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { telegram } from "@/lib/telegram";
import { clearSession, loadSession, saveSession, takeLoginRedirect } from "@/lib/web-login";
import type { SessionUser } from "@/lib/types";
import { LoginScreen } from "./LoginScreen";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export type Api = {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;
  uploadPhoto(blob: Blob): Promise<string>;
};

/** Дольше этого запрос не ждём — лучше показать ошибку, чем бесконечное «Сохраняем…». */
const REQUEST_TIMEOUT_MS = 30_000;
const TIMEOUT_MESSAGE = "Сервер не ответил. Проверьте интернет и попробуйте ещё раз.";

function isTimeout(error: unknown) {
  return error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
}

type Session = { user: SessionUser; api: Api };

const StateContext = createContext<State>({ kind: "loading" });
const SessionContext = createContext<Session | null>(null);

/** Сессия для экранов внутри SessionGate. */
export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession вне SessionGate");
  return session;
}

function makeApi(token: string, onUnauthorized: () => void): Api {
  async function request<T>(path: string, init: RequestInit): Promise<T> {
    let response: Response;
    try {
      response = await fetch(path, {
        ...init,
        headers: { ...init.headers, authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new ApiError(0, isTimeout(error) ? TIMEOUT_MESSAGE : "Нет связи с сервером. Проверьте интернет.");
    }
    const body = await response.json().catch(() => ({}));
    if (response.status === 401) onUnauthorized();
    if (!response.ok) throw new ApiError(response.status, body.error ?? "Что-то пошло не так");
    return body as T;
  }

  const json = (method: string, body: unknown): RequestInit => ({
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });

  return {
    get: (path) => request(path, { method: "GET" }),
    post: (path, body) => request(path, json("POST", body)),
    patch: (path, body) => request(path, json("PATCH", body)),
    delete: (path) => request(path, { method: "DELETE" }),
    async uploadPhoto(blob) {
      // Файл идёт напрямую в хранилище по подписанной ссылке, минуя наш сервер
      const { path, uploadUrl } = await request<{ path: string; uploadUrl: string }>(
        "/api/uploads",
        json("POST", { contentType: blob.type || "image/jpeg" }),
      );
      try {
        const response = await fetch(uploadUrl, {
          method: "PUT",
          headers: { "content-type": blob.type || "image/jpeg" },
          body: blob,
          signal: AbortSignal.timeout(60_000),
        });
        if (!response.ok) throw new Error(String(response.status));
      } catch (error) {
        throw new ApiError(0, isTimeout(error) ? "Фото грузится слишком долго. Попробуйте ещё раз." : "Не удалось загрузить фото");
      }
      return path;
    },
  };
}

type State =
  | { kind: "loading" }
  | { kind: "ready"; token: string; user: SessionUser }
  // Вне Telegram и без сохранённой сессии — нужен «Вход через Telegram»
  | { kind: "login"; message?: string }
  | { kind: "error"; message: string };

async function authenticate(body: { initData?: string }) {
  const response = await fetch("/api/auth/telegram", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  if (!response.ok) throw new ApiError(response.status, json.error ?? "Не удалось войти");
  return json as { token: string; user: SessionUser; startParam?: string };
}

/**
 * Вход. В Telegram — по initData при каждом открытии.
 * В браузере / установленном приложении — «Вход через Telegram», сессия хранится на устройстве.
 * Всегда рендерит children; экраны ждут входа в SessionGate.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });

  const signIn = useCallback(async () => {
    const tg = telegram();
    if (tg) {
      tg.ready();
      tg.expand();
      try {
        const body = await authenticate({ initData: tg.initData });
        setState({ kind: "ready", token: body.token, user: body.user });

        // Ссылка-приглашение: t.me/<bot>?startapp=join_<token>
        const startParam = body.startParam;
        if (startParam?.startsWith("join_")) router.replace(`/join/${startParam.slice("join_".length)}`);
      } catch (error) {
        setState({ kind: "error", message: error instanceof Error ? error.message : "Не удалось войти" });
      }
      return;
    }

    try {
      // Возврат со входа через Telegram (OpenID Connect): сервер передал токен во фрагменте адреса
      const redirect = takeLoginRedirect();
      if (redirect && "error" in redirect) {
        setState({ kind: "login", message: redirect.error });
        return;
      }
      if (redirect) {
        const response = await fetch("/api/auth/me", { headers: { authorization: `Bearer ${redirect.token}` } });
        if (!response.ok) throw new ApiError(response.status, "Не удалось войти через Telegram. Попробуйте ещё раз.");
        const user = (await response.json()) as SessionUser;
        saveSession({ token: redirect.token, user });
        setState({ kind: "ready", token: redirect.token, user });
        return;
      }

      const stored = loadSession();
      if (stored) {
        setState({ kind: "ready", ...stored });
        return;
      }

      // Локальная разработка: сервер подставит тестового пользователя (DEV_FAKE_TELEGRAM_USER)
      const body = await authenticate({});
      setState({ kind: "ready", token: body.token, user: body.user });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setState({ kind: "login", message: error.message });
      else setState({ kind: "error", message: error instanceof Error ? error.message : "Не удалось войти" });
    }
  }, [router]);

  const onUnauthorized = useCallback(() => {
    if (telegram()) {
      void signIn();
    } else {
      clearSession();
      setState({ kind: "login", message: "Сессия истекла — войдите снова." });
    }
  }, [signIn]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- вход запускается один раз при открытии
    void signIn();
  }, [signIn]);

  const session = useMemo(
    () => (state.kind === "ready" ? { user: state.user, api: makeApi(state.token, onUnauthorized) } : null),
    [state, onUnauthorized],
  );

  return (
    <StateContext.Provider value={state}>
      <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
    </StateContext.Provider>
  );
}

/** Показывает экран только после входа; до этого — загрузка, экран входа или ошибка. */
export function SessionGate({ children }: { children: ReactNode }) {
  const state = useContext(StateContext);
  if (state.kind === "loading") return <FullScreenMessage emoji="🐾" text="Загружаем…" />;
  if (state.kind === "login") return <LoginScreen message={state.message} />;
  if (state.kind === "error") return <FullScreenMessage emoji="😿" text={state.message} />;
  return children;
}

export function FullScreenMessage({ emoji, text }: { emoji: string; text: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center text-hint">
      <div className="text-5xl">{emoji}</div>
      <p>{text}</p>
    </div>
  );
}
