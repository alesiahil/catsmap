import { z } from "zod";
import { devLoginAllowed, env } from "@/server/env";
import { handler, HttpError } from "@/server/http";
import { createSessionToken } from "@/server/session";
import { verifyInitData, type TelegramUser } from "@/server/telegram-auth";
import { upsertTelegramUser } from "@/server/users";

const DEV_USER: TelegramUser = { id: 1_000_001, first_name: "Тестовый", last_name: "Кормящий", username: "dev_feeder" };

const bodySchema = z.object({ initData: z.string().optional() });

/** Вход в Mini App по initData. Вход на сайте — через /api/auth/telegram/login (OpenID Connect). */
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
    throw new HttpError(401, "Войдите через Telegram");
  }

  const user = await upsertTelegramUser(tgUser);
  return Response.json({ token: await createSessionToken(user.id), user, startParam });
});
