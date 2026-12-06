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
  cached ??= schema.parse(process.env);
  return cached;
}

/** Вход без Telegram — только в локальной разработке. */
export function devLoginAllowed() {
  return process.env.NODE_ENV !== "production" && env().DEV_FAKE_TELEGRAM_USER === "1";
}
