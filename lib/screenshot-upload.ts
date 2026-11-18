"use client";

import { decodeImage, toJpeg } from "@/lib/browser-image";
import { MAX_EDGE, MAX_UPLOAD_BYTES, PICTURE_MESSAGES, SIZE_STEPS, fitWithin, isHeic } from "@/lib/schedule-import";

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error(PICTURE_MESSAGES.decode));
    r.readAsDataURL(blob);
  });
}

/**
 * Scales a screenshot down to at most 2,000 px on its long edge and encodes it as a JPEG at 85%, as a data
 * URL ready to send. If that is still too big for the request (see MAX_UPLOAD_BYTES), it tries smaller and
 * lower quality; if nothing fits, it refuses. The picture is only ever held in memory.
 */
export async function scaleForUpload(file: File): Promise<string> {
  let img;
  try {
    img = await decodeImage(file);
  } catch {
    throw new Error(isHeic(file) ? PICTURE_MESSAGES.heic : PICTURE_MESSAGES.decode);
  }
  try {
    const base = fitWithin(img.w, img.h, MAX_EDGE);
    for (const step of SIZE_STEPS) {
      const w = Math.max(1, Math.round(base.w * step.scale));
      const h = Math.max(1, Math.round(base.h * step.scale));
      const blob = await toJpeg(img, { sx: 0, sy: 0, sw: img.w, sh: img.h }, w, h, step.quality);
      if (blob.size <= MAX_UPLOAD_BYTES) return await blobToDataUrl(blob);
    }
    throw new Error(PICTURE_MESSAGES.large);
  } finally {
    img.close();
  }
}
