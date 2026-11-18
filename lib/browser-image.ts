// Decoding and resizing a picked photo in the browser. Client-only (uses canvas).

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const IMAGE_ACCEPT = IMAGE_TYPES.join(",");
export const isImageType = (mime: string) => (IMAGE_TYPES as readonly string[]).includes(mime);

export type Decoded = { source: CanvasImageSource; w: number; h: number; close: () => void };

/** Decodes the picked file with its camera rotation applied, so portrait photos aren't sideways. */
export async function decodeImage(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
    } catch {
      /* fall back to an <img> */
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("Couldn't read that image.");
  }
  return { source: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
}

/** Draws a region of the image onto a canvas of the given size and encodes it as JPEG. */
export async function toJpeg(
  img: Decoded,
  region: { sx: number; sy: number; sw: number; sh: number },
  outW: number,
  outH: number,
  quality: number,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't resize photos.");
  ctx.imageSmoothingQuality = "high";
  // JPEG has no transparency: without this, a transparent PNG would turn black.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(img.source, region.sx, region.sy, region.sw, region.sh, 0, 0, outW, outH);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("Couldn't process that photo.");
  return blob;
}
