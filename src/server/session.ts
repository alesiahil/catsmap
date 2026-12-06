import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { env } from "./env";
import { HttpError } from "./http";

const secret = () => new TextEncoder().encode(env().SESSION_SECRET);

export async function createSessionToken(userId: string, expiresIn: "12h" | "30d" = "12h") {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(secret());
}

/** id пользователя из заголовка Authorization: Bearer <token>. */
export async function requireUserId(request: Request): Promise<string> {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) throw new HttpError(401, "Требуется вход");
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (!payload.sub) throw new Error("no sub");
    return payload.sub;
  } catch {
    throw new HttpError(401, "Сессия истекла");
  }
}
