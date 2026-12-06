"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { catTitle, formatDateTime, SIGHTING_EMOJI, sightingText, timeAgo } from "@/lib/format";
import type { CatDetail, CatOrigin, CatSex } from "@/lib/types";
import { useApiData } from "@/lib/use-api-data";
import { CatAvatar, LoadingOrError, Screen, Section } from "./ui";

const SEX: Record<CatSex, string | null> = { unknown: null, male: "кот", female: "кошка" };
const ORIGIN: Record<CatOrigin, string | null> = {
  unknown: null,
  likely_stray: "предположительно дворовый",
  likely_owned: "похож на домашнего",
  owned_confirmed: "домашний, хозяин найден",
};

export function CatScreen() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useApiData<CatDetail>(`/api/cats/${id}`);

  if (!data) {
    return (
      <Screen title="Кот">
        <LoadingOrError error={error} />
      </Screen>
    );
  }

  const { cat, photos, points, sightings } = data;
  const facts = [cat.name && cat.color, SEX[cat.sex], ORIGIN[cat.origin]].filter(Boolean);

  return (
    <Screen title={catTitle(cat)}>
      <div className="flex items-center gap-4">
        <CatAvatar cat={cat} size={96} />
        <div className="flex flex-col gap-1">
          <p className="font-medium">{cat.lastSeenAt ? `Видели ${timeAgo(cat.lastSeenAt)}` : "Ещё не отмечали"}</p>
          {facts.length > 0 && <p className="text-sm text-hint">{facts.join(" · ")}</p>}
          {cat.features && <p className="text-sm">{cat.features}</p>}
        </div>
      </div>

      {photos.length > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
          {photos.map((url) => (
            // eslint-disable-next-line @next/next/no-img-element -- подписанные ссылки Supabase
            <img key={url} src={url} alt="" className="h-32 w-32 shrink-0 rounded-xl object-cover" />
          ))}
        </div>
      )}

      <Section title="Где бывает">
        <div className="flex flex-wrap gap-2">
          {points.map((p) => (
            <Link key={p.id} href={`/points/${p.id}`} className="rounded-full bg-section px-3 py-1.5 text-sm text-link">
              📍 {p.name}
            </Link>
          ))}
        </div>
      </Section>

      <Section title="Наблюдения">
        {sightings.length === 0 && <p className="text-sm text-hint">Пока никто не отмечал этого кота во время визитов.</p>}
        {sightings.map((s) => (
          <div key={s.visitId} className="flex justify-between gap-2 border-b border-hint/15 py-2 text-sm last:border-0">
            <span>
              {SIGHTING_EMOJI[s.status]} {sightingText(s.status, cat.sex)} · {s.pointName}
              <span className="text-hint"> · {s.userName}</span>
            </span>
            <span className="shrink-0 text-hint">{formatDateTime(s.visitedAt)}</span>
          </div>
        ))}
      </Section>
    </Screen>
  );
}
