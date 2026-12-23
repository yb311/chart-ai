import { test as base, expect, type Frame, type Page } from "@playwright/test";

export type Spec = { renderer: string; title?: string; code: string };
export type ChartReply = Spec & { message: string };

type Fixtures = {
  /** Hosts the page tried to reach other than the app itself (all are blocked). */
  externalRequests: string[];
};

/**
 * Every test runs "offline": requests to any host but the app are aborted and
 * recorded, and the test fails if there were any. Gemini calls are mocked per test
 * with mockGemini() (page routes take precedence over this context route).
 */
export const test = base.extend<Fixtures>({
  externalRequests: [
    async ({ context, baseURL }, use) => {
      const appHost = new URL(baseURL!).host;
      const seen: string[] = [];
      await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.host === appHost || url.protocol === "data:" || url.protocol === "blob:") return route.continue();
        seen.push(url.host + url.pathname);
        return route.abort("blockedbyclient");
      });
      await use(seen);
      expect(seen, "the app must not depend on external hosts").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

function geminiChunk(text: string, done = true) {
  return JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text }] }, ...(done ? { finishReason: "STOP" } : {}) }] });
}

/** A streamGenerateContent reply: server-sent events, one small text chunk each. */
function geminiStream(text: string, chunkSize = 24) {
  const parts: string[] = [];
  for (let i = 0; i < text.length; i += chunkSize) parts.push(text.slice(i, i + chunkSize));
  return parts.map((p, i) => `data: ${geminiChunk(p, i === parts.length - 1)}\r\n\r\n`).join("");
}

/**
 * Mock the Gemini API. The data step answers "no new data"; chart steps return
 * the given replies in order (the last one repeats). Returns the number of chart calls.
 */
export async function mockGemini(page: Page, replies: ChartReply[]) {
  const calls = { chart: 0, data: 0, bodies: [] as unknown[] };
  await page.route(/generativelanguage\.googleapis\.com/, async (route) => {
    const body = route.request().postDataJSON();
    calls.bodies.push(body);
    const isChart = body?.generationConfig?.responseMimeType === "application/json";
    let text = "NO_NEW_DATA_NEEDED";
    if (isChart) text = JSON.stringify(replies[Math.min(calls.chart++, replies.length - 1)]);
    else calls.data++;
    if (route.request().url().includes(":streamGenerateContent")) {
      await route.fulfill({ status: 200, contentType: "text/event-stream", body: geminiStream(text) });
    } else {
      await route.fulfill({ status: 200, contentType: "application/json", body: geminiChunk(text) });
    }
  });
  return calls;
}

/** Open the editor with an API key set and, optionally, a chart already loaded. */
export async function openEditor(page: Page, spec?: Spec, opts: { theme?: "light" | "dark" } = {}) {
  await page.addInitScript(
    ([chart, theme]) => {
      if (location.pathname.startsWith("/sandbox")) return;
      sessionStorage.setItem("chartai_gemini_api_key", "test-key");
      localStorage.setItem("chartai_has_entered_editor", "1");
      if (theme) localStorage.setItem("theme", theme);
      if (chart && !sessionStorage.getItem("__e2e_seeded")) {
        sessionStorage.setItem("__e2e_seeded", "1");
        localStorage.setItem("chartai_option", JSON.stringify(chart));
      }
    },
    [spec ?? null, opts.theme ?? null] as const,
  );
  await page.goto("/");
}

/** The visible chart sandbox iframe (the hidden validation frame is ignored). */
export async function chartFrame(page: Page): Promise<Frame> {
  const handle = await page.waitForSelector('iframe[title="Chart preview"]', { state: "attached" });
  const frame = await handle.contentFrame();
  if (!frame) throw new Error("chart iframe has no frame");
  return frame;
}

/** Wait until the sandbox reports the chart as rendered (spinner gone) and has no error. */
export async function expectRendered(page: Page) {
  // The spinner mounts together with the iframe, so wait for the iframe first;
  // otherwise "no spinner" would also match before the chart component exists.
  const frame = await chartFrame(page);
  await expect(page.getByLabel("Rendering chart")).toHaveCount(0, { timeout: 30_000 });
  await expect(frame.locator("#chart-error")).toBeHidden();
  return frame;
}

export async function sendPrompt(page: Page, text: string) {
  const box = page.getByPlaceholder(/Modify chart or ask/);
  await box.fill(text);
  await box.press("Enter");
}
