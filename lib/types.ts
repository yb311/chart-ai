export type RendererType =
  | "echarts"
  | "plotly"
  | "diagram"
  | "table"
  | "timeline"
  | "dashboard"
  | "venn"
  | "sequence"
  | "html";

export const RENDERERS: RendererType[] = [
  "echarts",
  "plotly",
  "diagram",
  "table",
  "timeline",
  "dashboard",
  "venn",
  "sequence",
  "html",
];

/** Template renderers whose "code" is a JSON spec rather than JavaScript / HTML. */
export const JSON_RENDERERS: ReadonlySet<RendererType> = new Set<RendererType>([
  "diagram",
  "table",
  "timeline",
  "dashboard",
  "venn",
  "sequence",
]);

/** A chart produced by the AI: which renderer draws it, and its code / JSON spec. */
export type ChartSpec = {
  renderer: RendererType;
  code: string;
  title?: string;
};

/**
 * Stored chart value. New charts are ChartSpec objects; older data may be a plain
 * ECharts code string or an ECharts option object.
 */
export type ChartOption = ChartSpec | string | Record<string, unknown> | null;

export type Message = {
  id: string;
  role: "user" | "ai";
  text: string;
  chartOption?: ChartOption;
};
