import { db } from "@/server/db";
import { check, handler } from "@/server/http";
import { requireUserId } from "@/server/session";
import type { SessionUser } from "@/lib/types";

/** Текущий пользователь по токену — после входа на сайте. */
export const GET = handler(async (request: Request) => {
  const userId = await requireUserId(request);
  const user = check(await db().from("users").select("id, display_name, username").eq("id", userId).single());
  const sessionUser: SessionUser = { id: user.id, displayName: user.display_name, username: user.username };
  return Response.json(sessionUser);
});
