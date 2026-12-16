import { GoogleGenAI, type Content, type GenerateContentParameters } from "@google/genai";
import type { ChartOption, Message } from "@/lib/types";

/** Default model: Gemini 4 Hydrogen — Google's fast, cost-efficient tier (successor to Gemini Flash). */
export const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";

// Set when the configured model turned out to be unavailable, so later requests skip it.
let fallbackToDefault = false;

export function getGeminiModel(): string {
  if (fallbackToDefault) return DEFAULT_GEMINI_MODEL;
  return process.env.NEXT_PUBLIC_GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

function isModelNotFound(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  return /NOT_FOUND|\b404\b|model.*(not found|not supported)/i.test(raw);
}

/**
 * Calls generateContent with the configured model. If that model is unavailable
 * (e.g. an outdated NEXT_PUBLIC_GEMINI_MODEL), retries once with the default model.
 */
async function generateWithFallback(ai: GoogleGenAI, params: Omit<GenerateContentParameters, "model">) {
  const model = getGeminiModel();
  try {
    return await ai.models.generateContent({ ...params, model });
  } catch (error) {
    if (model === DEFAULT_GEMINI_MODEL || !isModelNotFound(error)) throw error;
    console.warn(`Gemini model "${model}" is unavailable; falling back to "${DEFAULT_GEMINI_MODEL}".`);
    fallbackToDefault = true;
    return await ai.models.generateContent({ ...params, model: DEFAULT_GEMINI_MODEL });
  }
}

const NO_NEW_DATA = "NO_NEW_DATA_NEEDED";
const MAX_HISTORY = 20;

export type GenerateChartParams = {
  apiKey: string;
  text: string;
  history: Message[];
  currentOption: ChartOption;
  attachedData?: string;
  useWebSearch?: boolean;
};

export type GenerateChartResult = {
  message: string;
  chartCode: string | null;
};

function toHistoryContents(history: Message[]): Content[] {
  const contents: Content[] = history
    .slice(-MAX_HISTORY)
    .filter((m) => typeof m.text === "string" && m.text.trim() !== "")
    .map((m) => ({
      role: m.role === "user" ? "user" : "model",
      parts: [{ text: m.text }],
    }));
  // The conversation should start with a user turn.
  while (contents.length > 0 && contents[0].role !== "user") contents.shift();
  return contents;
}

function stringifyOption(option: ChartOption): string {
  if (!option) return "None";
  return typeof option === "string" ? option : JSON.stringify(option, null, 2);
}

function stripCodeFence(text: string, langs: string): string {
  const re = new RegExp("^```(?:" + langs + ")?\\s*\\n?", "i");
  return text.trim().replace(re, "").replace(/\n?```\s*$/i, "").trim();
}

/** Parse the model's JSON reply, tolerating code fences or extra text around the object. */
export function parseModelJson(text: string): Record<string, unknown> {
  const cleaned = stripCodeFence(text, "json");
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("The AI returned a response that could not be parsed. Please try again.");
  }
}

function buildDataPrompt(text: string): string {
  return `The user wants to create or modify a chart.
User request: "${text}"

If the user is asking for data (e.g., "population of US states", "tech stock prices", "GDP of European countries"), use Google Search to find the most accurate and up-to-date data.
Summarize the data clearly so it can be used to build a chart.
If the user is just asking to modify the existing chart (e.g., "change color to red", "make it a pie chart"), just reply with exactly "${NO_NEW_DATA}".`;
}

function buildChartPrompt(text: string, data: string | null, currentOption: ChartOption): string {
  return `You are an expert data visualization assistant using Apache ECharts 6.
The user wants to create or modify a chart.

User request: "${text}"

${data ? `Here is the data (tab-separated tables have the header in the first row):\n${data}\n` : ""}

Current ECharts option code (if any):
${stringifyOption(currentOption)}

Your task is to generate a valid JSON object containing:
1. "message": A friendly response to the user explaining what you did. Reply in the same language the user wrote in.
2. "echartsOptionCode": A string containing the raw JavaScript code to generate the chart.
   - CRITICAL: When the user does not specify otherwise, use the **most standard** chart type for the data. Do NOT add any extra elements (e.g., extra legends, annotations, markLine, markPoint, dataZoom, graphic, custom decorations) unless the user explicitly requests them. Keep the chart minimal and standard.
   - The code MUST declare a variable named \`option\` containing the ECharts option object.
   - DO NOT include \`myChart.setOption(option)\`, the sandbox will handle that.
   - You CAN use JavaScript functions (e.g., for formatters).
   - Always include a short, descriptive \`title.text\`.
   - For MAP charts: The sandbox auto-loads all map GeoJSON. Just set \`series[].map\` or \`geo.map\` to one of these names:
     * \`"world"\` — world map with all countries (feature names: "China", "United States", "Russia", "Japan", "France", "Germany", "Brazil", "India", "United Kingdom", "Australia", "Korea", etc.)
     * \`"china"\` — China provinces map (feature names: "北京", "上海", "广东", "浙江", etc.)
     * \`"USA"\` — US states map (feature names: "Alabama", "Alaska", "California", "Texas", "New York", etc.)
     * Province names like \`"beijing"\`, \`"shanghai"\`, \`"guangdong"\`, etc. for individual Chinese province maps
     * Any country English name like \`"Iceland"\`, \`"Brazil"\`, \`"France"\`, \`"Ireland"\`, \`"Switzerland"\`, \`"Uruguay"\` — all 200+ countries supported with subdivision data
     CRITICAL: Do NOT use \`$.get\`, \`fetch\`, or \`echarts.registerMap\` to load map data. The sandbox handles it automatically. Just set the map name in the option.
     CRITICAL for map data: The \`data\` array must use the EXACT region names from the map. For USA use state names (Alabama, California). For China use province names (北京, 广东). For UK use: \`[{name: "England", value: 100}, {name: "Scotland", value: 80}, {name: "Wales", value: 50}, {name: "Northern Ireland", value: 30}]\` — NOT "United Kingdom" as one region. For other countries, use the subdivision names (states/provinces/regions) from the map.
   - You CAN use \`$.get\` or \`fetch\` for non-map data (like CSV, JSON data files).
   - Make it look beautiful and modern.
   - IMPORTANT: Do not hardcode text colors, line colors, or background colors. The chart will be rendered in a sandbox that automatically handles dark/light mode. If you must specify colors, use variables or check the theme. The sandbox will inject a \`theme\` variable ('dark' or 'light'). Use \`theme === 'dark'\` to adjust colors if necessary, but prefer letting ECharts handle it automatically.
   - For PIE/DOUGHNUT charts: use \`avoidLabelOverlap: true\`, \`labelLayout: { moveOverlap: 'shiftY', hideOverlap: false }\`, and \`label: { overflow: 'break', width: 90 }\` to prevent label crowding and text overlap. Prefer \`position: 'outside'\` for labels when there are many segments.
   - PIE vs DONUT: Use **solid pie chart** (实心饼图) as DEFAULT: \`radius: '60%'\` or \`radius: ['0%', '60%']\`. Use **donut/ring chart** (环形图) ONLY when user explicitly says "环形图", "donut", "doughnut", or "空心". When user says "饼图", "比例", "占比", "pie chart" without specifying ring/donut, always use solid pie.
   - If the request cannot be charted, set "echartsOptionCode" to an empty string and explain why in "message".

IMPORTANT: Return ONLY the JSON object. Do not include any markdown formatting like \`\`\`json or \`\`\`.`;
}

const CHART_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    message: { type: "string", description: "Friendly reply to the user explaining what was done." },
    echartsOptionCode: {
      type: "string",
      description: "JavaScript code that declares a variable named `option` holding the ECharts option.",
    },
  },
  required: ["message", "echartsOptionCode"],
};

