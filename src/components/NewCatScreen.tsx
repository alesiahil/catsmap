"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import type { CreateCatInput, UpdateCatInput } from "@/lib/schemas";
import { haptic } from "@/lib/telegram";
import type { CatDetail, CatOrigin, CatSex } from "@/lib/types";
import { useApiData } from "@/lib/use-api-data";
import { useSession } from "./SessionProvider";
import { Button, Chip, ErrorText, LoadingOrError, PhotoPicker, Screen, Section } from "./ui";

const COLORS = ["серый", "рыжий", "чёрный", "белый", "трёхцветная", "черепаховая", "полосатый", "чёрно-белый", "серо-белый"];

/** «серый, белая грудка» → плашка «серый» + уточнение «белая грудка»; иначе всё в уточнение. */
function splitColor(color: string): [string, string] {
  const base = COLORS.find((c) => color === c || color.startsWith(`${c}, `));
  return base ? [base, color.slice(base.length + 2)] : ["", color];
}

/** Новый кот на точке: /points/[id]/cats/new */
export function NewCatScreen() {
  const { id: pointId } = useParams<{ id: string }>();
  return <CatForm pointId={pointId} />;
}

/** Правка кота: /cats/[id]/edit */
export function EditCatScreen() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useApiData<CatDetail>(`/api/cats/${id}`);
  if (!data) {
    return (
      <Screen title="Кот">
        <LoadingOrError error={error} />
      </Screen>
    );
  }
  return <CatForm existing={data} />;
}

function CatForm({ pointId, existing }: { pointId?: string; existing?: CatDetail }) {
  const router = useRouter();
  const { api } = useSession();
  const cat = existing?.cat;
  const [initialBase, initialDetail] = cat ? splitColor(cat.color) : ["", ""];

  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [name, setName] = useState(cat?.name ?? "");
  // Окрас = плашка (основной цвет) + уточнение текстом: «серый, белая грудка»
  const [baseColor, setBaseColor] = useState(initialBase);
  const [colorDetail, setColorDetail] = useState(initialDetail);
  const color = [baseColor, colorDetail.trim()].filter(Boolean).join(", ");
  const [features, setFeatures] = useState(cat?.features ?? "");
  const [sex, setSex] = useState<CatSex>(cat?.sex ?? "unknown");
  const [likelyOwned, setLikelyOwned] = useState(cat?.origin === "likely_owned" || cat?.origin === "owned_confirmed");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Галочка «похож на домашнего» не должна стирать более точное значение («хозяин найден», «дворовый»)
  function origin(): CatOrigin {
    if (likelyOwned) return cat?.origin === "owned_confirmed" ? "owned_confirmed" : "likely_owned";
    return cat?.origin === "likely_stray" ? "likely_stray" : "unknown";
  }

  async function save() {
    // Кнопка не блокируется молча: объясняем, чего не хватает
    if (!color) {
      haptic("error");
      setError("Выберите или опишите окрас — по нему кота узнают другие кормящие.");
      return;
    }
    setSaving(true);
    setError(null);
    const fields = { name, color, features, sex, origin: origin() };
    try {
      if (cat) {
        const body: UpdateCatInput = { ...fields, photoPath: photoPath ?? undefined };
        await api.patch(`/api/cats/${cat.id}`, body);
      } else {
        const body: CreateCatInput = { ...fields, photoPath };
        await api.post(`/api/points/${pointId}/cats`, body);
      }
      haptic("success");
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить");
      setSaving(false);
    }
  }

  return (
    <Screen
      title={cat ? "Изменить кота" : "Новый кот"}
      footer={
        <Button onClick={save} disabled={saving || photoBusy}>
          {saving ? "Сохраняем…" : photoBusy ? "Ждём фото…" : cat ? "Сохранить изменения" : "Добавить кота"}
        </Button>
      }
    >
      <PhotoPicker onUploaded={setPhotoPath} onBusyChange={setPhotoBusy} label={cat?.photoUrl ? "📷 Новое фото" : "📷 Фото кота"} />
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
          maxLength={baseColor ? 80 : 100}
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
