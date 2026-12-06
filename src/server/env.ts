import "server-only";
import { z } from "zod";

const schema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().min(1),
  TELEGRAM_BOT_USERNAME: z.string().min(1),
  SUPABASE_URL: z.url(),
  SUPABASE_SECRET_KEY: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  DEV_FAKE_TELEGRAM_USER: z.string().optional(),
  DEMO_AUTO_JOIN: z.string().optional(),
});

let cached: z.infer<typeof schema> | undefined;

export function env() {
  if (!cached) {
    const result = schema.safeParse(process.env);
    // Обычная ошибка (→ 500), а не ZodError (→ 400 с подробностями): названия ключей наружу не отдаём
    if (!result.success) throw new Error(`Не заданы переменные окружения: ${result.error.issues.map((i) => i.path.join(".")).join(", ")}`);
    cached = result.data;
  }
  return cached;
}

/** Вход без Telegram — только в локальной разработке. */
export function devLoginAllowed() {
  return process.env.NODE_ENV !== "production" && env().DEV_FAKE_TELEGRAM_USER === "1";
}
