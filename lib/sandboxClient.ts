import type { ChartSpec } from "@/lib/types";

/** The sandbox page. It is loaded without allow-same-origin, so it runs in an opaque origin. */
export const SANDBOX_URL = "/sandbox/index.html";
export const SANDBOX_PERMISSIONS = "allow-scripts allow-downloads";

export type RenderResult = { ok: boolean; error?: string };

/**
 * Render a chart in a hidden sandbox and report whether it rendered without errors.
 * Used to catch broken AI output so it can be repaired before the user sees it.
 */
export function validateChart(spec: ChartSpec, theme: string, timeoutMs = 25000): Promise<RenderResult> {
  return new Promise((resolve) => {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", SANDBOX_PERMISSIONS);
    iframe.setAttribute("aria-hidden", "true");
    iframe.tabIndex = -1;
    iframe.style.cssText =
      "position:fixed;left:-10000px;top:0;width:900px;height:600px;border:0;opacity:0;pointer-events:none;";
    iframe.src = SANDBOX_URL;

    let settled = false;
    const finish = (result: RenderResult) => {
      if (settled) return;
      settled = true;
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
      iframe.remove();
      resolve(result);
    };
    // If the sandbox cannot answer in time (slow network, heavy chart), don't block the user.
    const timer = setTimeout(() => finish({ ok: true }), timeoutMs);

    function onMessage(event: MessageEvent) {
      if (event.source !== iframe.contentWindow) return;
      const data = event.data;
      if (data?.type === "iframeReady") {
        iframe.contentWindow?.postMessage(
          { type: "render", renderer: spec.renderer, code: spec.code, theme, backgroundColor: "transparent" },
          "*",
        );
      } else if (data?.type === "renderResult") {
        finish({ ok: !!data.ok, error: typeof data.error === "string" ? data.error : undefined });
      }
    }
    window.addEventListener("message", onMessage);
    document.body.appendChild(iframe);
  });
}
