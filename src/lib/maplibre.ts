import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

// Файл копируется в public/ скриптом scripts/copy-map-worker.mjs
maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

export { maplibregl };

export const MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";
export const MINSK: [number, number] = [27.5619, 53.9023];
