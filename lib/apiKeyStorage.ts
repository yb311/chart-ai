/**
 * API Key storage for user-provided Gemini API keys.
 *
 * Security practices:
 * - Uses sessionStorage: key is cleared when the browser tab closes (shorter exposure)
 * - Key is never sent to our servers; it goes directly from browser to Google API
 * - The chart sandbox iframe runs in an opaque origin, so AI-generated chart code cannot read it
 * - Input fields should use type="password" to avoid shoulder surfing
 * - Deploy over HTTPS to prevent key interception in transit
 */
import { useSyncExternalStore } from "react";

const STORAGE_KEY = "chartai_gemini_api_key";
const CHANGE_EVENT = "chartai-apikey-changed";

function notify() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function getApiKey(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setApiKey(key: string): void {
  if (typeof window === "undefined") return;
  const trimmed = key.trim();
  if (trimmed) {
    sessionStorage.setItem(STORAGE_KEY, trimmed);
  } else {
    sessionStorage.removeItem(STORAGE_KEY);
  }
  notify();
}

export function clearApiKey(): void {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(STORAGE_KEY);
  notify();
}

export function hasApiKey(): boolean {
  const key = getApiKey();
  return !!key?.trim();
}

function subscribe(callback: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, callback);
  return () => window.removeEventListener(CHANGE_EVENT, callback);
}

/** Reactive "is an API key configured?" flag, shared by every component. */
export function useHasApiKey(): boolean {
  return useSyncExternalStore(subscribe, hasApiKey, () => false);
}
