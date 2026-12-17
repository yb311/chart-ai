import { RENDERERS, type ChartOption, type ChartSpec, type RendererType } from "@/lib/types";

function isSpec(v: unknown): v is ChartSpec {
  return (
    !!v &&
    typeof v === "object" &&
    typeof (v as ChartSpec).code === "string" &&
    RENDERERS.includes((v as ChartSpec).renderer as RendererType)
  );
}

/** Convert any stored chart value (new spec, legacy code string, legacy option object) to a ChartSpec. */
export function normalizeChart(option: ChartOption | undefined): ChartSpec | null {
  if (!option) return null;
  if (isSpec(option)) return option;
  if (typeof option === "string") {
    const trimmed = option.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (isSpec(parsed)) return parsed;
    } catch {
      // not JSON: legacy ECharts code
    }
    return { renderer: "echarts", code: trimmed };
  }
  return { renderer: "echarts", code: JSON.stringify(option, null, 2) };
}

/** Code to show in the "Raw Data" view (JSON specs pretty-printed). */
export function displayCode(spec: ChartSpec): string {
  if (spec.renderer === "diagram" || spec.renderer === "table" || spec.renderer === "timeline") {
    try {
      return JSON.stringify(JSON.parse(spec.code), null, 2);
    } catch {
      // fall through
    }
  }
  return spec.code;
}

function titleFromObject(option: Record<string, unknown>): string | null {
  const title = option.title;
  if (typeof title === "string") return title.trim() || null;
  if (!title || typeof title !== "object") return null;
  const t = (Array.isArray(title) ? title[0] : title) as Record<string, unknown> | undefined;
  const text = t?.text;
  return typeof text === "string" && text.trim() ? text.trim() : null;
}

function titleFromCode(code: string): string | null {
  try {
    const parsed = JSON.parse(code);
    if (parsed && typeof parsed === "object") return titleFromObject(parsed);
  } catch {
    // not JSON — JavaScript code
  }
  const m =
    code.match(/title\s*:\s*\[?\s*\{[^{}]*?\btext\s*:\s*(["'`])((?:\\.|(?!\1)[^\\])*?)\1/) ||
    code.match(/title\s*:\s*(["'`])((?:\\.|(?!\1)[^\\])*?)\1/);
  if (m) return m[2].replace(/\\(["'`\\])/g, "$1").trim() || null;
  const h = code.match(/<(?:title|h1|h2)[^>]*>([^<]{1,120})</i);
  return h ? h[1].trim() || null : null;
}

/** Best-effort chart title for headers, saved-chart names and export file names. */
export function extractChartTitle(option: ChartOption | undefined): string | null {
  const spec = normalizeChart(option);
  if (!spec) return null;
  return spec.title?.trim() || titleFromCode(spec.code);
}
