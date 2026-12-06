"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import type { CreateCatInput } from "@/lib/schemas";
import { haptic } from "@/lib/telegram";
import type { CatSex } from "@/lib/types";
import { useSession } from "./SessionProvider";
import { Button, Chip, ErrorText, PhotoPicker, Screen, Section } from "./ui";

const COLORS = ["серый", "рыжий", "чёрный", "белый", "трёхцветная", "черепаховая", "полосатый", "чёрно-белый", "серо-белый"];

export function NewCatScreen() {
  const { id: pointId } = useParams<{ id: string }>();
  const router = useRouter();
  const { api } = useSession();
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [name, setName] = useState("");
  // Окрас = плашка (основной цвет) + уточнение текстом: «серый, белая грудка»
  const [baseColor, setBaseColor] = useState("");
  const [colorDetail, setColorDetail] = useState("");
  const color = [baseColor, colorDetail.trim()].filter(Boolean).join(", ");
  const [features, setFeatures] = useState("");
  const [sex, setSex] = useState<CatSex>("unknown");
  const [likelyOwned, setLikelyOwned] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    // Кнопка не блокируется молча: объясняем, чего не хватает
    if (!color) {
      haptic("error");
      setError("Выберите или опишите окрас — по нему кота узнают другие кормящие.");
      return;
    }
    setSaving(true);
    setError(null);
    const body: CreateCatInput = {
      name,
      color,
      features,
      sex,
      origin: likelyOwned ? "likely_owned" : "unknown",
      photoPath,
    };
    try {
      await api.post(`/api/points/${pointId}/cats`, body);
      haptic("success");
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить");
      setSaving(false);
    }
  }

  return (
    <Screen
      title="Новый кот"
      footer={
        <Button onClick={save} disabled={saving || photoBusy}>
          {saving ? "Сохраняем…" : photoBusy ? "Ждём фото…" : "Добавить кота"}
        </Button>
      }
    >
      <PhotoPicker onUploaded={setPhotoPath} onBusyChange={setPhotoBusy} label="📷 Фото кота" />
      <p className="-mt-2 text-xs text-hint">С фото другим кормящим проще понять, о ком речь. Геометка из фото удаляется.</p>

      <Section title="Окрас *">
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => (
            <Chip
              key={c}
              selected={baseColor === c}
              onClick={() => {
                // Повторный тап снимает выбор
                setBaseColor(baseColor === c ? "" : c);
                setError(null);
              }}
            >
              {c}
            </Chip>
          ))}
        </div>
        <input
          value={colorDetail}
          onChange={(e) => {
            setColorDetail(e.target.value);
            setError(null);
          }}
          // Вместе с самой длинной плашкой укладывается в лимит окраса (100 символов)
          maxLength={80}
          placeholder={baseColor ? "Уточнение: «белая грудка», «тёмные полоски»" : "Или опишите своими словами"}
          className="rounded-xl bg-section px-4 py-3 outline-none"
        />
        {baseColor && colorDetail.trim() && <p className="text-sm text-hint">Сохранится как: «{color}»</p>}
      </Section>

      <Section title="Кличка (необязательно)">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          placeholder="Как вы его зовёте"
          className="rounded-xl bg-section px-4 py-3 outline-none"
        />
      </Section>

      <Section title="Приметы (необязательно)">
        <input
          value={features}
          onChange={(e) => setFeatures(e.target.value)}
          maxLength={300}
          placeholder="Белые лапки, надорванное ухо"
          className="rounded-xl bg-section px-4 py-3 outline-none"
        />
      </Section>

      <Section title="Пол">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["unknown", "Не знаю"],
              ["female", "Кошка"],
              ["male", "Кот"],
            ] as const
          ).map(([value, label]) => (
            <Chip key={value} selected={sex === value} onClick={() => setSex(value)}>
              {label}
            </Chip>
          ))}
        </div>
      </Section>

      <label className="flex items-center gap-3 rounded-xl bg-section p-3">
        <input type="checkbox" checked={likelyOwned} onChange={(e) => setLikelyOwned(e.target.checked)} className="h-5 w-5" />
        <span className="text-sm">Похож на домашнего (ухоженный, в ошейнике) — возможно, его ищут хозяева</span>
      </label>

      {error && <ErrorText>{error}</ErrorText>}
    </Screen>
  );
}
