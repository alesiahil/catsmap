import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { check, checkMaybe, checkOk, handler, HttpError } from "@/server/http";
import { requireUserId } from "@/server/session";
import type { InvitePreview } from "@/lib/types";

type InviteRow = { point_id: string; expires_at: string; point: { name: string } | null };

async function loadInvite(token: string) {
  const invite = checkMaybe(
    await db().from("point_invites").select("point_id, expires_at, point:points(name)").eq("token", token).maybeSingle(),
  ) as InviteRow | null;
  if (!invite?.point) throw new HttpError(404, "Приглашение не найдено");
  if (new Date(invite.expires_at) < new Date()) throw new HttpError(410, "Срок приглашения истёк — попросите новое");
  return { pointId: invite.point_id, pointName: invite.point.name };
}

/** Предпросмотр: только название точки и число участников, без координат. */
export const GET = handler(async (request: NextRequest, ctx: RouteContext<"/api/invites/[token]">) => {
  const { token } = await ctx.params;
  const userId = await requireUserId(request);
  const invite = await loadInvite(token);

  const members = check(await db().from("point_members").select("user_id").eq("point_id", invite.pointId));
  const preview: InvitePreview = {
    pointId: invite.pointId,
    pointName: invite.pointName,
    membersCount: members.length,
    alreadyMember: members.some((m) => m.user_id === userId),
  };
  return Response.json(preview);
});

export const POST = handler(async (request: NextRequest, ctx: RouteContext<"/api/invites/[token]">) => {
  const { token } = await ctx.params;
  const userId = await requireUserId(request);
  const invite = await loadInvite(token);

  checkOk(
    await db()
      .from("point_members")
      .upsert(
        { point_id: invite.pointId, user_id: userId, role: "member" },
        { onConflict: "point_id,user_id", ignoreDuplicates: true },
      ),
  );
  return Response.json({ pointId: invite.pointId });
});
