"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { archiveReasonText, catTitle, formatDateTime, pluralCats, pluralPeople, SIGHTING_EMOJI, timeAgo } from "@/lib/format";
import { haptic, shareLink } from "@/lib/telegram";
import type { CatSummary, FoodState, PointDetail, VisitEntry } from "@/lib/types";
import { useApiData } from "@/lib/use-api-data";
import { ScheduleTab } from "./ScheduleTab";
import { useSession } from "./SessionProvider";
import { Button, CatAvatar, LoadingOrError, Screen, StatusLine } from "./ui";

type Tab = "cats" | "history" | "schedule" | "members";

export function PointScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error } = useApiData<PointDetail>(`/api/points/${id}`);
  const [tab, setTab] = useState<Tab>("cats");

  if (!data) {
    return (
      <Screen title="Точка">
        <LoadingOrError error={error} />
      </Screen>
    );
  }

  const { point, cats, visits, members } = data;
  // Имена нужны и для архивных котов — они встречаются в истории визитов
  const catsById = new Map(cats.map((c) => [c.id, c]));
  const activeCats = cats.filter((c) => !c.archivedAt);
  const archivedCats = cats.filter((c) => c.archivedAt);

  return (
    <Screen
      title={point.name}
      footer={<Button onClick={() => router.push(`/points/${id}/visit`)}>✅ Отметить визит</Button>}
    >
      <div className="flex flex-col gap-1">
        <StatusLine point={point} />
        <p className="text-sm text-hint">
          {pluralCats(point.catsCount)} · ухаживают {pluralPeople(point.membersCount)}
          {point.placeHint && ` · ${point.placeHint}`}
        </p>
      </div>

      <div className="flex rounded-xl bg-section p-1 text-sm">
        {(
          [
            ["cats", `Коты (${activeCats.length})`],
            ["history", "История"],
            ["schedule", "График"],
            ["members", `Люди (${members.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex-1 rounded-lg py-2 ${tab === key ? "bg-bg font-medium shadow-sm" : "text-hint"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "cats" && (
        <div className="flex flex-col gap-2">
          {activeCats.length === 0 && <p className="text-hint">Котов ещё не добавили. Добавьте первого — с фото их проще узнавать.</p>}
          {activeCats.map((cat) => (
            <CatRow key={cat.id} cat={cat} />
          ))}
          <Link href={`/points/${id}/cats/new`} className="rounded-2xl border border-dashed border-hint/40 p-3 text-center text-link">
            + Добавить кота
          </Link>
          {archivedCats.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer py-2 text-sm text-hint">📦 В архиве ({archivedCats.length})</summary>
              <div className="flex flex-col gap-2 opacity-70">
                {archivedCats.map((cat) => (
                  <CatRow key={cat.id} cat={cat} />
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {tab === "history" && (
        <div className="flex flex-col gap-2">
          {visits.length === 0 && <p className="text-hint">Отметок пока нет.</p>}
          {visits.map((visit) => (
            <VisitCard
              key={visit.id}
              visit={visit}
              editHref={`/points/${id}/visits/${visit.id}/edit`}
              catName={(catId) => (catsById.get(catId) ? catTitle(catsById.get(catId)!) : "кот")}
            />
          ))}
        </div>
      )}

      {tab === "schedule" && <ScheduleTab pointId={id} />}

      {tab === "members" && <Members data={data} />}
    </Screen>
  );
}

function CatRow({ cat }: { cat: CatSummary }) {
  return (
    <Link href={`/cats/${cat.id}`} className="flex items-center gap-3 rounded-2xl bg-section p-3">
      <CatAvatar cat={cat} size={56} />
      <div className="min-w-0">
        <p className="font-medium">{catTitle(cat)}</p>
        {cat.name && <p className="truncate text-sm text-hint">{cat.color}</p>}
        <p className="text-sm text-hint">
          {cat.archiveReason
            ? archiveReasonText(cat.archiveReason)
            : cat.lastSeenAt
              ? `Видели ${timeAgo(cat.lastSeenAt)}`
              : "Ещё не отмечали"}
        </p>
      </div>
    </Link>
  );
}

const FOOD_LABEL: Record<FoodState, string> = { present: "был", absent: "не было", unknown: "не смотрели" };

function VisitCard({ visit, editHref, catName }: { visit: VisitEntry; editHref: string; catName: (id: string) => string }) {
  const actions = [visit.leftFood && "🍗 оставлен корм", visit.addedWater && "💧 вода", visit.cleanedUp && "🧹 убрано"].filter(Boolean);
  const seen = visit.cats.filter((c) => c.status === "ate" || c.status === "seen");

  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-section p-3 text-sm">
      <div className="flex justify-between gap-2">
        <span className="font-medium">{visit.isMine ? "Вы" : visit.userName}</span>
        <span className="text-hint">{formatDateTime(visit.visitedAt)}</span>
      </div>
      <p>
        Корм при приходе: {FOOD_LABEL[visit.foodOnArrival]}
        {actions.length > 0 ? ` · ${actions.join(", ")}` : " · только проверка"}
      </p>
      {visit.foodNote && <p className="text-hint">{visit.foodNote}</p>}
      {seen.length > 0 && <p>🐾 {seen.map((c) => `${catName(c.catId)} ${SIGHTING_EMOJI[c.status]}`).join(", ")}</p>}
      {visit.comment && <p className="italic">«{visit.comment}»</p>}
      {visit.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- подписанная ссылка Supabase
        <img src={visit.photoUrl} alt="" className="mt-1 max-h-60 rounded-xl object-cover" />
      )}
      {visit.isMine && (
        <Link href={editHref} className="self-start pt-1 text-link">
          ✏️ Исправить
        </Link>
      )}
    </div>
  );
}

function Members({ data }: { data: PointDetail }) {
  const { api } = useSession();
  const [status, setStatus] = useState<string | null>(null);

  async function invite() {
    try {
      const { url } = await api.post<{ url: string }>(`/api/points/${data.point.id}/invites`);
      const result = await shareLink(url, `Присоединяйтесь к точке «${data.point.name}» в CatsMap — будем видеть, кто и когда кормил котиков`);
      haptic("success");
      setStatus(result === "copied" ? "Ссылка скопирована — отправьте её тому, кто тоже кормит. Действует 14 дней." : null);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Не удалось создать приглашение");
    }
  }

  const ROLE: Record<string, string> = { owner: "создатель", admin: "админ", member: "" };

  return (
    <div className="flex flex-col gap-2">
      {data.members.map((m) => (
        <div key={m.userId} className="flex justify-between rounded-2xl bg-section p-3">
          <span>{m.displayName}</span>
          <span className="text-sm text-hint">{ROLE[m.role]}</span>
        </div>
      ))}
      <Button variant="secondary" onClick={invite}>
        👋 Пригласить кормящего
      </Button>
      {status && <p className="text-sm text-hint">{status}</p>}
    </div>
  );
}
