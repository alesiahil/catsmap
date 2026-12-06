import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/server/env";
import { botId } from "@/server/telegram-auth";

/**
 * Начало «Входа через Telegram» вне Mini App: переход на oauth.telegram.org.
 * После подтверждения Telegram вернёт на returnTo с #tgAuthResult=<данные>.
 * Домен приложения должен быть привязан к боту: @BotFather → /setdomain.
 */
export function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const requested = request.nextUrl.searchParams.get("returnTo") ?? "/";
  // Возвращаем только на свой сайт
  const returnTo = new URL(requested, origin);
  if (returnTo.origin !== origin) returnTo.href = origin;

  const url = new URL("https://oauth.telegram.org/auth");
  url.searchParams.set("bot_id", botId(env().TELEGRAM_BOT_TOKEN));
  url.searchParams.set("origin", origin);
  url.searchParams.set("return_to", returnTo.href);
  // Разрешение боту писать пользователю — для уведомлений
  url.searchParams.set("request_access", "write");
  // NextResponse, а не Response.redirect: у последнего заголовки неизменяемые, и хостинг не может дописать свои
  return NextResponse.redirect(url, 302);
}
