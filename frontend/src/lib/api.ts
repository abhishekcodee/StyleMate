import useSWR, { mutate as mutateAll, type SWRConfiguration } from "swr";
import type { Me, Site } from "./types";

export class ApiError extends Error {
  constructor(message: string, readonly code: string, readonly status: number, readonly service?: string) {
    super(message);
  }
}

export async function api<T = { ok: boolean }>(path: string, method = "GET", body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { "X-Requested-With": "stylemate", ...(body && !form ? { "Content-Type": "application/json" } : {}) },
      body: form ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("You seem to be offline. Check your connection and try again.", "offline", 0);
  }
  const data = await res.json().catch(() => null);
  // A sleeping host can answer with its own "starting up" page instead of our JSON.
  if (!res.ok || res.headers.get("content-type")?.includes("text/html")) {
    const e = data?.error;
    throw new ApiError(e?.message ?? "The server is not ready yet. Try again in a minute.", e?.code ?? "unreachable", res.status, e?.service);
  }
  return data as T;
}

export const useApi = <T>(path: string | null, options?: SWRConfiguration<T, ApiError>) =>
  useSWR<T, ApiError>(path, (p: string) => api<T>(p), options);

/** The whole wardrobe, unfiltered: shared by every component that shows owned pieces. */
export const ALL_ITEMS = "/wardrobe?q=&category=";
/** Refreshes every cached wardrobe list after an item is added, edited or deleted. */
export const reloadWardrobe = () => mutateAll((k) => typeof k === "string" && k.startsWith("/wardrobe"));

export const useMe = () => useApi<Me>("/me");
export const useSite = () => useApi<Site>("/site", { revalidateOnFocus: false });

/** Shrinks large camera photos before upload. Formats the browser can't decode go up as they are. */
export async function shrink(file: Blob): Promise<Blob> {
  if (file.size < 1_500_000) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((done) => canvas.toBlob((b) => done(b ?? file), "image/jpeg", 0.92));
  } catch {
    return file;
  }
}
