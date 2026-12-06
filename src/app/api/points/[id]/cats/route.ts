import type { NextRequest } from "next/server";
import { createCatSchema } from "@/lib/schemas";
import { requireMember } from "@/server/access";
import { db } from "@/server/db";
import { check, handler } from "@/server/http";
import { requireUserId } from "@/server/session";

export const POST = handler(async (request: NextRequest, ctx: RouteContext<"/api/points/[id]/cats">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  await requireMember(id, userId);
  const input = createCatSchema.parse(await request.json());

  const catId = check(
    await db().rpc("create_cat", {
      p_user_id: userId,
      p_point_id: id,
      p_name: input.name,
      p_color: input.color,
      p_features: input.features,
      p_sex: input.sex,
      p_origin: input.origin,
      p_main_photo_path: input.photoPath,
    }),
  ) as string;
  return Response.json({ id: catId }, { status: 201 });
});
