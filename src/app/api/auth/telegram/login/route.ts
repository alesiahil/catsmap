import { NextResponse, type NextRequest } from "next/server";
import { CALLBACK_PATH, createLoginRequest, FLOW_COOKIE, loginConfigured } from "@/server/telegram-oidc";

/** Начало «Входа через Telegram» на сайте: переход на oauth.telegram.org, возврат — на CALLBACK_PATH. */
export function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const requested = new URL(request.nextUrl.searchParams.get("returnTo") ?? "/", origin);
  // Возвращаем только на свой сайт
  const returnTo = requested.origin === origin ? requested.pathname + requested.search : "/";

  if (!loginConfigured()) return NextResponse.redirect(new URL(`${returnTo}#loginError=not_configured`, origin));

  const { url, flow } = createLoginRequest(origin, returnTo);
  // NextResponse, а не Response.redirect: у последнего заголовки неизменяемые, и хостинг не может дописать свои
  const response = NextResponse.redirect(url, 302);
  response.cookies.set(FLOW_COOKIE, JSON.stringify(flow), {
    httpOnly: true,
    secure: origin.startsWith("https://"),
    sameSite: "lax",
    path: CALLBACK_PATH,
    maxAge: 10 * 60,
  });
  return response;
}
