import { connection } from "next/server";
import { envProblems } from "@/server/env";

/** Проверка настройки сервера после деплоя: какие переменные окружения не заданы или неверны (без значений). */
export async function GET() {
  // Читать окружение в момент запроса, а не при сборке
  await connection();
  const problems = envProblems();
  return Response.json({ ok: problems.length === 0, problems }, { status: problems.length === 0 ? 200 : 500 });
}
