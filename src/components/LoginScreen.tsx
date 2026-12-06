"use client";

import { useState } from "react";
import { isStandalone, startTelegramLogin } from "@/lib/web-login";
import { Button } from "./ui";

/** Вход вне Telegram: в браузере или в приложении, установленном на экран «Домой». */
export function LoginScreen({ message }: { message?: string }) {
  const [redirecting, setRedirecting] = useState(false);
  // Экран показывается только после входа на клиенте, поэтому window доступен
  const installed = isStandalone();

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-6 p-6 text-center">
      <div className="flex flex-col items-center gap-3">
        <div className="text-6xl">🐾</div>
        <h1 className="text-2xl font-semibold">CatsMap</h1>
        <p className="text-hint">Кормили ли котиков сегодня? Точки кормления и совместный график.</p>
      </div>

      <div className="flex flex-col gap-2">
        <Button
          disabled={redirecting}
          onClick={() => {
            setRedirecting(true);
            startTelegramLogin();
          }}
        >
          {redirecting ? "Открываем Telegram…" : "Войти через Telegram"}
        </Button>
        {message && <p className="text-sm text-danger">{message}</p>}
        <p className="text-sm text-hint">
          Тот же аккаунт, что и в мини-приложении бота: точки и отметки общие. Уведомления приходят от бота.
        </p>
      </div>

      {!installed && (
        <div className="rounded-2xl bg-section p-4 text-left text-sm">
          <p className="mb-1 font-medium">Установите как приложение</p>
          <p className="text-hint">
            iPhone: «Поделиться» → «На экран „Домой“». Android: меню ⋮ → «Установить приложение». Входить лучше уже
            из установленного приложения — на iPhone у него своя сессия.
          </p>
        </div>
      )}
    </div>
  );
}
