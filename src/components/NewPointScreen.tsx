"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { haptic } from "@/lib/telegram";
import type { NearbyPoint } from "@/lib/types";
import { MAP_STYLE, MINSK, maplibregl } from "@/lib/maplibre";
import { useSession } from "./SessionProvider";
import { Button, ErrorText, Screen } from "./ui";

type LatLng = { lat: number; lng: number };

export function NewPointScreen() {
  const router = useRouter();
  const { api } = useSession();
  const container = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<LatLng>({ lat: MINSK[1], lng: MINSK[0] });
  const [name, setName] = useState("");
  const [placeHint, setPlaceHint] = useState("");
  const [nearby, setNearby] = useState<NearbyPoint[]>([]);
  const [geoHint, setGeoHint] = useState<string | null>("Определяем, где вы…");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Карта двигается под меткой в центре; координаты точки = центр карты
  useEffect(() => {
    if (!container.current) return;
    const map = new maplibregl.Map({ container: container.current, style: MAP_STYLE, center: MINSK, zoom: 12 });
    const update = () => {
      const c = map.getCenter();
      setPosition({ lat: c.lat, lng: c.lng });
    };
    map.on("moveend", update);

    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        map.jumpTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 17 });
        setGeoHint(null);
      },
      () => setGeoHint("Геопозиция недоступна — передвиньте карту так, чтобы метка встала на место кормления."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
    return () => map.remove();
  }, []);

  // Проверка дублей: есть ли точки в радиусе 50 м
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const res = await api.get<{ points: NearbyPoint[] }>(`/api/points/nearby?lat=${position.lat}&lng=${position.lng}`);
        setNearby(res.points);
      } catch {
        setNearby([]);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [api, position]);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const { id } = await api.post<{ id: string }>("/api/points", { name, placeHint, ...position });
      haptic("success");
      router.replace(`/points/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить");
      setSaving(false);
    }
  }

  return (
    <Screen
      title="Новая точка"
      footer={
        <Button onClick={save} disabled={saving || !name.trim()}>
          {saving ? "Сохраняем…" : "Создать точку"}
        </Button>
      }
    >
      <div className="relative -mx-4 h-[40dvh]">
        <div ref={container} className="h-full w-full" />
        <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-full text-4xl drop-shadow">📍</div>
      </div>
      {geoHint && <p className="text-sm text-hint">{geoHint}</p>}

      {nearby.length > 0 && (
        <div className="rounded-xl bg-section p-3 text-sm">
          <p className="font-medium">Рядом уже есть точка:</p>
          {nearby.map((p) => (
            <p key={p.id} className="mt-1">
              «{p.name}», {p.distanceM} м.{" "}
              {p.isMember ? (
                <button className="text-link" onClick={() => router.replace(`/points/${p.id}`)}>
                  Открыть
                </button>
              ) : (
                <span className="text-hint">Попросите приглашение у её участников, чтобы не создавать дубль.</span>
              )}
            </p>
          ))}
        </div>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-sm text-hint">Название</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          placeholder="Например, «Котики у гаражей»"
          className="rounded-xl bg-section px-4 py-3 outline-none"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-hint">Как найти (необязательно)</span>
        <input
          value={placeHint}
          onChange={(e) => setPlaceHint(e.target.value)}
          maxLength={300}
          placeholder="За третьим подъездом, у теплотрассы"
          className="rounded-xl bg-section px-4 py-3 outline-none"
        />
      </label>
      <p className="text-xs text-hint">Точное место видят только участники точки. Вы сможете пригласить их по ссылке.</p>
      {error && <ErrorText>{error}</ErrorText>}
    </Screen>
  );
}
