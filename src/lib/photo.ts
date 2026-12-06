const MAX_SIDE = 1600;
const QUALITY = 0.82;

/**
 * Уменьшает фото и перекодирует в JPEG через canvas.
 * Перекодирование удаляет EXIF, включая GPS-координаты места съёмки.
 */
export async function compressPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Не удалось обработать фото"))), "image/jpeg", QUALITY),
  );
}
