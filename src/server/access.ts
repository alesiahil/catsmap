import "server-only";
import { db } from "./db";
import { check, checkMaybe, forbidden } from "./http";

export type MemberRole = "owner" | "admin" | "member";

/** Роль пользователя в точке или 403, если он не участник. Единственное место проверки доступа к точке. */
export async function requireMember(pointId: string, userId: string): Promise<MemberRole> {
  const row = checkMaybe(
    await db()
      .from("point_members")
      .select("role")
      .eq("point_id", pointId)
      .eq("user_id", userId)
      .maybeSingle(),
  );
  if (!row) throw forbidden();
  return row.role as MemberRole;
}

/** Доступ к коту есть, если пользователь участник хотя бы одной точки, где бывает кот. */
export async function requireCatAccess(catId: string, userId: string): Promise<string[]> {
  const links = check(await db().from("cat_points").select("point_id").eq("cat_id", catId));
  const pointIds = links.map((l) => l.point_id as string);
  if (pointIds.length === 0) throw forbidden();
  const memberships = check(
    await db().from("point_members").select("point_id").eq("user_id", userId).in("point_id", pointIds),
  );
  if (memberships.length === 0) throw forbidden();
  return memberships.map((m) => m.point_id as string);
}
