import type { NextRequest } from "next/server";
import { createVisitSchema } from "@/lib/schemas";
import { requireMember } from "@/server/access";
import { db } from "@/server/db";
import { check, handler } from "@/server/http";
import { requireUserId } from "@/server/session";

export const POST = handler(async (request: NextRequest, ctx: RouteContext<"/api/points/[id]/visits">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  await requireMember(id, userId);
  const input = createVisitSchema.parse(await request.json());

  const [result] = check(
    await db().rpc("create_visit", {
      p_point_id: id,
      p_user_id: userId,
      p_client_request_id: input.clientRequestId,
      p_visited_at: input.visitedAt ?? null,
      p_food_on_arrival: input.foodOnArrival,
      p_left_food: input.leftFood,
      p_added_water: input.addedWater,
      p_cleaned_up: input.cleanedUp,
      p_food_after: input.foodAfter,
      p_food_note: input.foodNote,
      p_comment: input.comment,
      p_photo_path: input.photoPath,
      p_cats: input.cats.map((c) => ({ cat_id: c.catId, status: c.status })),
    }),
  ) as { visit_id: string; created: boolean }[];

  return Response.json({ id: result.visit_id }, { status: result.created ? 201 : 200 });
});
