"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { pluralCats } from "@/lib/format";
import type { PointSummary } from "@/lib/types";
import { useApiData } from "@/lib/use-api-data";
import { PointsMap } from "./PointsMap";
import { LoadingOrError, StatusLine } from "./ui";

/** Главный экран: «идти сегодня или нет» — карта и список моих точек со статусами. */
export function HomeScreen() {
  const router = useRouter();
  const { data, error } = useApiData<{ points: PointSummary[] }>("/api/points");
  const points = data?.points ?? [];

  return (
    <div className="mx-auto flex h-dvh max-w-lg flex-col">
      <div className="relative h-[45dvh] shrink-0">
        <PointsMap points={points} onSelect={(id) => router.push(`/points/${id}`)} />
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 pt-4 pb-24">
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="text-xl font-semibold">Мои точки</h1>
          {points.length > 0 && (
            <Link href="/invite" className="text-sm text-link">
              👋 Пригласить
            </Link>
          )}
        </div>
        {!data && <LoadingOrError error={error} />}
        {data && points.length === 0 && (
          <p className="text-hint">Пока нет точек. Добавьте место, где вы кормите котиков, или попросите приглашение у тех, кто уже кормит.</p>
        )}
        {points.map((point) => (
          <Link key={point.id} href={`/points/${point.id}`} className="flex flex-col gap-1 rounded-2xl bg-section p-4 active:opacity-80">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium">{point.name}</span>
              <span className="shrink-0 text-sm text-hint">
                {pluralCats(point.catsCount)}
                {point.isDemo && " · демо"}
              </span>
            </div>
            <StatusLine point={point} />
          </Link>
        ))}
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 mx-auto max-w-lg px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Link href="/points/new" className="pointer-events-auto block rounded-xl bg-accent px-4 py-3 text-center font-medium text-accent-text shadow-lg">
          + Добавить точку
        </Link>
      </div>
    </div>
  );
}
