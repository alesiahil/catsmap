"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { telegram } from "@/lib/telegram";
import type { SessionUser } from "@/lib/types";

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
  uploadPhoto(blob: Blob): Promise<string>;
};

type Session = { user: SessionUser; api: Api };

const StateContext = createContext<State>({ kind: "loading" });
const SessionContext = createContext<Session | null>(null);

/** Сессия для экранов внутри SessionGate. */
export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession вне SessionGate");
  return session;
}

function makeApi(token: string): Api {
  async function request<T>(path: string, init: RequestInit): Promise<T> {
    const response = await fetch(path, {
      ...init,
      headers: { ...init.headers, authorization: `Bearer ${token}` },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new ApiError(response.status, body.error ?? "Что-то пошло не так");
    return body as T;
  }

  return {
    get: (path) => request(path, { method: "GET" }),
    post: (path, body) =>
      request(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body ?? {}),
      }),
    async uploadPhoto(blob) {
      const form = new FormData();
      form.append("file", blob, "photo.jpg");
      const { path } = await request<{ path: string }>("/api/uploads", { method: "POST", body: form });
      return path;
    },
  };
}

type State =
  | { kind: "loading" }
  | { kind: "ready"; token: string; user: SessionUser }
  | { kind: "error"; message: string };

/** Вход через Telegram initData. Всегда рендерит children; экраны ждут входа в SessionGate. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });

  const signIn = useCallback(async () => {
    const tg = telegram();
    tg?.ready();
    tg?.expand();
    try {
      const response = await fetch("/api/auth/telegram", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ initData: tg?.initData }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Не удалось войти");
      setState({ kind: "ready", token: body.token, user: body.user });

      // Ссылка-приглашение: t.me/<bot>?startapp=join_<token>
      const startParam: string | undefined = body.startParam;
      if (startParam?.startsWith("join_")) router.replace(`/join/${startParam.slice("join_".length)}`);
    } catch (error) {
      setState({ kind: "error", message: error instanceof Error ? error.message : "Не удалось войти" });
    }
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- вход запускается один раз при открытии
    void signIn();
  }, [signIn]);

  const session = useMemo(
    () => (state.kind === "ready" ? { user: state.user, api: makeApi(state.token) } : null),
    [state],
  );

  return (
    <StateContext.Provider value={state}>
      <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
    </StateContext.Provider>
  );
}

/** Показывает экран только после входа; до этого — загрузка или ошибка входа. */
export function SessionGate({ children }: { children: ReactNode }) {
  const state = useContext(StateContext);
  if (state.kind === "loading") return <FullScreenMessage emoji="🐾" text="Загружаем…" />;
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
