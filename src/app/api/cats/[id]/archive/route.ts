import type { NextRequest } from "next/server";
import { archiveCatSchema } from "@/lib/schemas";
import { requireCatAccess } from "@/server/access";
import { db } from "@/server/db";
import { checkOk, handler } from "@/server/http";
import { requireUserId } from "@/server/session";

/** В архив: погиб, забрали домой, нашлись хозяева, давно пропал. История наблюдений остаётся. */
export const POST = handler(async (request: NextRequest, ctx: RouteContext<"/api/cats/[id]/archive">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  await requireCatAccess(id, userId);
  const { reason, note } = archiveCatSchema.parse(await request.json());

  checkOk(
    await db()
      .from("cats")
      .update({ archived_at: new Date().toISOString(), archive_reason: reason, archive_note: note || null })
      .eq("id", id),
  );
  return Response.json({ id });
});

/** Вернуть из архива (например, кот снова появился). */
export const DELETE = handler(async (request: NextRequest, ctx: RouteContext<"/api/cats/[id]/archive">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  await requireCatAccess(id, userId);
  checkOk(await db().from("cats").update({ archived_at: null, archive_reason: null, archive_note: null }).eq("id", id));
  return Response.json({ id });
});
