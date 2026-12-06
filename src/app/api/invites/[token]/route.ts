import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { check, handler } from "@/server/http";
import { joinPoints, loadInvitePoints } from "@/server/invites";
import { requireUserId } from "@/server/session";
import type { InvitePreview } from "@/lib/types";

/** Предпросмотр: только названия точек и число участников, без координат. */
export const GET = handler(async (request: NextRequest, ctx: RouteContext<"/api/invites/[token]">) => {
  const { token } = await ctx.params;
  const userId = await requireUserId(request);
  const points = await loadInvitePoints(token);

  const members = check(
    await db()
      .from("point_members")
      .select("point_id, user_id")
      .in("point_id", points.map((p) => p.id)),
  );
  const preview: InvitePreview = {
    points: points.map((p) => {
      const pointMembers = members.filter((m) => m.point_id === p.id);
      return { ...p, membersCount: pointMembers.length, alreadyMember: pointMembers.some((m) => m.user_id === userId) };
    }),
  };
  return Response.json(preview);
});

export const POST = handler(async (request: NextRequest, ctx: RouteContext<"/api/invites/[token]">) => {
  const { token } = await ctx.params;
  const userId = await requireUserId(request);
  const points = await loadInvitePoints(token);
  await joinPoints(points.map((p) => p.id), userId);
  return Response.json({ pointIds: points.map((p) => p.id) });
});
