"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { pluralPeople, pluralPointsAcc } from "@/lib/format";
import { haptic } from "@/lib/telegram";
import type { InvitePreview } from "@/lib/types";
import { useApiData } from "@/lib/use-api-data";
import { useSession } from "./SessionProvider";
import { Button, ErrorText, LoadingOrError, Screen } from "./ui";

/** Приглашение в одну или несколько точек. После вступления — в точку (одна) или на карту (несколько). */
export function JoinScreen() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { api } = useSession();
  const { data, error } = useApiData<InvitePreview>(`/api/invites/${token}`);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  if (!data) {
    return (
      <Screen title="Приглашение" back={false}>
        <LoadingOrError error={error} />
      </Screen>
    );
  }

  const { points } = data;
  const single = points.length === 1 ? points[0] : null;
  const allJoined = points.every((p) => p.alreadyMember);
  const openTarget = single ? `/points/${single.id}` : "/";

  async function join() {
    setJoining(true);
    try {
      await api.post(`/api/invites/${token}`);
      haptic("success");
      router.replace(openTarget);
    } catch (e) {
      setJoinError(e instanceof Error ? e.message : "Не удалось присоединиться");
      setJoining(false);
    }
  }

  return (
    <Screen
      title="Приглашение"
      back={false}
      footer={
        allJoined ? (
          <Button onClick={() => router.replace(openTarget)}>{single ? "Открыть точку" : "Открыть карту"}</Button>
        ) : (
          <Button onClick={join} disabled={joining}>
            {joining ? "Присоединяемся…" : "Присоединиться"}
          </Button>
        )
      }
    >
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <div className="text-5xl">🐾</div>
        {single ? (
          <>
            <p className="text-lg font-medium">«{single.name}»</p>
            <p className="text-hint">
              {single.alreadyMember
                ? "Вы уже участник этой точки."
                : `Здесь уже ухаживают ${pluralPeople(single.membersCount)}. Присоединяйтесь — будете видеть, кто и когда кормил, и сможете отмечать свои визиты.`}
            </p>
          </>
        ) : (
          <>
            <p className="text-lg font-medium">Вас приглашают в {pluralPointsAcc(points.length)} кормления</p>
            <p className="text-hint">
              {allJoined
                ? "Вы уже участник всех этих точек."
                : "Присоединяйтесь — будете видеть, кто и когда кормил, и сможете отмечать свои визиты."}
            </p>
          </>
        )}
      </div>

      {!single && (
        <div className="flex flex-col gap-2">
          {points.map((p) => (
            <div key={p.id} className="flex items-baseline justify-between gap-2 rounded-2xl bg-section p-3">
              <span className="font-medium">{p.name}</span>
              <span className="shrink-0 text-sm text-hint">{p.alreadyMember ? "вы уже здесь" : pluralPeople(p.membersCount)}</span>
            </div>
          ))}
        </div>
      )}

      {joinError && <ErrorText>{joinError}</ErrorText>}
    </Screen>
  );
}
