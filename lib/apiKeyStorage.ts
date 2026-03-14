/**
 * API Key storage for user-provided Gemini API keys.
 *
 * Security practices:
 * - Uses sessionStorage: key is cleared when the browser tab closes (shorter exposure)
 * - Key is never sent to our servers; it goes directly from browser to Google API
 * - Input fields should use type="password" to avoid shoulder surfing
 * - Deploy over HTTPS to prevent key interception in transit
 */

const STORAGE_KEY = "chartai_gemini_api_key";

export function getApiKey(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(STORAGE_KEY);
}

export function setApiKey(key: string): void {
  if (typeof window === "undefined") return;
  const trimmed = key.trim();
  if (trimmed) {
    sessionStorage.setItem(STORAGE_KEY, trimmed);
  } else {
    sessionStorage.removeItem(STORAGE_KEY);
  }
}

export function clearApiKey(): void {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(STORAGE_KEY);
}

export function hasApiKey(): boolean {
  const key = getApiKey();
  return !!key?.trim();
}
