import { createPointSchema } from "@/lib/schemas";
import { db } from "@/server/db";
import { check, handler } from "@/server/http";
import { toPointSummary, type PointRow } from "@/server/mappers";
import { requireUserId } from "@/server/session";

export const GET = handler(async (request: Request) => {
  const userId = await requireUserId(request);
  const rows = check(await db().rpc("points_for_user", { p_user_id: userId })) as PointRow[];
  return Response.json({ points: rows.map(toPointSummary) });
});

export const POST = handler(async (request: Request) => {
  const userId = await requireUserId(request);
  const input = createPointSchema.parse(await request.json());
  const id = check(
    await db().rpc("create_point", {
      p_user_id: userId,
      p_name: input.name,
      p_lat: input.lat,
      p_lng: input.lng,
      p_place_hint: input.placeHint,
    }),
  ) as string;
  return Response.json({ id }, { status: 201 });
});
