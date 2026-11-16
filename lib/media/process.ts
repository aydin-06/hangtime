// Browser-only media processing. Photos are resized with a canvas (JPEG, 2,000 px long edge,
// 85% quality) and get a 600 px thumbnail. Videos are not transcoded: we read their length
// and size from metadata, check the limits, and grab a poster frame at 0.5 seconds.
import {
  LIMITS,
  checkCounts,
  checkVideo,
  fitWithin,
  formatBytes,
  kindOf,
  type MediaKind,
} from "./limits";

export class MediaError extends Error {}

export type ProcessedPhoto = {
  kind: "image";
  name: string;
  blob: Blob;
  thumb: Blob;
  width: number;
  height: number;
  bytes: number;
};
export type ProcessedVideo = {
  kind: "video";
  name: string;
  file: File;
  poster: Blob | null;
  width: number;
  height: number;
  durationS: number;
  bytes: number;
};
export type Processed = ProcessedPhoto | ProcessedVideo;

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", quality));
}

function drawScaled(
  source: CanvasImageSource,
  sw: number,
  sh: number,
  edge: number,
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const { width, height } = fitWithin(sw, sh, edge);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new MediaError("This browser can't resize photos.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);
  return { canvas, width, height };
}

async function loadBitmap(file: File): Promise<{ source: CanvasImageSource; w: number; h: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      // "from-image" applies the camera's rotation, so portrait photos aren't sideways.
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
    } catch {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  try {
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new MediaError(`Couldn't read "${file.name}" as a photo.`);
  }
  return { source: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
}

export async function processPhoto(file: File): Promise<ProcessedPhoto> {
  const bmp = await loadBitmap(file);
  try {
    const full = drawScaled(bmp.source, bmp.w, bmp.h, LIMITS.maxPhotoEdge);
    const thumb = drawScaled(bmp.source, bmp.w, bmp.h, LIMITS.thumbEdge);
    const [blob, thumbBlob] = await Promise.all([
      canvasToBlob(full.canvas, LIMITS.photoQuality),
      canvasToBlob(thumb.canvas, LIMITS.thumbQuality),
    ]);
    if (!blob || !thumbBlob) throw new MediaError(`Couldn't process "${file.name}".`);
    return { kind: "image", name: file.name, blob, thumb: thumbBlob, width: full.width, height: full.height, bytes: blob.size };
  } finally {
    bmp.close();
  }
}

function waitFor(el: HTMLVideoElement, event: string, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      clearTimeout(timer);
      el.removeEventListener(event, onEvent);
      el.removeEventListener("error", onError);
      resolve(ok);
    };
    const onEvent = () => done(true);
    const onError = () => done(false);
    const timer = setTimeout(() => done(false), ms);
    el.addEventListener(event, onEvent, { once: true });
    el.addEventListener("error", onError, { once: true });
  });
}

export async function processVideo(file: File): Promise<ProcessedVideo> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  try {
    const ready = await waitFor(video, "loadedmetadata", 10_000);
    if (!ready || !Number.isFinite(video.duration) || video.duration <= 0) {
      throw new MediaError(`This browser can't read "${file.name}", so its length can't be checked. Try an MP4.`);
    }
    const durationS = video.duration;
    const width = video.videoWidth;
    const height = video.videoHeight;
    const problem = checkVideo(file.size, durationS);
    if (problem) throw new MediaError(`${file.name}: ${problem}`);

    // Poster frame at 0.5 seconds. If this fails we store none and show a neutral tile.
    let poster: Blob | null = null;
    try {
      video.currentTime = Math.min(0.5, durationS / 2);
      if (await waitFor(video, "seeked", 4_000)) {
        const frame = drawScaled(video, width || 640, height || 360, LIMITS.posterEdge);
        poster = await canvasToBlob(frame.canvas, LIMITS.thumbQuality);
      }
    } catch {
      poster = null;
    }
    return { kind: "video", name: file.name, file, poster, width, height, durationS, bytes: file.size };
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
  }
}

/** Validate a picked file against the type and count rules, then process it. */
export async function processFile(file: File, counts: { videos: number; total: number }): Promise<Processed> {
  const kind: MediaKind | null = kindOf(file.type);
  if (!kind) {
    throw new MediaError(`"${file.name}" isn't a supported type. Use JPEG, PNG, WebP, MP4, MOV or WebM.`);
  }
  const countProblem = checkCounts(counts, kind);
  if (countProblem) throw new MediaError(countProblem);
  if (kind === "video" && file.size > LIMITS.maxVideoBytes) {
    throw new MediaError(`${file.name}: This video is ${formatBytes(file.size)}. The limit is ${formatBytes(LIMITS.maxVideoBytes)}.`);
  }
  return kind === "image" ? processPhoto(file) : processVideo(file);
}
