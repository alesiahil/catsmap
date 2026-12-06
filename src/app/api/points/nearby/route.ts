import { z } from "zod";
import { db } from "@/server/db";
import { check, handler } from "@/server/http";
import { requireUserId } from "@/server/session";
import type { NearbyPoint } from "@/lib/types";

const querySchema = z.object({ lat: z.coerce.number(), lng: z.coerce.number() });

/** Точки в радиусе 50 м — чтобы не создавать дубль. Координаты чужих точек не возвращаются. */
export const GET = handler(async (request: Request) => {
  const userId = await requireUserId(request);
  const { lat, lng } = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  const rows = check(await db().rpc("points_nearby", { lat, lng, radius_m: 50 })) as {
    id: string;
    name: string;
    distance_m: number;
  }[];
  const memberships = rows.length
    ? check(
        await db()
          .from("point_members")
          .select("point_id")
          .eq("user_id", userId)
          .in("point_id", rows.map((r) => r.id)),
      )
    : [];
  const mine = new Set(memberships.map((m) => m.point_id));
  const points: NearbyPoint[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    distanceM: Math.round(r.distance_m),
    isMember: mine.has(r.id),
  }));
  return Response.json({ points });
});
