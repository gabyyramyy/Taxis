"use client";

import type { EnrolledFace } from "@/lib/types";

type FaceApiModule = typeof import("@vladmandic/face-api");

let faceApiPromise: Promise<FaceApiModule> | null = null;
let modelsLoadedPromise: Promise<void> | null = null;

async function getFaceApi(): Promise<FaceApiModule> {
  if (!faceApiPromise) {
    faceApiPromise = import("@vladmandic/face-api");
  }
  return faceApiPromise;
}

/**
 * Loads SSD MobileNet v1, 68-point Face Landmarks, and 128-d Face Recognition weights
 * from /models (hosted locally in frontend/public/models — 100% free, zero external API calls).
 */
export async function ensureFaceModelsLoaded(
  onStatus?: (msg: string) => void
): Promise<FaceApiModule> {
  const faceapi = await getFaceApi();
  if (!modelsLoadedPromise) {
    modelsLoadedPromise = (async () => {
      onStatus?.("Loading face detection models…");
      await faceapi.nets.ssdMobilenetv1.loadFromUri("/models");
      onStatus?.("Loading facial landmark & recognition networks…");
      await Promise.all([
        faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
        faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
      ]);
    })().catch((err) => {
      modelsLoadedPromise = null;
      throw err;
    });
  }
  await modelsLoadedPromise;
  return faceapi;
}

export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that image file."));
    };
    img.src = url;
  });
}

export function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read captured photo."));
    img.src = dataUrl;
  });
}

function cropAvatarFromFace(
  img: HTMLImageElement,
  box: { x: number; y: number; width: number; height: number }
): string {
  const pad = Math.max(box.width, box.height) * 0.28;
  const side = Math.max(box.width, box.height) + pad * 2;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const sx = Math.max(0, cx - side / 2);
  const sy = Math.max(0, cy - side / 2);
  const sw = Math.min(img.naturalWidth - sx, side);
  const sh = Math.min(img.naturalHeight - sy, side);

  const canvas = document.createElement("canvas");
  canvas.width = 144;
  canvas.height = 144;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 144, 144);
  return canvas.toDataURL("image/jpeg", 0.78);
}

export interface ExtractedFace {
  descriptor: number[];
  avatarUrl: string;
  score: number;
}

/**
 * Extracts a single clean 128-float face embedding and cropped avatar from a portrait image.
 */
export async function extractSingleFace(
  img: HTMLImageElement,
  onStatus?: (msg: string) => void
): Promise<ExtractedFace> {
  const faceapi = await ensureFaceModelsLoaded(onStatus);
  onStatus?.("Detecting face & generating embedding…");

  const detections = await faceapi
    .detectAllFaces(img, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.48 }))
    .withFaceLandmarks()
    .withFaceDescriptors();

  if (detections.length === 0) {
    throw new Error(
      "No clear face detected. Try a bright, front-facing portrait photo."
    );
  }
  if (detections.length > 1) {
    throw new Error(
      `Found ${detections.length} faces in this photo. Please use a solo portrait showing only this member.`
    );
  }

  const det = detections[0];
  const box = det.detection.box;
  const avatarUrl = cropAvatarFromFace(img, {
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height,
  });

  return {
    descriptor: Array.from(det.descriptor),
    avatarUrl,
    score: det.detection.score,
  };
}

export interface DetectedFaceMatch {
  index: number;
  box: { x: number; y: number; width: number; height: number };
  matchedUser: EnrolledFace | null;
  distance: number | null;
  confidencePct: number | null;
}

export interface GroupPhotoScanResult {
  imageWidth: number;
  imageHeight: number;
  faces: DetectedFaceMatch[];
}

/**
 * Detects every face in a group photo and performs 1-to-1 Euclidean distance matching
 * against all enrolled church members.
 */
export async function scanGroupPhoto(
  img: HTMLImageElement,
  enrolled: EnrolledFace[],
  threshold = 0.56,
  onStatus?: (msg: string) => void
): Promise<GroupPhotoScanResult> {
  const faceapi = await ensureFaceModelsLoaded(onStatus);
  onStatus?.("Scanning faces in group photo…");

  const detections = await faceapi
    .detectAllFaces(img, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.4 }))
    .withFaceLandmarks()
    .withFaceDescriptors();

  onStatus?.(`Matching ${detections.length} detected face(s) against roster…`);

  // Compute all candidate (faceIdx, enrolledIdx, distance) pairs within threshold
  const candidates: Array<{ faceIdx: number; userIdx: number; distance: number }> = [];
  for (let f = 0; f < detections.length; f++) {
    const desc = detections[f].descriptor;
    for (let u = 0; u < enrolled.length; u++) {
      const dist = faceapi.euclideanDistance(desc, enrolled[u].descriptor);
      if (dist <= threshold) {
        candidates.push({ faceIdx: f, userIdx: u, distance: dist });
      }
    }
  }

  // Greedy 1-to-1 assignment (closest distance first so no member matches two faces)
  candidates.sort((a, b) => a.distance - b.distance);
  const assignedFace = new Map<number, { user: EnrolledFace; distance: number }>();
  const usedUsers = new Set<number>();

  for (const c of candidates) {
    if (assignedFace.has(c.faceIdx) || usedUsers.has(c.userIdx)) continue;
    assignedFace.set(c.faceIdx, { user: enrolled[c.userIdx], distance: c.distance });
    usedUsers.add(c.userIdx);
  }

  const faces: DetectedFaceMatch[] = detections.map((det, idx) => {
    const match = assignedFace.get(idx);
    const box = det.detection.box;
    const confidencePct = match
      ? Math.max(50, Math.min(99, Math.round((1 - match.distance / 0.85) * 100)))
      : null;
    return {
      index: idx,
      box: { x: box.x, y: box.y, width: box.width, height: box.height },
      matchedUser: match?.user ?? null,
      distance: match?.distance ?? null,
      confidencePct,
    };
  });

  return {
    imageWidth: img.naturalWidth,
    imageHeight: img.naturalHeight,
    faces,
  };
}
