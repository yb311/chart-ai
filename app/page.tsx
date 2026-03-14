"use client";

import { useState, useEffect } from "react";
import { v4 as uuidv4 } from "uuid";
import Landing from "@/components/Landing";
import Editor from "@/components/Editor";
import { GoogleGenAI } from "@google/genai";
import { saveChart, getSavedCharts } from "@/lib/chartStorage";
import { getApiKey, hasApiKey } from "@/lib/apiKeyStorage";

export type Message = {
  id: string;
  role: "user" | "ai";
  text: string;
  chartOption?: any;
};

const HAS_ENTERED_KEY = "chartai_has_entered_editor";

function getHasEnteredEditor(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(HAS_ENTERED_KEY) === "1";
}

function setHasEnteredEditor() {
  if (typeof window !== "undefined") {
    localStorage.setItem(HAS_ENTERED_KEY, "1");
  }
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [currentOption, setCurrentOption] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [hasEnteredEditor, setHasEnteredEditorState] = useState(false);
  const [hasKey, setHasKey] = useState(false);

  useEffect(() => {
    setHasKey(hasApiKey());
  }, []);

  useEffect(() => {
    const handler = () => setHasKey(hasApiKey());
    window.addEventListener("chartai-apikey-changed", handler);
    return () => window.removeEventListener("chartai-apikey-changed", handler);
  }, []);

  useEffect(() => {
    setIsMounted(true);
    const savedMessages = localStorage.getItem("chartai_messages");
    const savedOption = localStorage.getItem("chartai_option");
    if (savedMessages) {
      try {
        const parsed = JSON.parse(savedMessages);
        setMessages(parsed);
        if (parsed.length > 0) setHasEnteredEditor();
      } catch (e) {
        console.error("Failed to parse messages from local storage");
      }
    }
    if (savedOption) {
      if (savedOption === "undefined") {
        setCurrentOption(null);
      } else {
        try {
          setCurrentOption(JSON.parse(savedOption));
        } catch (e) {
          console.error("Failed to parse option from local storage, falling back to raw string");
          setCurrentOption(savedOption);
        }
      }
    }
    if (getSavedCharts().length > 0) setHasEnteredEditor();
    setHasEnteredEditorState(getHasEnteredEditor());
  }, []);

  useEffect(() => {
    if (isMounted) {
      localStorage.setItem("chartai_messages", JSON.stringify(messages));
      if (currentOption !== undefined) {
        localStorage.setItem("chartai_option", JSON.stringify(currentOption));
      } else {
        localStorage.removeItem("chartai_option");
      }
    }
  }, [messages, currentOption, isMounted]);

  const [webSearchEnabled, setWebSearchEnabled] = useState(true);

  const handleSendMessage = async (text: string, options?: { useWebSearch?: boolean; attachedData?: string }) => {
    const hasContent = text.trim() || options?.attachedData;
    if (!hasContent || isLoading) return;

    setHasEnteredEditor();
    setHasEnteredEditorState(true);

    const useWebSearch = options?.useWebSearch ?? webSearchEnabled;
    const displayText = text.trim() || "Create a chart from the attached data";
    const userMsg: Message = { id: uuidv4(), role: "user", text: displayText };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const apiKey = getApiKey();
      if (!apiKey) {
        throw new Error("Please enter your Gemini API key in Settings.");
      }
      const ai = new GoogleGenAI({ apiKey });
      const model = process.env.NEXT_PUBLIC_GEMINI_MODEL || "gemini-3-flash-preview";

      const MAX_HISTORY = 20;
      const historyContents = messages.slice(-MAX_HISTORY).map((msg) => ({
        role: msg.role === "user" ? "user" as const : "model" as const,
        parts: [{ text: msg.text }],
      }));

      const attachedData = options?.attachedData;
      let fetchedData: string;

      if (attachedData) {
        fetchedData = attachedData;
      } else {
        const dataPrompt = `The user wants to create or modify a chart.
User request: "${text}"

If the user is asking for data (e.g., "population of US states", "tech stock prices", "GDP of European countries"), use Google Search to find the most accurate and up-to-date data.
Summarize the data clearly so it can be used to build a chart.
If the user is just asking to modify the existing chart (e.g., "change color to red", "make it a pie chart"), just reply with exactly "NO_NEW_DATA_NEEDED".`;

        const dataContents = [...historyContents, { role: "user" as const, parts: [{ text: dataPrompt }] }];
        const dataConfig: { tools?: { googleSearch: {} }[] } = {};
        if (useWebSearch) dataConfig.tools = [{ googleSearch: {} }];

        const dataResponse = await ai.models.generateContent({
          model,
          contents: dataContents,
          config: dataConfig,
        });
        fetchedData = dataResponse.text?.trim() || "NO_NEW_DATA_NEEDED";
      }

      const chartPrompt = `You are an expert data visualization assistant using Apache ECharts.
The user wants to create or modify a chart.

User request: "${text}"

${fetchedData !== "NO_NEW_DATA_NEEDED" ? `Here is the data (tab-separated, first row is header):\n${fetchedData}\n` : ""}

Current ECharts option (if any):
${currentOption ? JSON.stringify(currentOption, null, 2) : "None"}

Your task is to generate a valid JSON object containing:
1. "message": A friendly response to the user explaining what you did.
2. "echartsOptionCode": A string containing the raw JavaScript code to generate the chart. 
   - CRITICAL: When the user does not specify otherwise, use the **most standard** chart type for the data. Do NOT add any extra elements (e.g., extra legends, annotations, markLine, markPoint, dataZoom, graphic, custom decorations) unless the user explicitly requests them. Keep the chart minimal and standard.
   - The code MUST declare a variable named \`option\` containing the ECharts option object.
   - DO NOT include \`myChart.setOption(option)\`, the sandbox will handle that.
   - You CAN use JavaScript functions (e.g., for formatters).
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

IMPORTANT: Return ONLY the JSON object. Do not include any markdown formatting like \`\`\`json or \`\`\`.`;

      const chartContents = [...historyContents, { role: "user" as const, parts: [{ text: chartPrompt }] }];

      const chartConfig: { responseMimeType: string; tools?: { googleSearch: {} }[] } = {
        responseMimeType: "application/json",
      };
      if (useWebSearch) chartConfig.tools = [{ googleSearch: {} }];

      const chartResponse = await ai.models.generateContent({
        model,
        contents: chartContents,
        config: chartConfig,
      });

      const resultText = chartResponse.text;
      if (!resultText) {
        throw new Error("No response from Gemini");
      }

      // Strip markdown formatting if present
      const cleanedText = resultText.replace(/^```(?:json)?\n?/i, "").replace(/\n?```$/i, "").trim();
      const data = JSON.parse(cleanedText);

      let chartCode = data.echartsOptionCode || data.echartsOption || null;
      if (typeof chartCode === 'string') {
        chartCode = chartCode.replace(/^```(?:javascript|js)?\n?/i, "").replace(/\n?```$/i, "").trim();
      }

      const aiMsg: Message = {
        id: uuidv4(),
        role: "ai",
        text: data.message,
        chartOption: chartCode,
      };

      setMessages((prev) => [...prev, aiMsg]);
      setCurrentOption(chartCode);
      if (chartCode) {
        saveChart(typeof chartCode === "string" ? chartCode : JSON.stringify(chartCode), displayText.slice(0, 50));
      }
    } catch (error: any) {
      console.error("Error sending message:", error);
      const errorMsg: Message = {
        id: uuidv4(),
        role: "ai",
        text: `Sorry, I encountered an error while processing your request: ${error?.message || JSON.stringify(error)}`,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRollback = (messageId: string) => {
    const index = messages.findIndex((m) => m.id === messageId);
    if (index !== -1) {
      const newMessages = messages.slice(0, index + 1);
      setMessages(newMessages);
      
      // Find the last chart option in the new messages array
      let lastOption = null;
      for (let i = newMessages.length - 1; i >= 0; i--) {
        if (newMessages[i].chartOption) {
          lastOption = newMessages[i].chartOption;
          break;
        }
      }
      setCurrentOption(lastOption);
    }
  };

  const handleClear = () => {
    setMessages([]);
    setCurrentOption(null);
    localStorage.removeItem("chartai_messages");
    localStorage.removeItem("chartai_option");
  };

  const handleSelectChart = (option: string) => {
    setCurrentOption(option);
  };

  if (!isMounted) return null;

  const showLanding = messages.length === 0 && !hasEnteredEditor;

  return (
    <>
      {showLanding ? (
        <Landing
          onSendMessage={handleSendMessage}
          isLoading={isLoading}
          webSearchEnabled={webSearchEnabled}
          onWebSearchChange={setWebSearchEnabled}
          hasApiKey={hasKey}
        />
      ) : (
        <Editor
          messages={messages}
          currentOption={currentOption}
          isLoading={isLoading}
          onSendMessage={handleSendMessage}
          onRollback={handleRollback}
          onClear={handleClear}
          onSelectChart={handleSelectChart}
          webSearchEnabled={webSearchEnabled}
          onWebSearchChange={setWebSearchEnabled}
        />
      )}
    </>
  );
}
