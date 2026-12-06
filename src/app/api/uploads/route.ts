import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db, PHOTO_BUCKET } from "@/server/db";
import { handler } from "@/server/http";
import { requireUserId } from "@/server/session";

const EXT = { "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png" } as const;
const bodySchema = z.object({ contentType: z.enum(["image/jpeg", "image/webp", "image/png"]) });

/**
 * Ссылка для загрузки фото напрямую в Storage — файл не идёт через наш сервер
 * (на хостинге у функций лимит времени, большие фото с телефона в него не укладывались).
 * Клиент заранее сжимает и перекодирует фото через canvas — это удаляет EXIF с GPS-координатами.
 * Размер (до 5 МБ) и тип проверяет bucket: supabase/migrations/20261207000000_photo_bucket_limits.sql.
 */
export const POST = handler(async (request: Request) => {
  const userId = await requireUserId(request);
  const { contentType } = bodySchema.parse(await request.json());

  const path = `${userId}/${randomUUID()}.${EXT[contentType]}`;
  const { data, error } = await db().storage.from(PHOTO_BUCKET).createSignedUploadUrl(path);
  if (error) throw new Error(error.message);
  return Response.json({ path, uploadUrl: data.signedUrl }, { status: 201 });
});
