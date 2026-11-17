import { z } from "zod";
import { CATEGORY_VALUES, MAX_CATEGORIES } from "@/lib/places";
import type { PlaceCategory } from "@/lib/types";

/** One to eight categories, each from the list, no repeats. The first is the main one (it sets the map icon). */
export const categoriesSchema = z
  .array(z.enum(CATEGORY_VALUES as [PlaceCategory, ...PlaceCategory[]]))
  .min(1, "Pick at least one category.")
  .max(MAX_CATEGORIES)
  .refine((l) => new Set(l).size === l.length, "Each category can only be picked once.");
