"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { catTitle } from "@/lib/format";
import type { CreateVisitInput, UpdateVisitInput } from "@/lib/schemas";
import { confirmAction, haptic } from "@/lib/telegram";
import type { FoodState, PointDetail, SightingStatus, VisitEntry } from "@/lib/types";
import { useApiData } from "@/lib/use-api-data";
import { useSession } from "./SessionProvider";
import { Button, CatAvatar, Chip, ErrorText, LoadingOrError, PhotoPicker, Screen, Section } from "./ui";

// Тап по коту: не отмечен → ел → видели → не отмечен
const NEXT_SIGHTING: Record<"none" | "ate" | "seen", "none" | "ate" | "seen"> = { none: "ate", ate: "seen", seen: "none" };
const SIGHTING_BADGE = { ate: "🍗 ел", seen: "👀 видели" } as const;

/** Значение для <input type="datetime-local"> во времени устройства. */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** Если «корм после» не указан явно: оставили корм → корм есть; иначе — как было при приходе. */
function derivedFoodAfter(leftFood: boolean, foodOnArrival: FoodState): FoodState {
  return leftFood ? "present" : foodOnArrival;
}

/**
 * Отметка визита (/points/[id]/visit) или правка своего (/points/[id]/visits/[visitId]/edit).
 * Разделяем факты: «корм был при приходе», «оставлен корм», «какие коты ели».
 * Обязательных полей нет, кроме состояния корма при приходе (по умолчанию «не смотрели»).
 */
export function VisitScreen() {
  const { id, visitId } = useParams<{ id: string; visitId?: string }>();
  const { data, error: loadError } = useApiData<PointDetail>(`/api/points/${id}`);
  const existing = visitId ? data?.visits.find((v) => v.id === visitId && v.isMine) : undefined;

  if (!data || (visitId && !existing)) {
    return (
      <Screen title="Визит">
        <LoadingOrError error={loadError ?? (data ? "Визит не найден или его отметил другой человек" : null)} />
      </Screen>
    );
  }
  return <VisitForm data={data} existing={existing} />;
}