function describeError(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : JSON.stringify(error);
  if (/API key not valid|API_KEY_INVALID|PERMISSION_DENIED|\b(401|403)\b/i.test(raw)) {
    return "Your Gemini API key was rejected. Please check it in Settings.";
  }
  if (/RESOURCE_EXHAUSTED|\b429\b|quota/i.test(raw)) {
    return "Gemini rate limit or quota exceeded. Please wait a moment and try again.";
  }
  if (isModelNotFound(error)) {
    return `The model "${getGeminiModel()}" is not available for this API key. (${raw.slice(0, 200)})`;
  }
  if (/Failed to fetch|NetworkError|network/i.test(raw)) {
    return "Network error while contacting Gemini. Please check your connection and try again.";
  }
  // Errors from the SDK often embed a JSON body; surface its message when possible.
  const m = raw.match(/"message"\s*:\s*"([^"]+)"/);
  return m ? m[1] : raw;
}

export async function generateChart({
  apiKey,
  text,
  history,
  currentOption,
  attachedData,
  useWebSearch = true,
}: GenerateChartParams): Promise<GenerateChartResult> {
  try {
    const ai = new GoogleGenAI({ apiKey });
    const historyContents = toHistoryContents(history);

    // Step 1: gather data (user-supplied, or looked up with Google Search).
    let data: string | null = null;
    if (attachedData) {
      data = attachedData;
    } else {
      const dataResponse = await generateWithFallback(ai, {
        contents: [...historyContents, { role: "user", parts: [{ text: buildDataPrompt(text) }] }],
        config: useWebSearch ? { tools: [{ googleSearch: {} }] } : {},
      });
      const fetched = dataResponse.text?.trim() || "";
      data = fetched && !fetched.includes(NO_NEW_DATA) ? fetched : null;
    }

    // Step 2: build the chart as structured JSON.
    const chartResponse = await generateWithFallback(ai, {
      contents: [
        ...historyContents,
        { role: "user", parts: [{ text: buildChartPrompt(text, data, currentOption) }] },
      ],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: CHART_RESPONSE_SCHEMA,
      },
    });

    const resultText = chartResponse.text;
    if (!resultText) {
      const reason = chartResponse.promptFeedback?.blockReason || chartResponse.candidates?.[0]?.finishReason;
      throw new Error(`No response from Gemini${reason ? ` (${reason})` : ""}. Please try again.`);
    }

    const parsed = parseModelJson(resultText);
    let chartCode: unknown = parsed.echartsOptionCode ?? parsed.echartsOption ?? null;
    if (chartCode && typeof chartCode === "object") chartCode = JSON.stringify(chartCode, null, 2);
    const code = typeof chartCode === "string" ? stripCodeFence(chartCode, "javascript|js") : "";

    const message =
      typeof parsed.message === "string" && parsed.message.trim()
        ? parsed.message
        : code
          ? "Here is your chart."
          : "I couldn't generate a chart for that request.";

    return { message, chartCode: code || null };
  } catch (error) {
    throw new Error(describeError(error));
  }
}
