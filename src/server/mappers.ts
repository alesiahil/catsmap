import "server-only";
import type { PointSummary } from "@/lib/types";

// Строки из SQL-функции points_for_user → объект API
export type PointRow = {
  id: string; name: string; place_hint: string | null; lat: number; lng: number;
  recent_hours: number; stale_after_hours: number; role: PointSummary["role"]; members_count: number;
  status: PointSummary["status"]; last_visit_at: string | null; last_fed_at: string | null;
  last_food_state: PointSummary["lastFoodState"]; cats_count: number; is_demo: boolean;
};

export function toPointSummary(r: PointRow): PointSummary {
  return {
    id: r.id,
    name: r.name,
    placeHint: r.place_hint,
    lat: r.lat,
    lng: r.lng,
    role: r.role,
    membersCount: Number(r.members_count),
    status: r.status,
    lastVisitAt: r.last_visit_at,
    lastFedAt: r.last_fed_at,
    lastFoodState: r.last_food_state,
    catsCount: Number(r.cats_count),
    isDemo: r.is_demo,
  };
}