function VisitForm({ data, existing }: { data: PointDetail; existing?: VisitEntry }) {
  const id = data.point.id;
  const router = useRouter();
  const { api } = useSession();

  // Один id на всё время жизни формы: повторное «Сохранить» не создаст дубль
  const [clientRequestId] = useState(() => crypto.randomUUID());
  const [foodOnArrival, setFoodOnArrival] = useState<FoodState>(existing?.foodOnArrival ?? "unknown");
  const [leftFood, setLeftFood] = useState(existing?.leftFood ?? false);
  const [addedWater, setAddedWater] = useState(existing?.addedWater ?? false);
  const [cleanedUp, setCleanedUp] = useState(existing?.cleanedUp ?? false);
  const [foodAfterManual, setFoodAfterManual] = useState<FoodState | null>(() =>
    existing && existing.foodAfter !== derivedFoodAfter(existing.leftFood, existing.foodOnArrival) ? existing.foodAfter : null,
  );
  const [sightings, setSightings] = useState<Record<string, "ate" | "seen">>(() =>
    Object.fromEntries(
      (existing?.cats ?? [])
        .filter((c) => c.status === "ate" || c.status === "seen")
        .map((c) => [c.catId, c.status as "ate" | "seen"]),
    ),
  );
  const [showMore, setShowMore] = useState(Boolean(existing));
  const [comment, setComment] = useState(existing?.comment ?? "");
  const [foodNote, setFoodNote] = useState(existing?.foodNote ?? "");
  const [initialVisitedAt] = useState(() => (existing ? toLocalInput(existing.visitedAt) : ""));
  const [visitedAt, setVisitedAt] = useState(initialVisitedAt);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const foodAfter: FoodState = foodAfterManual ?? derivedFoodAfter(leftFood, foodOnArrival);
  // Архивных котов не предлагаем; при правке оставляем тех, кто уже отмечен в этом визите
  const cats = data.cats.filter((c) => !c.archivedAt || existing?.cats.some((s) => s.catId === c.id));

  function toggleCat(catId: string) {
    haptic("tap");
    setSightings((prev) => {
      const next = NEXT_SIGHTING[prev[catId] ?? "none"];
      const copy = { ...prev };
      if (next === "none") delete copy[catId];
      else copy[catId] = next;
      return copy;
    });
  }

  async function save() {
    setSaving(true);
    setError(null);
    const fields = {
      // При правке время отправляем, только если его поменяли
      visitedAt: visitedAt && visitedAt !== initialVisitedAt ? new Date(visitedAt).toISOString() : undefined,
      foodOnArrival,
      leftFood,
      addedWater,
      cleanedUp,
      foodAfter,
      foodNote,
      comment,
      cats: Object.entries(sightings).map(([catId, status]) => ({ catId, status: status as SightingStatus })),
    };
    try {
      if (existing) {
        const body: UpdateVisitInput = { ...fields, photoPath: photoPath ?? undefined };
        await api.patch(`/api/visits/${existing.id}`, body);
      } else {
        const body: CreateVisitInput = { ...fields, clientRequestId, photoPath };
        await api.post(`/api/points/${id}/visits`, body);
      }
      haptic("success");
      router.back();
    } catch (e) {
      haptic("error");
      setError(e instanceof Error ? e.message : "Не удалось сохранить");
      setSaving(false);
    }
  }

  async function remove() {
    if (!existing || !(await confirmAction("Удалить этот визит? Он пропадёт из истории точки."))) return;
    setSaving(true);
    setError(null);
    try {
      await api.delete(`/api/visits/${existing.id}`);
      haptic("success");
      router.back();
    } catch (e) {
      haptic("error");
      setError(e instanceof Error ? e.message : "Не удалось удалить");
      setSaving(false);
    }
  }

  return (
    <Screen
      title={existing ? "Исправить визит" : data.point.name}
      footer={
        <Button onClick={save} disabled={saving || photoBusy}>
          {saving ? "Сохраняем…" : photoBusy ? "Ждём фото…" : existing ? "Сохранить изменения" : "Сохранить визит"}
        </Button>
      }
    >
      {existing && <p className="-mt-2 text-sm text-hint">{data.point.name}</p>}

      <Section title="Корм, когда пришли">
        <p className="text-sm text-hint">Был ли корм в миске до того, как вы что-то положили.</p>
        <div className="flex flex-wrap gap-2">
          <Chip selected={foodOnArrival === "present"} onClick={() => setFoodOnArrival("present")}>
            Был
          </Chip>
          <Chip selected={foodOnArrival === "absent"} onClick={() => setFoodOnArrival("absent")}>
            Не было
          </Chip>
          <Chip selected={foodOnArrival === "unknown"} onClick={() => setFoodOnArrival("unknown")}>
            Не смотрели
          </Chip>
        </div>
      </Section>

      <Section title="Что сделали">
        <div className="flex flex-wrap gap-2">
          <Chip selected={leftFood} onClick={() => setLeftFood(!leftFood)}>
            🍗 Оставили корм
          </Chip>
          <Chip selected={addedWater} onClick={() => setAddedWater(!addedWater)}>
            💧 Вода
          </Chip>
          <Chip selected={cleanedUp} onClick={() => setCleanedUp(!cleanedUp)}>
            🧹 Убрали
          </Chip>
        </div>
        {!leftFood && !addedWater && !cleanedUp && (
          <p className="text-sm text-hint">Ничего не выбрано — сохранится как проверка. Это тоже полезно: другие увидят, что корм уже есть.</p>
        )}
      </Section>

      <Section title="Кого видели">
        {cats.length === 0 ? (
          <p className="text-sm text-hint">На точке ещё нет котов — их можно добавить в карточке точки.</p>
        ) : (
          <>
            <p className="text-sm text-hint">Тап — ел, ещё тап — видели, но не ел. Не отмеченные не значат «пропал».</p>
            <div className="grid grid-cols-3 gap-2">
              {cats.map((cat) => {
                const s = sightings[cat.id];
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCat(cat.id)}
                    className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-2 transition active:scale-95 ${
                      s === "ate" ? "border-green-600 bg-green-600/10" : s === "seen" ? "border-sky-600 bg-sky-600/10" : "border-transparent bg-section"
                    }`}
                  >
                    <CatAvatar cat={cat} size={72} />
                    <span className="line-clamp-1 text-sm">{catTitle(cat)}</span>
                    <span className="h-5 text-xs">{s ? SIGHTING_BADGE[s] : ""}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </Section>

      {!showMore ? (
        <button className="text-left text-sm text-link" onClick={() => setShowMore(true)}>
          + Комментарий, фото, корм после визита, другое время
        </button>
      ) : (
        <Section title="Дополнительно">
          <div className="flex flex-col gap-1">
            <span className="text-sm text-hint">Корм после визита</span>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["present", "Остался"],
                  ["absent", "Не осталось"],
                  ["unknown", "Не знаю"],
                ] as const
              ).map(([value, label]) => (
                <Chip key={value} selected={foodAfter === value} onClick={() => setFoodAfterManual(value)}>
                  {label}
                </Chip>
              ))}
            </div>
          </div>
          {leftFood && (
            <input
              value={foodNote}
              onChange={(e) => setFoodNote(e.target.value)}
              maxLength={200}
              placeholder="Сколько и какой корм (необязательно)"
              className="rounded-xl bg-section px-4 py-3 outline-none"
            />
          )}
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="Комментарий: «Серенький прихрамывает», «появился новый рыжий»"
            className="rounded-xl bg-section px-4 py-3 outline-none"
          />
          {existing?.photoUrl && !photoPath && <p className="text-sm text-hint">Фото уже есть — новое заменит его.</p>}
          <PhotoPicker onUploaded={setPhotoPath} onBusyChange={setPhotoBusy} />
          <label className="flex flex-col gap-1">
            <span className="text-sm text-hint">{existing ? "Когда были" : "Когда были (если не сейчас)"}</span>
            <input
              type="datetime-local"
              value={visitedAt}
              onChange={(e) => setVisitedAt(e.target.value)}
              className="rounded-xl bg-section px-4 py-3 outline-none"
            />
          </label>
        </Section>
      )}

      {error && <ErrorText>{error}</ErrorText>}

      {existing && (
        <button type="button" onClick={remove} disabled={saving} className="py-2 text-sm text-danger disabled:opacity-50">
          Удалить визит
        </button>
      )}
    </Screen>
  );
}
