// Демо-данные: 3 точки в Минске, коты, история визитов от двух вымышленных кормящих.
// Все записи помечены is_demo; повторный запуск пересоздаёт их с «свежими» временами.
// Запуск: npm run seed:demo
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

const must = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};
const hoursAgo = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

// --- очистка предыдущих демо-данных (каскадом удаляет участников, визиты, связи) ---
must(await db.from("points").delete().eq("is_demo", true));
must(await db.from("cats").delete().eq("is_demo", true));
must(await db.from("users").delete().lt("telegram_id", 0));

// --- демо-кормящие (отрицательные telegram_id — настоящих таких нет) ---
const [alla, viktor] = must(
  await db
    .from("users")
    .insert([
      { telegram_id: -101, display_name: "Алла (демо)" },
      { telegram_id: -102, display_name: "Виктор (демо)" },
    ])
    .select("id"),
).map((u) => u.id);

// --- точки ---
const point = (name, lat, lng, place_hint, created_by) => ({
  name,
  location: `SRID=4326;POINT(${lng} ${lat})`,
  place_hint,
  created_by,
  is_demo: true,
});
const [garages, school, heating] = must(
  await db
    .from("points")
    .insert([
      point("Котики у гаражей", 53.944, 27.686, "За гаражным кооперативом, у старой липы", alla),
      point("Двор за школой", 53.9066, 27.4396, "Вход в подвал со стороны спортплощадки", viktor),
      point("Теплотрасса у парка", 53.862, 27.619, "Под трубами у дорожки к пруду", alla),
    ])
    .select("id"),
).map((p) => p.id);

must(
  await db.from("point_members").insert([
    { point_id: garages, user_id: alla, role: "owner" },
    { point_id: garages, user_id: viktor, role: "member" },
    { point_id: school, user_id: viktor, role: "owner" },
    { point_id: school, user_id: alla, role: "member" },
    { point_id: heating, user_id: alla, role: "owner" },
  ]),
);

// --- коты ---
// При пакетной вставке у всех строк должен быть одинаковый набор полей, иначе пропущенные станут null
const cat = (name, color, features, extra = {}) => ({
  name,
  color,
  features,
  sex: "unknown",
  origin: "unknown",
  sterilized: "unknown",
  created_by: alla,
  is_demo: true,
  ...extra,
});
const [serenky, dymka, ryzhik, chernysh, pyatnashka, tolstyi, belka] = must(
  await db
    .from("cats")
    .insert([
      cat("Серенький", "серый, белая грудка", "Белые передние лапки", { sex: "male" }),
      cat("Дымка", "дымчатая", "Пугливая, ест последней", { sex: "female" }),
      cat("Рыжик", "рыжий полосатый", "Надорванное левое ухо", { sex: "male", sterilized: "yes" }),
      cat("Черныш", "чёрный", null),
      cat("Пятнашка", "трёхцветная", "Белый кончик хвоста", { sex: "female" }),
      cat(null, "серый полосатый, упитанный", "Ухоженный, приходит не каждый день", { origin: "likely_owned" }),
      cat("Белка", "белая с серыми пятнами", null, { sex: "female" }),
    ])
    .select("id"),
).map((c) => c.id);

must(
  await db.from("cat_points").insert([
    { cat_id: serenky, point_id: garages },
    { cat_id: dymka, point_id: garages },
    { cat_id: tolstyi, point_id: garages },
    { cat_id: serenky, point_id: school }, // один кот на двух точках
    { cat_id: ryzhik, point_id: school },
    { cat_id: chernysh, point_id: school },
    { cat_id: pyatnashka, point_id: heating },
    { cat_id: belka, point_id: heating },
  ]),
);

// --- визиты ---
async function visit(pointId, userId, hours, fields, cats = []) {
  const [row] = must(
    await db
      .from("visits")
      .insert({
        point_id: pointId,
        user_id: userId,
        visited_at: hoursAgo(hours),
        client_request_id: randomUUID(),
        is_demo: true,
        ...fields,
      })
      .select("id"),
  );
  if (cats.length) {
    must(await db.from("visit_cats").insert(cats.map(([cat_id, status]) => ({ visit_id: row.id, cat_id, status }))));
  }
}

// У гаражей: покормили 2 часа назад → «Кормили 2 ч назад»
await visit(garages, alla, 26, { food_on_arrival: "absent", left_food: true, food_after: "present" }, [
  [serenky, "ate"],
  [dymka, "ate"],
]);
await visit(garages, viktor, 2, { food_on_arrival: "absent", left_food: true, added_water: true, food_after: "present", food_note: "Пакетик влажного и горсть сухого" }, [
  [serenky, "ate"],
  [tolstyi, "seen"],
]);

// Двор за школой: кормили позавчера, вчера заходили — корм ещё был → «Корм был при проверке»
await visit(school, viktor, 50, { food_on_arrival: "absent", left_food: true, food_after: "present" }, [
  [ryzhik, "ate"],
  [chernysh, "ate"],
]);
await visit(school, alla, 20, { food_on_arrival: "present", food_after: "present", comment: "Корм ещё лежит, не стала докладывать" }, [[ryzhik, "seen"]]);

// Теплотрасса: давно не было отметок → «Нет свежих данных»
await visit(heating, alla, 80, { food_on_arrival: "absent", left_food: true, cleaned_up: true, food_after: "present" }, [
  [pyatnashka, "ate"],
  [belka, "ate"],
]);

console.log("✅ Демо-данные созданы: 3 точки, 7 котов, 5 визитов");
