"use client";

import { useState } from "react";
import { pluralPointsAcc } from "@/lib/format";
import type { CreateInviteInput } from "@/lib/schemas";
import { haptic, shareLink } from "@/lib/telegram";
import type { PointSummary } from "@/lib/types";
import { useApiData } from "@/lib/use-api-data";
import { useSession } from "./SessionProvider";
import { Button, ErrorText, LoadingOrError, Screen } from "./ui";

/** Приглашение сразу в несколько своих точек: галочки → одна ссылка. */
export function InviteScreen() {
  const { data, error } = useApiData<{ points: PointSummary[] }>("/api/points");
  if (!data) {
    return (
      <Screen title="Пригласить кормящего">
        <LoadingOrError error={error} />
      </Screen>
    );
  }
  return <InviteForm points={data.points} />;
}

function InviteForm({ points }: { points: PointSummary[] }) {
  const { api } = useSession();
  // Демо-точки по умолчанию не отмечены — приглашают обычно в настоящие
  const [selected, setSelected] = useState<Set<string>>(() => new Set(points.filter((p) => !p.isDemo).map((p) => p.id)));
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function toggle(id: string) {
    haptic("tap");
    setStatus(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function invite() {
    if (selected.size === 0) {
      setError("Отметьте хотя бы одну точку.");
      return;
    }
    setSharing(true);
    setError(null);
    try {
      const body: CreateInviteInput = { pointIds: [...selected] };
      const { url } = await api.post<{ url: string }>("/api/invites", body);
      const names = points.filter((p) => selected.has(p.id)).map((p) => `«${p.name}»`);
      const text =
        names.length === 1
          ? `Присоединяйтесь к точке ${names[0]} в CatsMap — будем видеть, кто и когда кормил котиков`
          : `Присоединяйтесь к точкам кормления в CatsMap: ${names.join(", ")} — будем видеть, кто и когда кормил котиков`;
      const result = await shareLink(url, text);
      haptic("success");
      setStatus(result === "copied" ? "Ссылка скопирована — отправьте её тому, кто тоже кормит. Действует 14 дней." : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось создать приглашение");
    } finally {
      setSharing(false);
    }
  }

  return (
    <Screen
      title="Пригласить кормящего"
      footer={
        <Button onClick={invite} disabled={sharing || points.length === 0}>
          {sharing ? "Создаём ссылку…" : selected.size > 0 ? `Пригласить в ${pluralPointsAcc(selected.size)}` : "Пригласить"}
        </Button>
      }
    >
      {points.length === 0 ? (
        <p className="text-hint">Сначала добавьте точку — пригласить можно только туда, где вы сами кормите.</p>
      ) : (
        <>
          <p className="text-sm text-hint">Отметьте точки — по одной ссылке человек присоединится ко всем сразу.</p>
          <div className="flex flex-col gap-2">
            {points.map((p) => (
              <label key={p.id} className="flex items-center gap-3 rounded-2xl bg-section p-3">
                <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} className="h-5 w-5" />
                <span className="flex-1">{p.name}</span>
                {p.isDemo && <span className="text-sm text-hint">демо</span>}
              </label>
            ))}
          </div>
        </>
      )}
      {error && <ErrorText>{error}</ErrorText>}
      {status && <p className="text-sm text-hint">{status}</p>}
    </Screen>
  );
}
