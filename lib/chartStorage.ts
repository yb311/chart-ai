import { extractChartTitle } from "@/lib/chartSpec";

const STORAGE_KEY = "chartai_saved_charts";
const MAX_SAVED_CHARTS = 100;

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
