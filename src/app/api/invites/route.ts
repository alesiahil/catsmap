import { createInviteSchema } from "@/lib/schemas";
import { requireMember } from "@/server/access";
import { handler } from "@/server/http";
import { createInvite } from "@/server/invites";
import { requireUserId } from "@/server/session";

/** Приглашение сразу в несколько своих точек (с главного экрана). */
export const POST = handler(async (request: Request) => {
  const userId = await requireUserId(request);
  const { pointIds } = createInviteSchema.parse(await request.json());
  const unique = [...new Set(pointIds)];
  await Promise.all(unique.map((id) => requireMember(id, userId)));
  return Response.json(await createInvite(unique, userId), { status: 201 });
});
