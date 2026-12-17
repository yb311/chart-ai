import { GoogleGenAI, type Content, type GenerateContentParameters } from "@google/genai";
import type { ChartOption, ChartSpec, Message, RendererType } from "@/lib/types";
import { RENDERERS } from "@/lib/types";
import { normalizeChart } from "@/lib/chartSpec";
import { NO_NEW_DATA, buildChartPrompt, buildDataPrompt, buildRepairPrompt } from "@/lib/prompts";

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

const MAX_HISTORY = 20;
const MAX_REPAIRS = 2;

export type GenerationStage = "research" | "design" | "check" | "repair";

export type GenerateChartParams = {
  apiKey: string;
  text: string;
  history: Message[];
  currentOption: ChartOption;
  attachedData?: string;
  useWebSearch?: boolean;
  /** Called as the pipeline moves between stages (for progress UI). */
  onProgress?: (stage: GenerationStage) => void;
  /** Renders the chart off-screen and returns an error message if it fails. */
  validate?: (spec: ChartSpec) => Promise<string | null>;
};

export type GenerateChartResult = {
  message: string;
  chart: ChartSpec | null;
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

const CHART_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    message: { type: "string", description: "Short friendly reply to the user explaining what was made." },
    renderer: { type: "string", enum: RENDERERS, description: "Which renderer draws the chart." },
    title: { type: "string", description: "Short chart title." },
    code: { type: "string", description: "Code or JSON spec for the chosen renderer." },
  },
  required: ["message", "renderer", "title", "code"],
};

/** Turn the model's JSON into a chart spec (or null when no chart was produced). */
function toResult(parsed: Record<string, unknown>): GenerateChartResult {
  const renderer = (
    RENDERERS.includes(parsed.renderer as RendererType) ? parsed.renderer : "echarts"
  ) as RendererType;
  let code: unknown = parsed.code ?? parsed.echartsOptionCode ?? parsed.echartsOption ?? "";
  if (code && typeof code === "object") code = JSON.stringify(code);
  let codeStr = typeof code === "string" ? code : "";
  codeStr =
    renderer === "html"
      ? stripCodeFence(codeStr, "html")
      : stripCodeFence(codeStr, renderer === "diagram" || renderer === "table" || renderer === "timeline" ? "json" : "javascript|js");

  const title = typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim() : undefined;
  const message =
    typeof parsed.message === "string" && parsed.message.trim()
      ? parsed.message
      : codeStr
        ? "Here is your chart."
        : "I couldn't create a chart for that request.";
  return { message, chart: codeStr ? { renderer, code: codeStr, title } : null };
}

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
  onProgress,
  validate,
}: GenerateChartParams): Promise<GenerateChartResult> {
  try {
    const ai = new GoogleGenAI({ apiKey });
    const historyContents = toHistoryContents(history);
    const current = normalizeChart(currentOption);

    // Step 1: gather data (user-supplied, or looked up with Google Search).
    let data: string | null = null;
    if (attachedData) {
      data = attachedData;
    } else {
      onProgress?.("research");
      const dataResponse = await generateWithFallback(ai, {
        contents: [...historyContents, { role: "user", parts: [{ text: buildDataPrompt(text) }] }],
        config: useWebSearch ? { tools: [{ googleSearch: {} }] } : {},
      });
      const fetched = dataResponse.text?.trim() || "";
      data = fetched && !fetched.includes(NO_NEW_DATA) ? fetched : null;
    }

    // Step 2: design the chart as structured JSON.
    onProgress?.("design");
    const contents: Content[] = [
      ...historyContents,
      { role: "user", parts: [{ text: buildChartPrompt(text, data, current) }] },
    ];
    const config = { responseMimeType: "application/json", responseJsonSchema: CHART_RESPONSE_SCHEMA };

    let result: GenerateChartResult | null = null;
    for (let attempt = 0; attempt <= MAX_REPAIRS; attempt++) {
      const response = await generateWithFallback(ai, { contents, config });
      const resultText = response.text;
      if (!resultText) {
        const reason = response.promptFeedback?.blockReason || response.candidates?.[0]?.finishReason;
        throw new Error(`No response from Gemini${reason ? ` (${reason})` : ""}. Please try again.`);
      }
      const candidate = toResult(parseModelJson(resultText));
      result = candidate;
      if (!candidate.chart || !validate) break;

      // Step 3: render it off-screen; if it fails, send the error back for a fix.
      onProgress?.("check");
      const error = await validate(candidate.chart);
      if (!error) break;
      if (attempt === MAX_REPAIRS) break; // give up and show the last attempt (with its error)
      onProgress?.("repair");
      contents.push({ role: "model", parts: [{ text: resultText }] });
      contents.push({ role: "user", parts: [{ text: buildRepairPrompt(error) }] });
    }

    return result ?? { message: "I couldn't create a chart for that request.", chart: null };
  } catch (error) {
    throw new Error(describeError(error));
  }
}
