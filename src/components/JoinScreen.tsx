"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { pluralPeople } from "@/lib/format";
import { haptic } from "@/lib/telegram";
import type { InvitePreview } from "@/lib/types";
import { useApiData } from "@/lib/use-api-data";
import { useSession } from "./SessionProvider";
import { Button, ErrorText, LoadingOrError, Screen } from "./ui";

export function JoinScreen() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { api } = useSession();
  const { data, error } = useApiData<InvitePreview>(`/api/invites/${token}`);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  async function join() {
    setJoining(true);
    try {
      const { pointId } = await api.post<{ pointId: string }>(`/api/invites/${token}`);
      haptic("success");
      router.replace(`/points/${pointId}`);
    } catch (e) {
      setJoinError(e instanceof Error ? e.message : "Не удалось присоединиться");
      setJoining(false);
    }
  }

  if (!data) {
    return (
      <Screen title="Приглашение" back={false}>
        <LoadingOrError error={error} />
      </Screen>
    );
  }

  return (
    <Screen
      title="Приглашение"
      back={false}
      footer={
        data.alreadyMember ? (
          <Button onClick={() => router.replace(`/points/${data.pointId}`)}>Открыть точку</Button>
        ) : (
          <Button onClick={join} disabled={joining}>
            {joining ? "Присоединяемся…" : "Присоединиться"}
          </Button>
        )
      }
    >
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <div className="text-5xl">🐾</div>
        <p className="text-lg font-medium">«{data.pointName}»</p>
        <p className="text-hint">
          {data.alreadyMember
            ? "Вы уже участник этой точки."
            : `Здесь уже ухаживают ${pluralPeople(data.membersCount)}. Присоединяйтесь — будете видеть, кто и когда кормил, и сможете отмечать свои визиты.`}
        </p>
      </div>
      {joinError && <ErrorText>{joinError}</ErrorText>}
    </Screen>
  );
}
