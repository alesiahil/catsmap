"use client";

import { useState } from "react";
import type { PlanInput } from "@/lib/schemas";
import { haptic } from "@/lib/telegram";
import type { PlanEntry, Schedule, TimeOfDay } from "@/lib/types";
import { useApiData } from "@/lib/use-api-data";
import { useSession } from "./SessionProvider";
import { ErrorText, LoadingOrError } from "./ui";

const SLOTS: [TimeOfDay, string][] = [
  ["morning", "Утро"],
  ["day", "День"],
  ["evening", "Вечер"],
];

const dayFmt = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

/** «пн, 8 дек.»; для первых двух дней — «Сегодня» / «Завтра». */
function dayLabel(date: string, index: number) {
  if (index === 0) return "Сегодня";
  if (index === 1) return "Завтра";
  return dayFmt.format(new Date(`${date}T12:00:00Z`));
}

/** График точки на неделю: кто когда придёт, свободные дни видны сразу. */
export function ScheduleTab({ pointId }: { pointId: string }) {
  const { api } = useSession();
  const { data, error, reload } = useApiData<Schedule>(`/api/points/${pointId}/schedule`);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!data) return <LoadingOrError error={error} />;

  async function run(key: string, action: () => Promise<unknown>) {
    setBusy(key);
    setActionError(null);
    try {
      await action();
      haptic("success");
      await reload();
    } catch (e) {
      haptic("error");
      setActionError(e instanceof Error ? e.message : "Не получилось");
    } finally {
      setBusy(null);
    }
  }

  const signUp = (date: string, timeOfDay: TimeOfDay) => {
    const body: PlanInput = { date, timeOfDay };
    return run(`${date}-${timeOfDay}`, () => api.post(`/api/points/${pointId}/schedule`, body));
  };
  const cancel = (plan: PlanEntry) =>
    run(`${plan.date}-${plan.timeOfDay}`, () => api.delete(`/api/points/${pointId}/schedule?planId=${plan.id}`));

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-hint">Запишитесь, когда придёте, — другие увидят свободные дни. Отметили визит — запись станет ✓.</p>
      {actionError && <ErrorText>{actionError}</ErrorText>}

      {data.days.map((date, index) => {
        const dayEntries = data.entries.filter((e) => e.date === date);
        return (
          <div key={date} className="flex flex-col gap-2 rounded-2xl bg-section p-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium first-letter:uppercase">{dayLabel(date, index)}</span>
              {dayEntries.length === 0 && <span className="text-sm text-orange-600">⚠ никто не записан</span>}
            </div>

            {SLOTS.map(([slot, label]) => {
              const people = dayEntries.filter((e) => e.timeOfDay === slot);
              const mine = people.find((e) => e.isMine);
              const key = `${date}-${slot}`;
              return (
                <div key={slot} className="flex items-center gap-2 text-sm">
                  <span className="w-14 shrink-0 text-hint">{label}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {people.length === 0 ? (
                      <span className="text-hint">свободно</span>
                    ) : (
                      people.map((p) => `${p.isMine ? "Вы" : p.userName}${p.done ? " ✓" : ""}`).join(", ")
                    )}
                  </span>
                  {mine ? (
                    !mine.done && (
                      <button type="button" disabled={busy === key} onClick={() => cancel(mine)} className="shrink-0 px-2 py-1 text-hint disabled:opacity-50">
                        Отменить
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled={busy === key}
                      onClick={() => signUp(date, slot)}
                      className="shrink-0 rounded-lg bg-bg px-3 py-1 text-link disabled:opacity-50"
                    >
                      {busy === key ? "…" : "Я приду"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
