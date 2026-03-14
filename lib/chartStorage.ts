const STORAGE_KEY = "chartai_saved_charts";

function extractChartTitle(option: string | object): string | null {
  if (typeof option === "object" && option !== null) {
    const title = (option as Record<string, unknown>)?.title;
    if (title && typeof title === "object") {
      const t = Array.isArray(title) ? (title as Record<string, unknown>[])[0] : title;
      const text = (t as Record<string, unknown>)?.text;
      return typeof text === "string" ? text : null;
    }
    return null;
  }
  const str = String(option);
  try {
    const parsed = JSON.parse(str);
    if (parsed?.title) {
      const t = Array.isArray(parsed.title) ? parsed.title[0] : parsed.title;
      return t?.text || null;
    }
  } catch {
    // not JSON
  }
  const m = str.match(/title\s*:\s*\{\s*text\s*:\s*["']([^"']+)["']/);
  return m ? m[1] : null;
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
    return JSON.parse(raw);
  } catch {
    return [];
  }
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
  charts.unshift(item);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(charts));
  return item;
}

export function deleteChart(id: string): void {
  const charts = getSavedCharts().filter((c) => c.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(charts));
}
