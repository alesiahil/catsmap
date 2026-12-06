import type { CatArchiveReason, CatSex, CatSummary, PointStatus, PointSummary, SightingStatus } from "./types";

const TZ = "Europe/Minsk";

const timeFmt = new Intl.DateTimeFormat("ru-RU", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("ru-RU", { timeZone: TZ, day: "numeric", month: "short" });
const dateKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

const dateKey = (d: Date) => dateKeyFmt.format(d);

function plural(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function pluralCats(n: number) {
  return `${n} ${plural(n, "кот", "кота", "котов")}`;
}

/** Винительный падеж: «в 1 точку», «в 3 точки», «в 5 точек». */
export function pluralPointsAcc(n: number) {
  return `${n} ${plural(n, "точку", "точки", "точек")}`;
}

export function pluralPeople(n: number) {
  return `${n} ${plural(n, "человек", "человека", "человек")}`;
}

/** «только что», «25 мин назад», «3 ч назад», «вчера в 19:20», «12 дек.» — время Минска. */
export function timeAgo(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const minutes = Math.round((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return "только что";
  if (minutes < 60) return `${minutes} мин назад`;
  if (minutes < 6 * 60) return `${Math.floor(minutes / 60)} ч назад`;

  const yesterday = new Date(now.getTime() - 24 * 60 * 60_000);
  if (dateKey(date) === dateKey(now)) return `сегодня в ${timeFmt.format(date)}`;
  if (dateKey(date) === dateKey(yesterday)) return `вчера в ${timeFmt.format(date)}`;

  const days = Math.round(minutes / (24 * 60));
  if (days < 7) return `${days} ${plural(days, "день", "дня", "дней")} назад`;
  return dayFmt.format(date);
}

export function formatDateTime(iso: string) {
  const d = new Date(iso);
  return `${dayFmt.format(d)}, ${timeFmt.format(d)}`;
}

type StatusView = { label: string; color: string; emoji: string };

const STATUS_COLORS: Record<PointStatus, string> = {
  fed_recently: "#16a34a",
  fed_today: "#ca8a04",
  food_present: "#0d9488",
  no_food: "#ea580c",
  visited: "#64748b",
  stale: "#94a3b8",
  unknown: "#94a3b8",
};

/** Текст и цвет статуса точки. Формулировки фактические: «нет данных» ≠ «голодные». */
export function pointStatusView(p: Pick<PointSummary, "status" | "lastFedAt" | "lastVisitAt">, now = new Date()): StatusView {
  const color = STATUS_COLORS[p.status];
  switch (p.status) {
    case "fed_recently":
    case "fed_today":
      return { color, emoji: p.status === "fed_recently" ? "🟢" : "🟡", label: `Кормили ${timeAgo(p.lastFedAt!, now)}` };
    case "food_present":
      return { color, emoji: "🍽️", label: `Корм был при проверке ${timeAgo(p.lastVisitAt!, now)}` };
    case "no_food":
      return { color, emoji: "🟠", label: `Корма не было · ${timeAgo(p.lastVisitAt!, now)}` };
    case "visited":
      return { color, emoji: "👣", label: `Были ${timeAgo(p.lastVisitAt!, now)}, про корм не отмечено` };
    case "stale":
      return { color, emoji: "⚪", label: `Нет свежих данных · были ${timeAgo(p.lastVisitAt!, now)}` };
    case "unknown":
      return { color, emoji: "⚪", label: "Отметок ещё не было" };
  }
}

export const SIGHTING_EMOJI: Record<SightingStatus, string> = { ate: "🍗", seen: "👀", not_seen: "—", unsure: "❔" };

/** «ел» / «ела» / «ел(а)» — по известному полу кота. */
export function sightingText(status: SightingStatus, sex: CatSex): string {
  switch (status) {
    case "ate":
      return sex === "male" ? "ел" : sex === "female" ? "ела" : "ел(а)";
    case "seen":
      return "видели, не ел" + (sex === "female" ? "а" : sex === "male" ? "" : "(а)");
    case "not_seen":
      return "не видели";
    case "unsure":
      return "не уверены";
  }
}

/** Причина архива — с учётом пола: «погибла», «забрали домой». */
export function archiveReasonText(reason: CatArchiveReason, sex: CatSex = "unknown"): string {
  const f = sex === "female";
  switch (reason) {
    case "died":
      return f ? "погибла" : sex === "male" ? "погиб" : "погиб(ла)";
    case "adopted":
      return "забрали домой";
    case "owner_found":
      return "нашлись хозяева";
    case "missing":
      return f ? "давно пропала" : sex === "male" ? "давно пропал" : "давно пропал(а)";
    case "other":
      return "в архиве";
  }
}

export function catTitle(cat: Pick<CatSummary, "name" | "color">) {
  return cat.name || cat.color;
}

/** Стабильный цвет-заглушка для кота без фото. */
const COAT = {
  orange: "#e0802e",
  black: "#2b2b2e",
  white: "#f1efe9",
  gray: "#8b9099",
  cream: "#e6c597",
  brown: "#6e4a2f",
};

// Порядок важен: составные окрасы ищем раньше простых («черепаховая» содержит «чер…»)
const COAT_PATTERNS: [RegExp, string[]][] = [
  [/трехцвет|трёхцвет|калико/, [COAT.white, COAT.orange, COAT.black]],
  [/черепах/, [COAT.black, COAT.orange]],
  [/рыж/, [COAT.orange]],
  [/черн|чёрн/, [COAT.black]],
  [/сер|дымч|голуб|серебр/, [COAT.gray]],
  [/кремов|персик|бежев|палев/, [COAT.cream]],
  [/коричн|шоколад|бур/, [COAT.brown]],
  [/бел/, [COAT.white]],
];

/**
 * Фон заглушки кота без фото — по описанию окраса: «серый, белая грудка» → серый с белым,
 * «рыжий полосатый» → рыжий в полоску. Первый упомянутый цвет занимает бо́льшую часть.
 */
export function catCoatBackground(color: string): string {
  let text = color.toLowerCase();
  const found: { index: number; colors: string[] }[] = [];
  for (const [pattern, colors] of COAT_PATTERNS) {
    const match = text.match(pattern);
    if (!match || match.index === undefined) continue;
    found.push({ index: match.index, colors });
    // Убираем найденное, чтобы «черепаховая» не засчиталась ещё и как «чёрная»
    text = text.slice(0, match.index) + " ".repeat(match[0].length) + text.slice(match.index + match[0].length);
  }
  const colors = [...new Set(found.sort((a, b) => a.index - b.index).flatMap((f) => f.colors))];
  const stripes = /полос|тигр|табби|мрамор/.test(color.toLowerCase())
    ? "repeating-linear-gradient(-45deg, rgb(0 0 0 / 0.2) 0 5px, transparent 5px 13px), "
    : "";

  if (colors.length === 0) return stripes + "#a8a29e";
  if (colors.length === 1) return stripes + colors[0];

  // Пятна: первый цвет — 60%, остальные делят оставшееся поровну
  const rest = 40 / (colors.length - 1);
  const stops = colors.map((c, i) => {
    const from = i === 0 ? 0 : 60 + rest * (i - 1);
    const to = i === 0 ? 60 : 60 + rest * i;
    return `${c} ${from}% ${to}%`;
  });
  return `${stripes}linear-gradient(135deg, ${stops.join(", ")})`;
}
