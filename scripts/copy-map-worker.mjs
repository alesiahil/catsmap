// MapLibre 6 ищет фоновый поток рядом со своим модулем (import.meta.url), а после сборки
// Next.js его там нет. Копируем файл потока в public/ и указываем адрес через setWorkerUrl
// (см. src/lib/maplibre.ts). Запускается автоматически после npm install.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/maplibre", { recursive: true });
copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/maplibre/maplibre-gl-worker.mjs");
