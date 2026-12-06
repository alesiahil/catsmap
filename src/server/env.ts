import "server-only";
import { z } from "zod";

const schema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().min(1),
  // Без @ и ссылки: BotCatMap_bot. Из него строятся ссылки-приглашения t.me/<бот>?startapp=…
  // Формат проверяет только /api/health: неверное имя ломает приглашения, но не должно ронять весь сайт
  TELEGRAM_BOT_USERNAME: z.string().min(1),
  // Вход на сайте (OpenID Connect): @BotFather → бот → Login Widget → Client Secret. Без него работает только Mini App
  TELEGRAM_LOGIN_CLIENT_SECRET: z.string().optional(),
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
    // Обычная ошибка (→ 500), а не ZodError (→ 400 с подробностями для клиента)
    if (!result.success) throw new Error(`Переменные окружения с ошибками: ${envProblems().map((p) => p.name).join(", ")}`);
    cached = result.data;
  }
  return cached;
}

/** Какие переменные не заданы или заданы неверно — только названия и причина, без значений. */
export function envProblems() {
  const result = schema.safeParse(process.env);
  const username = process.env.TELEGRAM_BOT_USERNAME;
  const usernameProblem =
    username && !/^[A-Za-z0-9_]{5,32}$/.test(username)
      ? [{ name: "TELEGRAM_BOT_USERNAME", reason: "неверный формат (нужно имя бота без @ и звёздочек, например BotCatMap_bot)" }]
      : [];
  if (result.success) return usernameProblem;
  return [...usernameProblem, ...result.error.issues.map((issue) => {
    const name = issue.path.join(".");
    const reason =
      process.env[name] === undefined
        ? "не задана"
        : issue.code === "too_small"
          ? "слишком короткое значение"
          : issue.code === "invalid_format"
            ? `неверный формат (нужен адрес https://…): ${formatHints(process.env[name])}`
            : "неверное значение";
    return { name, reason };
  })];
}

/** Вход без Telegram — только в локальной разработке. */
export function devLoginAllowed() {
  return process.env.NODE_ENV !== "production" && env().DEV_FAKE_TELEGRAM_USER === "1";
}

/** Подсказки, что не так с адресом, — без самого значения. */
function formatHints(value: string) {
  const hints = [`длина ${value.length}`];
  if (value !== value.trim()) hints.push("пробелы или перенос строки по краям");
  if (/["'«»“”]/.test(value)) hints.push("кавычки");
  if (value.includes("=")) hints.push("знак = (скопировано вместе с названием?)");
  if (!value.trim().startsWith("https://")) hints.push("начинается не с https://");
  return hints.join(", ");
}
