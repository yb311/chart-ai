const STORAGE_KEY = "chartai_default_settings";

export type ChartDefaultSettings = {
  palette: string;
  background: string;
  fontFamily: string;
};

export const COLOR_PALETTES: Record<string, string[]> = {
  original: [],
  default: ['#5470c6', '#91cc75', '#fac858', '#ee6666', '#73c0de', '#3ba272', '#fc8452', '#9a60b4', '#ea7ccc'],
  vintage: ['#d87c7c', '#919e8b', '#d7ab82', '#6e7074', '#61a0a8', '#efa18d', '#787464', '#cc7e63', '#724e58', '#4b565b'],
  dark: ['#4992ff', '#7cffb2', '#fddd60', '#ff6e76', '#58d9f9', '#05c091', '#ff8a45', '#8d48e3', '#dd79ff'],
  macarons: ['#2ec7c9', '#b6a2de', '#5ab1ef', '#ffb980', '#d87a80', '#8d98b3', '#e5cf0d', '#97b552', '#95706d', '#dc69aa', '#07a2a4', '#9a7fd1', '#588dd5', '#f5994e', '#c05050', '#59678c', '#c9ab00', '#7eb00a', '#6f5553', '#c14089'],
  roma: ['#E01F54', '#001852', '#f5e8c8', '#b8d2c7', '#c6b38e', '#a4d8c2', '#f3d999', '#d3758f', '#dcc392', '#2e4783', '#82b6e9', '#ff6347', '#a092f1', '#0a915d', '#eaf889', '#6699FF', '#ff6666', '#3cb371', '#d5b158', '#38b6b6'],
  shine: ['#c12e34', '#e6b600', '#0098d9', '#2b821d', '#005eaa', '#339ca8', '#cda819', '#32a487'],
};

export const BACKGROUND_COLORS: Record<string, string> = {
  transparent: 'transparent',
  white: '#ffffff',
  light: '#f3f4f6',
  dark: '#111318',
};

export const FONT_FAMILIES: Record<string, string> = {
  sans: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
};

const DEFAULTS: ChartDefaultSettings = {
  palette: "original",
  background: "transparent",
  fontFamily: "sans",
};

export function getDefaultChartSettings(): ChartDefaultSettings {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<ChartDefaultSettings>;
    return {
      palette: parsed.palette && parsed.palette in COLOR_PALETTES ? parsed.palette : DEFAULTS.palette,
      background: parsed.background && parsed.background in BACKGROUND_COLORS ? parsed.background : DEFAULTS.background,
      fontFamily: parsed.fontFamily && parsed.fontFamily in FONT_FAMILIES ? parsed.fontFamily : DEFAULTS.fontFamily,
    };
  } catch {
    return DEFAULTS;
  }
}

export function setDefaultChartSettings(settings: Partial<ChartDefaultSettings>): void {
  if (typeof window === "undefined") return;
  const current = getDefaultChartSettings();
  const next = { ...current, ...settings };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}
