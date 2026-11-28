import { ApiRequestError, apiFetch } from "../../lib/api";
import { sha256Hex } from "../../lib/chain";
import type { SandboxAcuse } from "../../lib/sandbox";

export type PhotoRejection = "tooLarge" | "notImage";

/** Client-side refusal of a photo before it is sent. */
export class PhotoRejected extends Error {
  reason: PhotoRejection;
  constructor(reason: PhotoRejection) {
    super(reason);
    this.name = "PhotoRejected";
    this.reason = reason;
  }
}

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const SERVER_LIMIT = 4 * 1024 * 1024;
const COMPRESS_ABOVE = 3 * 1024 * 1024;
const MAX_SIDE = 1600;

export async function sha256Bytes(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function downscale(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("canvas");
  return new File([blob], "foto.jpg", { type: "image/jpeg" });
}

/**
 * Phone photos often exceed the 4 MB server limit, so large ones are re-encoded as JPEG (longest side 1600 px)
 * and unsupported formats (for example HEIC) are converted when the browser can decode them.
 */
export async function preparePhoto(file: File): Promise<File> {
  const accepted = ACCEPTED_TYPES.includes(file.type);
  if (file.type && !file.type.startsWith("image/")) throw new PhotoRejected("notImage");
  let prepared = file;
  if (!accepted || file.size > COMPRESS_ABOVE) {
    try {
      prepared = await downscale(file);
    } catch {
      if (!accepted) throw new PhotoRejected("notImage");
    }
  }
  if (prepared.size > SERVER_LIMIT) throw new PhotoRejected("tooLarge");
  return prepared;
}

/** Multipart upload; `apiFetch` forces a JSON content type, so this one parses the error body itself. */
export async function uploadSandboxPhoto(
  id: string,
  file: File,
): Promise<{ n: number; sha256: string; size: number; uploaded_at: string }> {
  const form = new FormData();
  form.append("file", file);
  let response: Response;
  try {
    response = await fetch(`/api/public/sandbox/${encodeURIComponent(id)}/photo`, {
      method: "POST",
      body: form,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiRequestError(0, "network");
  }
  if (!response.ok) {
    let code = `http.${response.status}`;
    try {
      const body = await response.json();
      if (typeof body?.error?.code === "string") code = body.error.code;
    } catch {
      // A bare nginx 413 has an HTML body: keep http.413.
    }
    throw new ApiRequestError(response.status, code);
  }
  return response.json();
}

export function issueSandboxAcuse(id: string, signatureSha256: string): Promise<SandboxAcuse> {
  return apiFetch(`/api/public/sandbox/${encodeURIComponent(id)}/acuse`, {
    method: "POST",
    body: JSON.stringify({ signature_sha256: signatureSha256 }),
  });
}

/** Same recipe as the server (`DEM-<year>-<6 digits>`; hash over folio, sorted photo hashes, signature, date) for in-memory demos. */
export async function buildDemoAcuse(
  token: string,
  photoHashes: string[],
  signatureSha256: string,
  fileNames: string[],
): Promise<SandboxAcuse> {
  const issued = new Date();
  const issuedAt = issued.toISOString();
  const seed = await sha256Hex(token);
  const counter = String(parseInt(seed.slice(0, 10), 16) % 1_000_000).padStart(6, "0");
  const folio = `DEM-${issued.getFullYear()}-${counter}`;
  const hash = await sha256Hex([folio, [...photoHashes].sort().join(","), signatureSha256, issuedAt].join("|"));
  const files = [...photoHashes, signatureSha256].map((sha256, index) => ({ name: fileNames[index], sha256 }));
  return { folio, hash, issued_at: issuedAt, files };
}

/** Data URL of a file (the CSP allows `data:` images but not `blob:`). */
export function readDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
