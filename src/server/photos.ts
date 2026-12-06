import "server-only";
import { db, PHOTO_BUCKET } from "./db";

const URL_TTL_SECONDS = 60 * 60;

/** Подписанные ссылки на приватные фото. Возвращает map path → url. */
export async function signPhotoUrls(paths: (string | null | undefined)[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (unique.length === 0) return {};
  const { data, error } = await db().storage.from(PHOTO_BUCKET).createSignedUrls(unique, URL_TTL_SECONDS);
  if (error) throw new Error(error.message);
  return Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
}
