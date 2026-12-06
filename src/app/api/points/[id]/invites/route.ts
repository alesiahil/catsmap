import type { NextRequest } from "next/server";
import { requireMember } from "@/server/access";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { check, handler } from "@/server/http";
import { requireUserId } from "@/server/session";

/** Ссылка-приглашение: открывает Mini App с параметром join_<token>. */
export const POST = handler(async (request: NextRequest, ctx: RouteContext<"/api/points/[id]/invites">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  await requireMember(id, userId);

  const invite = check(
    await db().from("point_invites").insert({ point_id: id, created_by: userId }).select("token, expires_at").single(),
  );
  const url = `https://t.me/${env().TELEGRAM_BOT_USERNAME}?startapp=join_${invite.token}`;
  return Response.json({ url, expiresAt: invite.expires_at }, { status: 201 });
});
