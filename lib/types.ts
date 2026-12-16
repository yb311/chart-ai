export type Message = {
  id: string;
  role: "user" | "ai";
  text: string;
  /** ECharts option: JavaScript code (string) declaring `option`, or a plain option object (legacy). */
  chartOption?: ChartOption;
};

export type ChartOption = string | Record<string, unknown> | null;
