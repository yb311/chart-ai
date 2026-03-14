"use client";

import { useState, useEffect, useRef } from "react";
import { v4 as uuidv4 } from "uuid";
import Landing from "@/components/Landing";
import Editor from "@/components/Editor";
import { GoogleGenAI } from "@google/genai";

export type Message = {
  id: string;
  role: "user" | "ai";
  text: string;
  chartOption?: any;
};

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [currentOption, setCurrentOption] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    const savedMessages = localStorage.getItem("chartai_messages");
    const savedOption = localStorage.getItem("chartai_option");
    if (savedMessages) {
      try {
        setMessages(JSON.parse(savedMessages));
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

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || isLoading) return;

    const userMsg: Message = { id: uuidv4(), role: "user", text };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("NEXT_PUBLIC_GEMINI_API_KEY is not defined in the environment.");
      }
      const ai = new GoogleGenAI({ apiKey });

      // Step 1: Get data using flash preview with search grounding
      const dataResponse = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `The user wants to create or modify a chart.
User request: "${text}"

If the user is asking for data (e.g., "population of US states", "tech stock prices", "GDP of European countries"), use Google Search to find the most accurate and up-to-date data.
Summarize the data clearly so it can be used to build a chart.
If the user is just asking to modify the existing chart (e.g., "change color to red", "make it a pie chart"), just reply with exactly "NO_NEW_DATA_NEEDED".`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const fetchedData = dataResponse.text?.trim() || "NO_NEW_DATA_NEEDED";

      // Step 2: Generate ECharts option using pro preview
      const prompt = `You are an expert data visualization assistant using Apache ECharts.
The user wants to create or modify a chart.

User request: "${text}"

${fetchedData !== "NO_NEW_DATA_NEEDED" ? `Here is the data fetched from the web:\n${fetchedData}\n` : ""}

Current ECharts option (if any):
${currentOption ? JSON.stringify(currentOption, null, 2) : "None"}

Your task is to generate a valid JSON object containing:
1. "message": A friendly response to the user explaining what you did.
2. "echartsOptionCode": A string containing the raw JavaScript code to generate the chart. 
   - The code MUST declare a variable named \`option\` containing the ECharts option object.
   - DO NOT include \`myChart.setOption(option)\`, the sandbox will handle that.
   - You CAN use JavaScript functions (e.g., for formatters).
   - You CAN use \`$.get\` or \`fetch\` if you need to load external data (like maps or JSON). If you do, assign the option inside the callback and call \`myChart.setOption(option)\` manually inside the callback.
   - Make it look beautiful and modern.
   - IMPORTANT: Do not hardcode text colors, line colors, or background colors. The chart will be rendered in a sandbox that automatically handles dark/light mode. If you must specify colors, use variables or check the theme. The sandbox will inject a \`theme\` variable ('dark' or 'light'). Use \`theme === 'dark'\` to adjust colors if necessary, but prefer letting ECharts handle it automatically.

IMPORTANT: Return ONLY the JSON object. Do not include any markdown formatting like \`\`\`json or \`\`\`.`;

      const chartResponse = await ai.models.generateContent({
        model: "gemini-3.1-pro-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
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

  if (!isMounted) return null;

  return (
    <>
      {messages.length === 0 ? (
        <Landing onSendMessage={handleSendMessage} isLoading={isLoading} />
      ) : (
        <Editor
          messages={messages}
          currentOption={currentOption}
          isLoading={isLoading}
          onSendMessage={handleSendMessage}
          onRollback={handleRollback}
          onClear={handleClear}
        />
      )}
    </>
  );
}
