const STORAGE_KEY = "chartai_saved_charts";
const MAX_SAVED_CHARTS = 100;

function titleFromObject(option: Record<string, unknown>): string | null {
  const title = option.title;
  if (!title || typeof title !== "object") return null;
  const t = (Array.isArray(title) ? title[0] : title) as Record<string, unknown> | undefined;
  const text = t?.text;
  return typeof text === "string" && text.trim() ? text.trim() : null;
}

/** Best-effort extraction of `title.text` from an option object, JSON string or JS code string. */
export function extractChartTitle(option: unknown): string | null {
  if (!option) return null;
  if (typeof option === "object") return titleFromObject(option as Record<string, unknown>);
  const str = String(option);
  try {
    const parsed = JSON.parse(str);
    if (parsed && typeof parsed === "object") return titleFromObject(parsed);
  } catch {
    // not JSON — JavaScript code
  }
  const m = str.match(/title\s*:\s*\[?\s*\{[^{}]*?\btext\s*:\s*(["'`])((?:\\.|(?!\1)[^\\])*?)\1/);
  return m ? m[2].replace(/\\(["'`\\])/g, "$1").trim() || null : null;
}

export type SavedChart = {
  id: string;
  createdAt: number;
  option: string;
  title: string;
};

export function getSavedCharts(): SavedChart[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((c): c is SavedChart => !!c && typeof c.id === "string" && typeof c.option === "string")
      : [];
  } catch {
    return [];
  }
}

function writeCharts(charts: SavedChart[]): void {
  let list = charts.slice(0, MAX_SAVED_CHARTS);
  // If storage is full, drop the oldest charts until it fits.
  while (list.length > 0) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      return;
    } catch {
      list = list.slice(0, -1);
    }
  }
  localStorage.removeItem(STORAGE_KEY);
}

export function saveChart(option: string, fallbackTitle?: string): SavedChart {
  const charts = getSavedCharts();
  const id = `chart_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const chartTitle = extractChartTitle(option) || fallbackTitle || `Chart ${charts.length + 1}`;
  const item: SavedChart = {
    id,
    createdAt: Date.now(),
    option,
    title: chartTitle,
  };
  writeCharts([item, ...charts]);
  return item;
}

export function deleteChart(id: string): void {
  writeCharts(getSavedCharts().filter((c) => c.id !== id));
}
