import { RENDERERS, type ChartSpec, type RendererType } from "@/lib/types";

/**
 * Share links carry the whole chart in the URL fragment, so no server or database is
 * involved and the chart never reaches the server (fragments are not sent in requests).
 * Format: #c=1.<base64url(deflate-raw(JSON))>
 */
const PREFIX = "c=";
const VERSION = "1.";

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const res = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

export async function encodeShare(spec: ChartSpec): Promise<string> {
  const json = JSON.stringify({ r: spec.renderer, t: spec.title, c: spec.code });
  const packed = await pipe(new TextEncoder().encode(json), new CompressionStream("deflate-raw"));
  return VERSION + toBase64Url(packed);
}

export async function decodeShare(value: string): Promise<ChartSpec | null> {
  if (!value.startsWith(VERSION)) return null;
  try {
    const bytes = await pipe(fromBase64Url(value.slice(VERSION.length)), new DecompressionStream("deflate-raw"));
    const raw = JSON.parse(new TextDecoder().decode(bytes));
    if (!raw || !RENDERERS.includes(raw.r) || typeof raw.c !== "string" || !raw.c.trim()) return null;
    return { renderer: raw.r as RendererType, code: raw.c, title: typeof raw.t === "string" ? raw.t : undefined };
  } catch {
    return null;
  }
}

export async function buildShareUrl(spec: ChartSpec): Promise<string> {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = PREFIX + (await encodeShare(spec));
  return url.toString();
}

/** The encoded chart in the current URL's fragment, if any. */
export function sharedChartInLocation(): string | null {
  const hash = window.location.hash.replace(/^#/, "");
  return hash.startsWith(PREFIX) ? hash.slice(PREFIX.length) : null;
}
