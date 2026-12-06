import { z } from "zod";
import { db } from "@/server/db";
import { devLoginAllowed, env } from "@/server/env";
import { check, checkOk, handler, HttpError } from "@/server/http";
import { createSessionToken } from "@/server/session";
import { verifyInitData, verifyLoginData, type TelegramUser } from "@/server/telegram-auth";
import type { SessionUser } from "@/lib/types";

const DEV_USER: TelegramUser = { id: 1_000_001, first_name: "Тестовый", last_name: "Кормящий", username: "dev_feeder" };

const bodySchema = z.object({
  // Mini App внутри Telegram
  initData: z.string().optional(),
  // «Вход через Telegram» в браузере / установленном приложении
  loginData: z.record(z.string(), z.union([z.string(), z.number()]).transform(String)).optional(),
});

export const POST = handler(async (request: Request) => {
  const { initData, loginData } = bodySchema.parse(await request.json());

  let tgUser: TelegramUser;
  let startParam: string | undefined;
  // Вне Telegram токен хранится на устройстве — живёт дольше, чтобы не входить каждый день
  let expiresIn: "12h" | "30d" = "12h";
  if (initData) {
    const verified = verifyInitData(initData, env().TELEGRAM_BOT_TOKEN);
    if (!verified) throw new HttpError(401, "Не удалось проверить данные Telegram");
    tgUser = verified.user;
    startParam = verified.startParam;
  } else if (loginData) {
    const verified = verifyLoginData(loginData, env().TELEGRAM_BOT_TOKEN);
    if (!verified) throw new HttpError(401, "Не удалось проверить вход через Telegram");
    tgUser = verified;
    expiresIn = "30d";
  } else if (devLoginAllowed()) {
    tgUser = DEV_USER;
  } else {
    throw new HttpError(401, "Войдите через Telegram");
  }

  const user = check(
    await db()
      .from("users")
      .upsert(
        {
          telegram_id: tgUser.id,
          display_name: [tgUser.first_name, tgUser.last_name].filter(Boolean).join(" "),
          username: tgUser.username ?? null,
          photo_url: tgUser.photo_url ?? null,
        },
        { onConflict: "telegram_id" },
      )
      .select("id, display_name, username")
      .single(),
  );

  // Пилот: каждый пользователь видит демо-точки, пока не создаст свои
  if (env().DEMO_AUTO_JOIN === "1") {
    const demoPoints = check(await db().from("points").select("id").eq("is_demo", true));
    if (demoPoints.length > 0) {
      checkOk(
        await db()
          .from("point_members")
          .upsert(
            demoPoints.map((p) => ({ point_id: p.id, user_id: user.id, role: "member" })),
            { onConflict: "point_id,user_id", ignoreDuplicates: true },
          ),
      );
    }
  }

  const sessionUser: SessionUser = { id: user.id, displayName: user.display_name, username: user.username };
  return Response.json({ token: await createSessionToken(user.id, expiresIn), user: sessionUser, startParam });
});
