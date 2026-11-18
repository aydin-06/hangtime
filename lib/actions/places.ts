"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { memberAction } from "@/lib/auth";
import { categoriesSchema } from "@/lib/place-schema";
import type { Place } from "@/lib/types";

const hoursSchema = z
  .record(
    z.enum(["0", "1", "2", "3", "4", "5", "6"]),
    z.array(
      z
        .tuple([z.number().int().min(0).max(1440), z.number().int().min(0).max(1440)])
        .refine(([a, b]) => b > a, "Closing time must be after opening time."),
    ),
  )
  .nullable();

const placeSchema = z
  .object({
    name: z.string().trim().min(1, "Give the place a name.").max(60),
    description: z.string().trim().max(280).optional(),
    categories: categoriesSchema, // the first is the main category
    indoor: z.boolean(),
    minGroup: z.number().int().min(1).max(200),
    maxGroup: z.number().int().min(1).max(500).nullable(),
    hours: hoursSchema,
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  })
  .refine((p) => p.maxGroup == null || p.maxGroup >= p.minGroup, {
    message: "Max group size can't be smaller than min.",
  });

export type PlaceInput = z.input<typeof placeSchema>;

function toRow(p: z.output<typeof placeSchema>) {
  return {
    name: p.name,
    description: p.description ? p.description : null,
    category: p.categories[0], // the main category; the database also keeps it in step
    categories: p.categories,
    indoor: p.indoor,
    min_group: p.minGroup,
    max_group: p.maxGroup,
    hours: p.hours,
    lat: p.lat,
    lng: p.lng,
  };
}

export async function createPlace(input: PlaceInput) {
  return memberAction(async ({ supabase, userId }) => {
    const row = toRow(placeSchema.parse(input));
    const { data, error } = await supabase
      .from("places")
      .insert({ ...row, created_by: userId })
      .select("*")
      .single();
    if (error) throw error;
    revalidatePath("/", "layout");
    return data as Place;
  });
}

export async function updatePlace(id: string, input: PlaceInput) {
  return memberAction(async ({ supabase }) => {
    const row = toRow(placeSchema.parse(input));
    const { data, error } = await supabase
      .from("places")
      .update(row)
      .eq("id", z.uuid().parse(id))
      .select("*")
      .single();
    if (error) throw error;
    revalidatePath("/", "layout");
    return data as Place;
  });
}

export async function deletePlace(id: string) {
  return memberAction(async ({ supabase }) => {
    const { error } = await supabase
      .from("places")
      .delete()
      .eq("id", z.uuid().parse(id));
    if (error) throw error;
    revalidatePath("/", "layout");
  });
}
