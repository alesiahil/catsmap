import { z } from "zod";
import { db } from "@/server/db";
import { devLoginAllowed, env } from "@/server/env";
import { check, checkOk, handler, HttpError } from "@/server/http";
import { createSessionToken } from "@/server/session";
import { verifyInitData, type TelegramUser } from "@/server/telegram-auth";
import type { SessionUser } from "@/lib/types";

const DEV_USER: TelegramUser = { id: 1_000_001, first_name: "Тестовый", last_name: "Кормящий", username: "dev_feeder" };

const bodySchema = z.object({ initData: z.string().optional() });

export const POST = handler(async (request: Request) => {
  const { initData } = bodySchema.parse(await request.json());

  let tgUser: TelegramUser;
  let startParam: string | undefined;
  if (initData) {
    const verified = verifyInitData(initData, env().TELEGRAM_BOT_TOKEN);
    if (!verified) throw new HttpError(401, "Не удалось проверить данные Telegram");
    tgUser = verified.user;
    startParam = verified.startParam;
  } else if (devLoginAllowed()) {
    tgUser = DEV_USER;
  } else {
    throw new HttpError(401, "Откройте приложение через Telegram");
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
  return Response.json({ token: await createSessionToken(user.id), user: sessionUser, startParam });
});
