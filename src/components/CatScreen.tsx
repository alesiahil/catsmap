"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { archiveReasonText, catTitle, formatDateTime, SIGHTING_EMOJI, sightingText, timeAgo } from "@/lib/format";
import type { ArchiveCatInput } from "@/lib/schemas";
import { confirmAction, haptic } from "@/lib/telegram";
import type { CatArchiveReason, CatDetail, CatOrigin, CatSex } from "@/lib/types";
import { useApiData } from "@/lib/use-api-data";
import { useSession } from "./SessionProvider";
import { Button, CatAvatar, Chip, ErrorText, LoadingOrError, Screen, Section } from "./ui";

const ARCHIVE_REASONS: CatArchiveReason[] = ["died", "adopted", "owner_found", "missing", "other"];

const SEX: Record<CatSex, string | null> = { unknown: null, male: "кот", female: "кошка" };
const ORIGIN: Record<CatOrigin, string | null> = {
  unknown: null,
  likely_stray: "предположительно дворовый",
  likely_owned: "похож на домашнего",
  owned_confirmed: "домашний, хозяин найден",
};

export function CatScreen() {
  const { id } = useParams<{ id: string }>();
  const { data, error, reload } = useApiData<CatDetail>(`/api/cats/${id}`);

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
      {cat.archivedAt && cat.archiveReason && (
        <div className="rounded-2xl bg-section p-3 text-sm">
          <p className="font-medium">
            📦 В архиве: {archiveReasonText(cat.archiveReason, cat.sex)} · {formatDateTime(cat.archivedAt)}
          </p>
          {cat.archiveNote && <p className="text-hint">{cat.archiveNote}</p>}
        </div>
      )}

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

      <CatActions data={data} onChanged={reload} />
    </Screen>
  );
}

/** Изменить, отправить в архив / вернуть, удалить (только добавивший — если кот создан по ошибке). */
function CatActions({ data, onChanged }: { data: CatDetail; onChanged: () => Promise<void> }) {
  const { cat, canDelete, points } = data;
  const router = useRouter();
  const { api } = useSession();
  const [archiving, setArchiving] = useState(false);
  const [reason, setReason] = useState<CatArchiveReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      haptic("success");
    } catch (e) {
      haptic("error");
      setError(e instanceof Error ? e.message : "Не получилось");
    } finally {
      setBusy(false);
    }
  }

  const archive = () =>
    run(async () => {
      if (!reason) throw new Error("Выберите причину");
      const body: ArchiveCatInput = { reason, note };
      await api.post(`/api/cats/${cat.id}/archive`, body);
      setArchiving(false);
      await onChanged();
    });

  const restore = () =>
    run(async () => {
      await api.delete(`/api/cats/${cat.id}/archive`);
      await onChanged();
    });

  async function remove() {
    if (!(await confirmAction(`Удалить «${catTitle(cat)}» совсем? Отметки о нём в визитах тоже удалятся. Если кот погиб или его забрали — лучше в архив.`))) return;
    await run(async () => {
      await api.delete(`/api/cats/${cat.id}`);
      router.replace(points[0] ? `/points/${points[0].id}` : "/");
    });
  }

  return (
    <Section title="Действия">
      <Link href={`/cats/${cat.id}/edit`} className="rounded-xl bg-section px-4 py-3 text-center text-link">
        ✏️ Изменить
      </Link>

      {cat.archivedAt ? (
        <Button variant="secondary" onClick={restore} disabled={busy}>
          ↩️ Вернуть из архива
        </Button>
      ) : !archiving ? (
        <Button variant="secondary" onClick={() => setArchiving(true)} disabled={busy}>
          📦 В архив
        </Button>
      ) : (
        <div className="flex flex-col gap-2 rounded-2xl bg-section p-3">
          <p className="text-sm text-hint">Кот пропадёт из списка точки, история наблюдений сохранится. Вернуть можно в любой момент.</p>
          <div className="flex flex-wrap gap-2">
            {ARCHIVE_REASONS.map((r) => (
              <Chip key={r} selected={reason === r} onClick={() => setReason(r)}>
                {r === "other" ? "Другое" : archiveReasonText(r, cat.sex)}
              </Chip>
            ))}
          </div>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            placeholder="Комментарий (необязательно)"
            className="rounded-xl bg-bg px-4 py-3 outline-none"
          />
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setArchiving(false)} disabled={busy}>
              Отмена
            </Button>
            <Button onClick={archive} disabled={busy || !reason}>
              В архив
            </Button>
          </div>
        </div>
      )}

      {canDelete && (
        <button type="button" onClick={remove} disabled={busy} className="py-2 text-sm text-danger disabled:opacity-50">
          Удалить кота (добавлен по ошибке)
        </button>
      )}
      {error && <ErrorText>{error}</ErrorText>}
    </Section>
  );
}
