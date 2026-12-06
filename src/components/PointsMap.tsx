"use client";

import { useEffect, useRef } from "react";
import { MAP_STYLE, MINSK, maplibregl } from "@/lib/maplibre";
import { pointStatusView } from "@/lib/format";
import type { PointSummary } from "@/lib/types";


/** Карта точек: метка цвета статуса с числом котов. */
export function PointsMap({ points, onSelect }: { points: PointSummary[]; onSelect: (id: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const onSelectRef = useRef(onSelect);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!container.current) return;
    const instance = new maplibregl.Map({
      container: container.current,
      style: MAP_STYLE,
      center: MINSK,
      zoom: 11,
      attributionControl: { compact: true },
    });
    instance.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), "top-right");
    map.current = instance;
    return () => {
      instance.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;

    const markers = points.map((point) => {
      const view = pointStatusView(point);
      const el = document.createElement("button");
      el.type = "button";
      el.title = point.name;
      el.className = "flex h-9 min-w-9 items-center justify-center rounded-full border-2 border-white px-2 text-sm font-semibold text-white shadow-md";
      el.style.background = view.color;
      el.textContent = String(point.catsCount);
      el.addEventListener("click", () => onSelectRef.current(point.id));
      return new maplibregl.Marker({ element: el }).setLngLat([point.lng, point.lat]).addTo(instance);
    });

    if (points.length === 1) {
      instance.jumpTo({ center: [points[0].lng, points[0].lat], zoom: 15 });
    } else if (points.length > 1) {
      const bounds = new maplibregl.LngLatBounds();
      points.forEach((p) => bounds.extend([p.lng, p.lat]));
      instance.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 0 });
    }

    return () => markers.forEach((m) => m.remove());
  }, [points]);

  return <div ref={container} className="h-full w-full" />;
}
