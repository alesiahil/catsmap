import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "./env";
import { botId, type TelegramUser } from "./telegram-auth";

/**
 * «Вход через Telegram» на сайте по OpenID Connect (code + PKCE).
 * https://core.telegram.org/bots/telegram-login
 * В @BotFather → бот → Login Widget → Allowed URLs должны быть адрес сайта и CALLBACK_PATH на нём.
 */

const ISSUER = "https://oauth.telegram.org";
const jwks = createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks.json`));

export const CALLBACK_PATH = "/api/auth/telegram/callback";
/** Cookie с state и code_verifier на время входа. */
export const FLOW_COOKIE = "tg_login";

export type LoginFlow = { state: string; verifier: string; returnTo: string };

function credentials() {
  const clientSecret = env().TELEGRAM_LOGIN_CLIENT_SECRET;
  if (!clientSecret) return null;
  return { clientId: botId(env().TELEGRAM_BOT_TOKEN), clientSecret };
}

export function loginConfigured() {
  return credentials() !== null;
}

const base64url = (buffer: Buffer) => buffer.toString("base64url");

/** Адрес страницы входа Telegram и данные, которые надо сохранить до возврата. */
export function createLoginRequest(origin: string, returnTo: string): { url: URL; flow: LoginFlow } {
  const creds = credentials();
  if (!creds) throw new Error("TELEGRAM_LOGIN_CLIENT_SECRET не задан");

  const flow: LoginFlow = { state: base64url(randomBytes(16)), verifier: base64url(randomBytes(32)), returnTo };
  const url = new URL(`${ISSUER}/auth`);
  url.searchParams.set("client_id", creds.clientId);
  url.searchParams.set("redirect_uri", origin + CALLBACK_PATH);
  url.searchParams.set("response_type", "code");
  // telegram:bot_access — бот сможет присылать уведомления
  url.searchParams.set("scope", "openid profile telegram:bot_access");
  url.searchParams.set("state", flow.state);
  url.searchParams.set("code_challenge", base64url(createHash("sha256").update(flow.verifier).digest()));
  url.searchParams.set("code_challenge_method", "S256");
  return { url, flow };
}

/** Обмен кода на id_token и проверка его подписи; возвращает пользователя Telegram. */
export async function finishLogin(code: string, verifier: string, origin: string): Promise<TelegramUser> {
  const creds = credentials();
  if (!creds) throw new Error("TELEGRAM_LOGIN_CLIENT_SECRET не задан");

  const response = await fetch(`${ISSUER}/token`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      authorization: `Basic ${Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64")}`,
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: origin + CALLBACK_PATH,
      client_id: creds.clientId,
      code_verifier: verifier,
    }),
  });
  const body = (await response.json().catch(() => ({}))) as { id_token?: string; error?: string };
  if (!response.ok || !body.id_token) throw new Error(`Telegram token: ${response.status} ${body.error ?? ""}`);

  const { payload } = await jwtVerify(body.id_token, jwks, { issuer: ISSUER, audience: creds.clientId });
  const claims = payload as { id?: number | string; sub?: string; name?: string; preferred_username?: string; picture?: string };

  // Telegram id — в claim id (scope profile); тот же, что в initData Mini App, поэтому аккаунт общий
  const id = Number(claims.id ?? claims.sub);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Telegram id_token без id пользователя");
  return {
    id,
    first_name: claims.name || claims.preferred_username || "Пользователь Telegram",
    username: claims.preferred_username,
    photo_url: claims.picture,
  };
}
