import type { NextRequest } from "next/server";
import { updateVisitSchema } from "@/lib/schemas";
import { requireMember } from "@/server/access";
import { db } from "@/server/db";
import { checkMaybe, checkOk, forbidden, handler, notFound } from "@/server/http";
import { requireUserId } from "@/server/session";

/** Визит, который пользователь может менять: только свой и только на точке, где он участник. */
async function requireOwnVisit(visitId: string, userId: string) {
  const visit = checkMaybe(await db().from("visits").select("id, point_id, user_id").eq("id", visitId).maybeSingle());
  if (!visit) throw notFound();
  if (visit.user_id !== userId) throw forbidden();
  await requireMember(visit.point_id as string, userId);
  return visit;
}

/** Исправить свой визит: например, неверно отмеченный корм при приходе. Статус точки пересчитается сам. */
export const PATCH = handler(async (request: NextRequest, ctx: RouteContext<"/api/visits/[id]">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  await requireOwnVisit(id, userId);
  const input = updateVisitSchema.parse(await request.json());

  checkOk(
    await db()
      .from("visits")
      .update({
        ...(input.visitedAt && { visited_at: input.visitedAt }),
        food_on_arrival: input.foodOnArrival,
        left_food: input.leftFood,
        added_water: input.addedWater,
        cleaned_up: input.cleanedUp,
        food_after: input.foodAfter,
        food_note: input.foodNote || null,
        comment: input.comment || null,
        ...(input.photoPath && { photo_path: input.photoPath }),
      })
      .eq("id", id),
  );

  // Коты: сначала записываем новые отметки, потом убираем снятые — при сбое посередине ничего не теряется
  if (input.cats.length > 0) {
    checkOk(
      await db()
        .from("visit_cats")
        .upsert(
          input.cats.map((c) => ({ visit_id: id, cat_id: c.catId, status: c.status })),
          { onConflict: "visit_id,cat_id" },
        ),
    );
  }
  const removed = db().from("visit_cats").delete().eq("visit_id", id);
  checkOk(
    input.cats.length > 0 ? await removed.not("cat_id", "in", `(${input.cats.map((c) => c.catId).join(",")})`) : await removed,
  );

  return Response.json({ id });
});

/** Удалить свой визит (например, отмеченный по ошибке). */
export const DELETE = handler(async (request: NextRequest, ctx: RouteContext<"/api/visits/[id]">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  await requireOwnVisit(id, userId);

  // Запись в графике снова становится запланированной
  checkOk(await db().from("planned_visits").update({ status: "planned", visit_id: null }).eq("visit_id", id));
  checkOk(await db().from("visits").delete().eq("id", id));
  return Response.json({ id });
});
