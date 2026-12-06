import { NextResponse, type NextRequest } from "next/server";
import { createSessionToken } from "@/server/session";
import { CALLBACK_PATH, finishLogin, FLOW_COOKIE, type LoginFlow } from "@/server/telegram-oidc";
import { upsertTelegramUser } from "@/server/users";

/**
 * Возврат с oauth.telegram.org. Проверяет state, получает пользователя и отдаёт клиенту сессию
 * во фрагменте адреса (#session=…): фрагмент не уходит на сервер и в логи.
 */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const params = request.nextUrl.searchParams;
  const flow = readFlow(request.cookies.get(FLOW_COOKIE)?.value);
  const back = (fragment: string) => {
    const response = NextResponse.redirect(new URL(`${flow?.returnTo ?? "/"}#${fragment}`, origin));
    response.cookies.set(FLOW_COOKIE, "", { path: CALLBACK_PATH, maxAge: 0 });
    return response;
  };

  if (params.get("error")) return back("loginError=cancelled");
  const code = params.get("code");
  if (!flow || !code || params.get("state") !== flow.state) return back("loginError=expired");

  try {
    const tgUser = await finishLogin(code, flow.verifier, origin);
    const user = await upsertTelegramUser(tgUser);
    // Вне Telegram токен хранится на устройстве — живёт дольше, чтобы не входить каждый день
    return back(`session=${await createSessionToken(user.id, "30d")}`);
  } catch (error) {
    console.error(error);
    return back("loginError=failed");
  }
}

function readFlow(value: string | undefined): LoginFlow | null {
  try {
    return value ? (JSON.parse(value) as LoginFlow) : null;
  } catch {
    return null;
  }
}
