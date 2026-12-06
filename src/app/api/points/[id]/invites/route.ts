import type { NextRequest } from "next/server";
import { requireMember } from "@/server/access";
import { handler } from "@/server/http";
import { createInvite } from "@/server/invites";
import { requireUserId } from "@/server/session";

/** Приглашение в одну точку (вкладка «Участники»). */
export const POST = handler(async (request: NextRequest, ctx: RouteContext<"/api/points/[id]/invites">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  await requireMember(id, userId);
  return Response.json(await createInvite([id], userId), { status: 201 });
});
