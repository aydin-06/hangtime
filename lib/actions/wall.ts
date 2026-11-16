"use server";

import { z } from "zod";
import { memberAction } from "@/lib/auth";
import { getWallPage } from "@/lib/wall/data";

/** "Show older" on Home: the next page of the wall. */
export async function loadWall(offset: number) {
  return memberAction(async () => {
    return getWallPage(z.number().int().min(0).max(5000).parse(offset));
  });
}
