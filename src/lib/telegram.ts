// Минимальная обёртка над window.Telegram.WebApp (скрипт telegram-web-app.js подключён в layout).
// https://core.telegram.org/bots/webapps

type BackButton = {
  show(): void;
  hide(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
};

type WebApp = {
  initData: string;
  platform: string;
  colorScheme: "light" | "dark";
  ready(): void;
  expand(): void;
  BackButton: BackButton;
  HapticFeedback?: {
    impactOccurred(style: "light" | "medium" | "heavy"): void;
    notificationOccurred(type: "success" | "error" | "warning"): void;
  };
  openTelegramLink(url: string): void;
  showAlert(message: string): void;
  showConfirm(message: string, callback: (confirmed: boolean) => void): void;
};

declare global {
  interface Window {
    Telegram?: { WebApp?: WebApp };
  }
}

/** WebApp, только если страница действительно открыта внутри Telegram. */
export function telegram(): WebApp | null {
  const webApp = typeof window === "undefined" ? undefined : window.Telegram?.WebApp;
  return webApp && webApp.initData ? webApp : null;
}

export function haptic(type: "success" | "error" | "tap") {
  const h = telegram()?.HapticFeedback;
  if (!h) return;
  if (type === "tap") h.impactOccurred("light");
  else h.notificationOccurred(type);
}

/** Подтверждение действия: в Telegram — его диалог, вне Telegram — системный. */
export function confirmAction(message: string): Promise<boolean> {
  const tg = telegram();
  if (tg) return new Promise((resolve) => tg.showConfirm(message, resolve));
  return Promise.resolve(window.confirm(message));
}

/** Поделиться ссылкой: в Telegram — выбор чата, вне Telegram — системное меню «Поделиться» или копирование. */
export async function shareLink(url: string, text: string): Promise<"shared" | "copied"> {
  const tg = telegram();
  if (tg) {
    tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`);
    return "shared";
  }
  if (navigator.share) {
    try {
      await navigator.share({ url, text });
      return "shared";
    } catch (error) {
      // Пользователь закрыл меню — это не ошибка
      if (error instanceof DOMException && error.name === "AbortError") return "shared";
    }
  }
  await navigator.clipboard.writeText(url);
  return "copied";
}
