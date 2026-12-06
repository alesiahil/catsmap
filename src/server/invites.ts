import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { env } from "./env";
import { check, checkMaybe, checkOk, HttpError } from "./http";

type InviteRow = { point_id: string; expires_at: string; point: { name: string } | null };

/** Ссылка-приглашение: открывает Mini App с параметром join_<код>. */
const inviteUrl = (code: string) => `https://t.me/${env().TELEGRAM_BOT_USERNAME}?startapp=join_${code}`;

/**
 * Создаёт приглашение в точки (участие пользователя проверяет вызывающий код).
 * Одна точка — обычный токен; несколько — строки с общим group_token.
 */
export async function createInvite(pointIds: string[], userId: string) {
  if (pointIds.length === 1) {
    const invite = check(
      await db().from("point_invites").insert({ point_id: pointIds[0], created_by: userId }).select("token, expires_at").single(),
    );
    return { url: inviteUrl(invite.token), expiresAt: invite.expires_at as string };
  }

  const group = randomBytes(12).toString("hex");
  const rows = check(
    await db()
      .from("point_invites")
      .insert(pointIds.map((pointId) => ({ point_id: pointId, created_by: userId, group_token: group })))
      .select("expires_at"),
  );
  return { url: inviteUrl(group), expiresAt: rows[0].expires_at as string };
}

/** Точки приглашения по коду из ссылки: токен одной точки или group_token нескольких. */
export async function loadInvitePoints(code: string): Promise<{ id: string; name: string }[]> {
  const select = "point_id, expires_at, point:points(name)";
  const single = checkMaybe(await db().from("point_invites").select(select).eq("token", code).maybeSingle()) as InviteRow | null;

  let rows: InviteRow[] = single ? [single] : [];
  if (!single) {
    const group = await db().from("point_invites").select(select).eq("group_token", code);
    // Нет колонки group_token (миграция не применена) — считаем, что приглашения нет
    rows = group.error ? [] : (group.data as unknown as InviteRow[]);
  }

  const valid = rows.filter((r): r is InviteRow & { point: { name: string } } => r.point !== null);
  if (valid.length === 0) throw new HttpError(404, "Приглашение не найдено");
  if (valid.every((r) => new Date(r.expires_at) < new Date())) throw new HttpError(410, "Срок приглашения истёк — попросите новое");
  return valid.map((r) => ({ id: r.point_id, name: r.point.name }));
}

export async function joinPoints(pointIds: string[], userId: string) {
  checkOk(
    await db()
      .from("point_members")
      .upsert(
        pointIds.map((pointId) => ({ point_id: pointId, user_id: userId, role: "member" })),
        { onConflict: "point_id,user_id", ignoreDuplicates: true },
      ),
  );
}
