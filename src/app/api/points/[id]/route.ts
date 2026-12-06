import type { NextRequest } from "next/server";
import { requireMember } from "@/server/access";
import { db } from "@/server/db";
import { check, handler, notFound } from "@/server/http";
import { toPointSummary, type PointRow } from "@/server/mappers";
import { signPhotoUrls } from "@/server/photos";
import { requireUserId } from "@/server/session";
import type { CatSummary, PointDetail, VisitEntry } from "@/lib/types";

const VISITS_LIMIT = 30;

type CatRow = {
  id: string;
  name: string | null;
  color: string;
  features: string | null;
  origin: CatSummary["origin"];
  main_photo_path: string | null;
  merged_into: string | null;
  archived_at: string | null;
  archive_reason: CatSummary["archiveReason"];
};

type VisitRow = {
  id: string;
  visited_at: string;
  user_id: string;
  food_on_arrival: VisitEntry["foodOnArrival"];
  food_after: VisitEntry["foodAfter"];
  left_food: boolean;
  added_water: boolean;
  cleaned_up: boolean;
  food_note: string | null;
  comment: string | null;
  photo_path: string | null;
  user: { display_name: string } | null;
  visit_cats: { cat_id: string; status: VisitEntry["cats"][number]["status"] }[];
};

type MemberRow = { user_id: string; role: PointDetail["members"][number]["role"]; user: { display_name: string } | null };

export const GET = handler(async (request: NextRequest, ctx: RouteContext<"/api/points/[id]">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  await requireMember(id, userId);

  const [pointRes, catLinksRes, visitsRes, membersRes] = await Promise.all([
    db().rpc("points_for_user", { p_user_id: userId, p_point_id: id }),
    db()
      .from("cat_points")
      .select("cat:cats!inner(id, name, color, features, origin, main_photo_path, merged_into, archived_at, archive_reason)")
      .eq("point_id", id),
    db()
      .from("visits")
      .select(
        "id, visited_at, user_id, food_on_arrival, food_after, left_food, added_water, cleaned_up, food_note, comment, photo_path, user:users(display_name), visit_cats(cat_id, status)",
      )
      .eq("point_id", id)
      .order("visited_at", { ascending: false })
      .limit(VISITS_LIMIT),
    db().from("point_members").select("user_id, role, user:users(display_name)").eq("point_id", id).order("joined_at"),
  ]);

  const point = (check(pointRes) as PointRow[])[0];
  if (!point) throw notFound();

  const cats = (check(catLinksRes) as unknown as { cat: CatRow }[]).map((l) => l.cat).filter((c) => !c.merged_into);
  const lastSeen = cats.length
    ? check(
        await db()
          .from("cat_last_seen")
          .select("cat_id, last_seen_at")
          .in("cat_id", cats.map((c) => c.id)),
      )
    : [];
  const lastSeenById = new Map(lastSeen.map((r) => [r.cat_id as string, r.last_seen_at as string]));

  const visits = check(visitsRes) as unknown as VisitRow[];
  const urls = await signPhotoUrls([...cats.map((c) => c.main_photo_path), ...visits.map((v) => v.photo_path)]);

  const detail: PointDetail = {
    point: toPointSummary(point),
    cats: cats
      .map((c) => ({
        id: c.id,
        name: c.name,
        color: c.color,
        features: c.features,
        origin: c.origin,
        photoUrl: c.main_photo_path ? (urls[c.main_photo_path] ?? null) : null,
        lastSeenAt: lastSeenById.get(c.id) ?? null,
        archivedAt: c.archived_at,
        archiveReason: c.archive_reason,
      }))
      .sort((a, b) => (a.name ?? a.color).localeCompare(b.name ?? b.color, "ru")),
    visits: visits.map((v) => ({
      id: v.id,
      visitedAt: v.visited_at,
      userName: v.user?.display_name ?? "—",
      isMine: v.user_id === userId,
      foodOnArrival: v.food_on_arrival,
      foodAfter: v.food_after,
      leftFood: v.left_food,
      addedWater: v.added_water,
      cleanedUp: v.cleaned_up,
      foodNote: v.food_note,
      comment: v.comment,
      photoUrl: v.photo_path ? (urls[v.photo_path] ?? null) : null,
      cats: v.visit_cats.map((vc) => ({ catId: vc.cat_id, status: vc.status })),
    })),
    members: (check(membersRes) as unknown as MemberRow[]).map((m) => ({
      userId: m.user_id,
      displayName: m.user?.display_name ?? "—",
      role: m.role,
    })),
  };
  return Response.json(detail);
});
