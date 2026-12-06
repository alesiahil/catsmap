// Схемы входных данных API — общие для форм и сервера.
import { z } from "zod";

const foodState = z.enum(["present", "absent", "unknown"]);

export const createPointSchema = z.object({
  name: z.string().trim().min(1, "Введите название").max(80),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  placeHint: z.string().trim().max(300).optional().default(""),
});

export const createVisitSchema = z.object({
  clientRequestId: z.uuid(),
  visitedAt: z.iso.datetime({ offset: true }).optional(),
  foodOnArrival: foodState,
  leftFood: z.boolean(),
  addedWater: z.boolean(),
  cleanedUp: z.boolean(),
  foodAfter: foodState,
  foodNote: z.string().trim().max(200).optional().default(""),
  comment: z.string().trim().max(1000).optional().default(""),
  photoPath: z.string().max(200).nullable().optional().default(null),
  cats: z
    .array(z.object({ catId: z.uuid(), status: z.enum(["ate", "seen", "not_seen", "unsure"]) }))
    .max(100)
    .default([]),
});

/** Правка своего визита: те же поля; не переданные visitedAt и photoPath не меняются. */
export const updateVisitSchema = createVisitSchema.omit({ clientRequestId: true, photoPath: true }).extend({
  photoPath: z.string().max(200).optional(),
});

export const createCatSchema = z.object({
  name: z.string().trim().max(40).optional().default(""),
  color: z.string().trim().min(1, "Опишите окрас").max(100),
  features: z.string().trim().max(300).optional().default(""),
  sex: z.enum(["unknown", "male", "female"]).default("unknown"),
  origin: z.enum(["unknown", "likely_stray", "likely_owned", "owned_confirmed"]).default("unknown"),
  photoPath: z.string().max(200).nullable().optional().default(null),
});

/** Правка кота: те же поля; не переданный photoPath не меняет фото. */
export const updateCatSchema = createCatSchema.omit({ photoPath: true }).extend({ photoPath: z.string().max(200).optional() });

export const archiveCatSchema = z.object({
  reason: z.enum(["died", "adopted", "owner_found", "missing", "other"]),
  note: z.string().trim().max(300).optional().default(""),
});

export const createInviteSchema = z.object({ pointIds: z.array(z.uuid()).min(1, "Выберите хотя бы одну точку").max(50) });

export const planSchema = z.object({
  date: z.iso.date(),
  timeOfDay: z.enum(["morning", "day", "evening"]),
});

export type CreatePointInput = z.input<typeof createPointSchema>;
export type CreateVisitInput = z.input<typeof createVisitSchema>;
export type UpdateVisitInput = z.input<typeof updateVisitSchema>;
export type CreateCatInput = z.input<typeof createCatSchema>;
export type CreateInviteInput = z.input<typeof createInviteSchema>;
export type PlanInput = z.input<typeof planSchema>;
export type UpdateCatInput = z.input<typeof updateCatSchema>;
export type ArchiveCatInput = z.input<typeof archiveCatSchema>;
