import type { NextRequest } from "next/server";
import { updateCatSchema } from "@/lib/schemas";
import { requireCatAccess } from "@/server/access";
import { db } from "@/server/db";
import { check, checkMaybe, checkOk, forbidden, handler, notFound } from "@/server/http";
import { signPhotoUrls } from "@/server/photos";
import { requireUserId } from "@/server/session";
import type { CatDetail } from "@/lib/types";

const SIGHTINGS_LIMIT = 50;

type SightingRow = {
  status: CatDetail["sightings"][number]["status"];
  visit: {
    id: string;
    visited_at: string;
    point_id: string;
    point: { name: string } | null;
    user: { display_name: string } | null;
  };
};

export const GET = handler(async (request: NextRequest, ctx: RouteContext<"/api/cats/[id]">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  // История показывается только по точкам, где пользователь участник
  const myPointIds = await requireCatAccess(id, userId);

  const [catRes, photosRes, pointsRes, sightingsRes, lastSeenRes] = await Promise.all([
    db()
      .from("cats")
      .select("id, name, color, features, origin, sex, main_photo_path, created_at, created_by, archived_at, archive_reason, archive_note")
      .eq("id", id)
      .maybeSingle(),
    db().from("cat_photos").select("path").eq("cat_id", id).order("created_at", { ascending: false }),
    db().from("points").select("id, name").in("id", myPointIds),
    db()
      .from("visit_cats")
      .select("status, visit:visits!inner(id, visited_at, point_id, point:points(name), user:users(display_name))")
      .eq("cat_id", id)
      .in("visit.point_id", myPointIds)
      .order("visit(visited_at)", { ascending: false })
      .limit(SIGHTINGS_LIMIT),
    db().from("cat_last_seen").select("last_seen_at").eq("cat_id", id).maybeSingle(),
  ]);

  const cat = checkMaybe(catRes);
  if (!cat) throw notFound();
  const photoPaths = check(photosRes).map((p) => p.path as string);
  const urls = await signPhotoUrls([cat.main_photo_path, ...photoPaths]);

  const detail: CatDetail = {
    cat: {
      id: cat.id,
      name: cat.name,
      color: cat.color,
      features: cat.features,
      origin: cat.origin,
      sex: cat.sex,
      createdAt: cat.created_at,
      photoUrl: cat.main_photo_path ? (urls[cat.main_photo_path] ?? null) : null,
      lastSeenAt: checkMaybe(lastSeenRes)?.last_seen_at ?? null,
      archivedAt: cat.archived_at,
      archiveReason: cat.archive_reason,
      archiveNote: cat.archive_note,
    },
    canDelete: cat.created_by === userId,
    photos: photoPaths.map((p) => urls[p]).filter(Boolean),
    points: check(pointsRes),
    sightings: (check(sightingsRes) as unknown as SightingRow[]).map((s) => ({
      visitId: s.visit.id,
      visitedAt: s.visit.visited_at,
      pointId: s.visit.point_id,
      pointName: s.visit.point?.name ?? "—",
      status: s.status,
      userName: s.visit.user?.display_name ?? "—",
    })),
  };
  return Response.json(detail);
});

/** Исправить кота: кличка, окрас, приметы, пол, фото. Может любой участник точек кота. */
export const PATCH = handler(async (request: NextRequest, ctx: RouteContext<"/api/cats/[id]">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  await requireCatAccess(id, userId);
  const input = updateCatSchema.parse(await request.json());

  checkOk(
    await db()
      .from("cats")
      .update({
        name: input.name || null,
        color: input.color,
        features: input.features || null,
        sex: input.sex,
        origin: input.origin,
        ...(input.photoPath && { main_photo_path: input.photoPath }),
      })
      .eq("id", id),
  );
  if (input.photoPath) {
    checkOk(await db().from("cat_photos").insert({ cat_id: id, path: input.photoPath, uploaded_by: userId }));
  }
  return Response.json({ id });
});

/** Удалить кота, добавленного по ошибке. Только тот, кто добавил; отметки о нём в визитах тоже удалятся. */
export const DELETE = handler(async (request: NextRequest, ctx: RouteContext<"/api/cats/[id]">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  const myPointIds = await requireCatAccess(id, userId);
  const cat = checkMaybe(await db().from("cats").select("created_by").eq("id", id).maybeSingle());
  if (!cat) throw notFound();
  if (cat.created_by !== userId) throw forbidden();

  checkOk(await db().from("cats").delete().eq("id", id));
  // Куда вернуться после удаления
  return Response.json({ pointId: myPointIds[0] ?? null });
});
