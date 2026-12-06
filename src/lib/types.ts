// Типы ответов API — общие для сервера и клиента.

export type FoodState = "present" | "absent" | "unknown";
export type SightingStatus = "ate" | "seen" | "not_seen" | "unsure";
export type PointStatus = "fed_recently" | "fed_today" | "food_present" | "no_food" | "visited" | "stale" | "unknown";
export type MemberRole = "owner" | "admin" | "member";
export type CatSex = "unknown" | "male" | "female";
export type CatOrigin = "unknown" | "likely_stray" | "likely_owned" | "owned_confirmed";

export type SessionUser = { id: string; displayName: string; username: string | null };

export type PointSummary = {
  id: string;
  name: string;
  placeHint: string | null;
  lat: number;
  lng: number;
  role: MemberRole;
  membersCount: number;
  status: PointStatus;
  lastVisitAt: string | null;
  lastFedAt: string | null;
  lastFoodState: FoodState | null;
  catsCount: number;
  isDemo: boolean;
};

export type CatArchiveReason = "died" | "adopted" | "owner_found" | "missing" | "other";

export type CatSummary = {
  id: string;
  name: string | null;
  color: string;
  features: string | null;
  origin: CatOrigin;
  photoUrl: string | null;
  lastSeenAt: string | null;
  /** В архиве: погиб, забрали домой и т. п. Такие коты не показываются среди котов точки. */
  archivedAt: string | null;
  archiveReason: CatArchiveReason | null;
};

export type VisitEntry = {
  id: string;
  visitedAt: string;
  userName: string;
  isMine: boolean;
  foodOnArrival: FoodState;
  foodAfter: FoodState;
  leftFood: boolean;
  addedWater: boolean;
  cleanedUp: boolean;
  foodNote: string | null;
  comment: string | null;
  photoUrl: string | null;
  cats: { catId: string; status: SightingStatus }[];
};

export type PointDetail = {
  point: PointSummary;
  cats: CatSummary[];
  visits: VisitEntry[];
  members: { userId: string; displayName: string; role: MemberRole }[];
};

export type CatDetail = {
  cat: CatSummary & { sex: CatSex; features: string | null; createdAt: string; archiveNote: string | null };
  /** Удалить может только тот, кто добавил кота (например, добавлен по ошибке). */
  canDelete: boolean;
  photos: string[];
  points: { id: string; name: string }[];
  sightings: { visitId: string; visitedAt: string; pointId: string; pointName: string; status: SightingStatus; userName: string }[];
};

export type NearbyPoint = { id: string; name: string; distanceM: number; isMember: boolean };

/** Приглашение в одну или несколько точек. */
export type InvitePreview = {
  points: { id: string; name: string; membersCount: number; alreadyMember: boolean }[];
};

export type TimeOfDay = "morning" | "day" | "evening";

/** Запись в графике: кто собирается прийти на точку в этот день и время суток. */
export type PlanEntry = {
  id: string;
  date: string; // YYYY-MM-DD по Минску
  timeOfDay: TimeOfDay;
  userName: string;
  isMine: boolean;
  done: boolean; // визит в этот день уже отмечен
};

export type Schedule = { days: string[]; entries: PlanEntry[] };
