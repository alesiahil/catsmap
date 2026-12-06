import type { NextRequest } from "next/server";
import { planSchema } from "@/lib/schemas";
import type { PlanEntry, Schedule, TimeOfDay } from "@/lib/types";
import { requireMember } from "@/server/access";
import { db } from "@/server/db";
import { check, checkMaybe, checkOk, forbidden, handler, HttpError, notFound } from "@/server/http";
import { requireUserId } from "@/server/session";

/** Сколько дней вперёд показываем и разрешаем записываться (включая сегодня). */
const DAYS = 7;

const minskDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Minsk", year: "numeric", month: "2-digit", day: "2-digit" });

/** Дни графика: сегодня по Минску и следующие, в формате YYYY-MM-DD. */
function scheduleDays(): string[] {
  const today = minskDate.format(new Date());
  return Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
}

type PlanRow = {
  id: string;
  plan_date: string;
  time_of_day: TimeOfDay | null;
  status: "planned" | "done" | "cancelled";
  user_id: string;
  user: { display_name: string } | null;
};

/** График точки на неделю вперёд: кто когда собирается прийти. */
export const GET = handler(async (request: NextRequest, ctx: RouteContext<"/api/points/[id]/schedule">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  await requireMember(id, userId);

  const days = scheduleDays();
  const rows = check(
    await db()
      .from("planned_visits")
      .select("id, plan_date, time_of_day, status, user_id, user:users(display_name)")
      .eq("point_id", id)
      .gte("plan_date", days[0])
      .lte("plan_date", days[days.length - 1])
      .neq("status", "cancelled")
      .order("created_at"),
  ) as unknown as PlanRow[];

  const entries: PlanEntry[] = rows.map((r) => ({
    id: r.id,
    date: r.plan_date,
    timeOfDay: r.time_of_day ?? "day",
    userName: r.user?.display_name ?? "—",
    isMine: r.user_id === userId,
    done: r.status === "done",
  }));
  const schedule: Schedule = { days, entries };
  return Response.json(schedule);
});

/** Записаться: «я приду» в этот день и время суток. */
export const POST = handler(async (request: NextRequest, ctx: RouteContext<"/api/points/[id]/schedule">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  await requireMember(id, userId);
  const { date, timeOfDay } = planSchema.parse(await request.json());
  if (!scheduleDays().includes(date)) throw new HttpError(400, `Записаться можно на ближайшие ${DAYS} дней`);

  const existing = checkMaybe(
    await db()
      .from("planned_visits")
      .select("id")
      .eq("point_id", id)
      .eq("user_id", userId)
      .eq("plan_date", date)
      .eq("time_of_day", timeOfDay)
      .neq("status", "cancelled")
      .maybeSingle(),
  );
  if (existing) return Response.json({ id: existing.id });

  const plan = check(
    await db()
      .from("planned_visits")
      .insert({ point_id: id, user_id: userId, plan_date: date, time_of_day: timeOfDay })
      .select("id")
      .single(),
  );
  return Response.json({ id: plan.id }, { status: 201 });
});

/** Отменить свою запись: DELETE ?planId=… */
export const DELETE = handler(async (request: NextRequest, ctx: RouteContext<"/api/points/[id]/schedule">) => {
  const { id } = await ctx.params;
  const userId = await requireUserId(request);
  await requireMember(id, userId);
  const planId = request.nextUrl.searchParams.get("planId");
  if (!planId) throw new HttpError(400, "Не указана запись");

  const plan = checkMaybe(await db().from("planned_visits").select("user_id, point_id").eq("id", planId).maybeSingle());
  if (!plan || plan.point_id !== id) throw notFound();
  if (plan.user_id !== userId) throw forbidden();
  checkOk(await db().from("planned_visits").delete().eq("id", planId));
  return Response.json({ id: planId });
});
