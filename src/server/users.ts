import "server-only";
import type { SessionUser } from "@/lib/types";
import { db } from "./db";
import { env } from "./env";
import { check, checkOk } from "./http";
import type { TelegramUser } from "./telegram-auth";

/** Создаёт или обновляет пользователя по telegram_id — общий аккаунт для Mini App и входа на сайте. */
export async function upsertTelegramUser(tgUser: TelegramUser): Promise<SessionUser> {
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

  return { id: user.id, displayName: user.display_name, username: user.username };
}
