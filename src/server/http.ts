import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = () => new HttpError(404, "Не найдено");
export const forbidden = () => new HttpError(403, "Нет доступа");

/** Оборачивает обработчик: ошибки валидации → 400, HttpError → свой код, остальное → 500. */
export function handler<Args extends unknown[]>(fn: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (error) {
      // Служебные ошибки Next.js (например, «маршрут динамический») должны дойти до фреймворка
      unstable_rethrow(error);
      if (error instanceof HttpError) {
        return Response.json({ error: error.message }, { status: error.status });
      }
      if (error instanceof z.ZodError) {
        return Response.json({ error: "Некорректные данные", issues: error.issues }, { status: 400 });
      }
      console.error(error);
      return Response.json({ error: "Ошибка сервера" }, { status: 500 });
    }
  };
}

type DbResult = { data: unknown; error: { message: string } | null };

/** Данные запроса к Supabase; бросает ошибку при неудаче или пустом ответе. */
export function check<R extends DbResult>(result: R): NonNullable<R["data"]> {
  if (result.error) throw new Error(result.error.message);
  if (result.data === null) throw new Error("Пустой ответ базы данных");
  return result.data as NonNullable<R["data"]>;
}

/** Для .maybeSingle(): отсутствие записи — нормальный результат (null). */
export function checkMaybe<R extends DbResult>(result: R): NonNullable<R["data"]> | null {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<R["data"]> | null;
}

/** Для записей без .select(): важен только успех операции. */
export function checkOk(result: DbResult): void {
  if (result.error) throw new Error(result.error.message);
}
