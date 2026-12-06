import { randomUUID } from "node:crypto";
import { db, PHOTO_BUCKET } from "@/server/db";
import { handler, HttpError } from "@/server/http";
import { requireUserId } from "@/server/session";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = { "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png" } as const;

/**
 * Загрузка фото. Клиент заранее сжимает и перекодирует фото через canvas —
 * это удаляет EXIF с GPS-координатами. Здесь проверяем тип и размер.
 */
export const POST = handler(async (request: Request) => {
  const userId = await requireUserId(request);
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Файл не передан");
  if (file.size > MAX_BYTES) throw new HttpError(413, "Фото больше 5 МБ");
  const ext = ALLOWED[file.type as keyof typeof ALLOWED];
  if (!ext) throw new HttpError(415, "Поддерживаются JPEG, WebP и PNG");

  const path = `${userId}/${randomUUID()}.${ext}`;
  const { error } = await db().storage.from(PHOTO_BUCKET).upload(path, file, { contentType: file.type });
  if (error) throw new Error(error.message);
  return Response.json({ path }, { status: 201 });
});
