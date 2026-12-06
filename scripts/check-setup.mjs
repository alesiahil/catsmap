// Проверка окружения: ключи заполнены, база доступна, схема применена, бот отвечает.
// Запуск: node --env-file=.env.local scripts/check-setup.mjs
import { createClient } from "@supabase/supabase-js";

const required = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "TELEGRAM_BOT_TOKEN", "SESSION_SECRET"];
let ok = true;
for (const name of required) {
  const set = Boolean(process.env[name]?.trim());
  console.log(`${set ? "✅" : "❌"} ${name}${set ? "" : " — пусто"}`);
  ok &&= set;
}
if (!ok) process.exit(1);

if (new URL(process.env.SUPABASE_URL).pathname !== "/") {
  console.log("❌ SUPABASE_URL — нужен только адрес проекта вида https://xxxx.supabase.co, без /rest/v1 и других хвостов");
  process.exit(1);
}

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

for (const table of ["users", "points", "point_members", "cats", "visits", "visit_cats", "planned_visits", "point_messages", "point_status", "cat_last_seen"]) {
  const { count, error } = await db.from(table).select("*", { count: "exact", head: true });
  console.log(error ? `❌ ${table}: ${error.message}` : `✅ ${table} (${count} строк)`);
  ok &&= !error;
}

const { error: rpcError } = await db.rpc("points_nearby", { lat: 53.9, lng: 27.56, radius_m: 50 });
console.log(rpcError ? `❌ points_nearby: ${rpcError.message}` : "✅ points_nearby (PostGIS работает)");
ok &&= !rpcError;

const { data: buckets, error: bucketError } = await db.storage.listBuckets();
const photos = buckets?.find((b) => b.id === "photos");
console.log(photos ? `✅ bucket photos (public: ${photos.public})` : `❌ bucket photos: ${bucketError?.message ?? "не найден"}`);
ok &&= Boolean(photos);

const me = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getMe`).then((r) => r.json());
console.log(me.ok ? `✅ бот @${me.result.username}` : `❌ бот: ${me.description}`);
ok &&= me.ok;

process.exit(ok ? 0 : 1);
