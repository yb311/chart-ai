"use client";

import { useState, useEffect, useRef } from "react";
import { v4 as uuidv4 } from "uuid";
import Landing from "@/components/Landing";
import Editor from "@/components/Editor";
import { saveChart, getSavedCharts } from "@/lib/chartStorage";
import { getApiKey, useHasApiKey } from "@/lib/apiKeyStorage";
import { useTheme } from "next-themes";
import { generateChart, type GenerationStage } from "@/lib/gemini";
import { validateChart } from "@/lib/sandboxClient";
import { decodeShare, sharedChartInLocation } from "@/lib/share";
import type { ChartOption, ChartSpec, Message } from "@/lib/types";

const HAS_ENTERED_KEY = "chartai_has_entered_editor";
const MESSAGES_KEY = "chartai_messages";
const OPTION_KEY = "chartai_option";

export type SendMessageOptions = { attachedData?: string };

function loadMessages(): Message[] {
  try {
    const raw = localStorage.getItem(MESSAGES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((m): m is Message => !!m && typeof m.id === "string" && typeof m.text === "string")
      : [];
  } catch {
    console.error("Failed to parse messages from local storage");
    return [];
  }
}

function loadOption(): ChartOption {
  const raw = localStorage.getItem(OPTION_KEY);
  if (!raw || raw === "undefined" || raw === "null") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function persist(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch (e) {
    console.warn("Failed to save to local storage", e);
  }
}

export default function ChartApp() {
  const [messages, setMessages] = useState<Message[]>(loadMessages);
  const [currentOption, setCurrentOption] = useState<ChartOption>(loadOption);
  const [isLoading, setIsLoading] = useState(false);
  const [stage, setStage] = useState<GenerationStage | null>(null);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const { resolvedTheme } = useTheme();
  const [hasEnteredEditor, setHasEnteredEditor] = useState(
    () =>
      localStorage.getItem(HAS_ENTERED_KEY) === "1" || messages.length > 0 || getSavedCharts().length > 0,
  );
  const hasKey = useHasApiKey();
  // Incremented whenever the conversation is reset, so stale responses are discarded.
  const requestIdRef = useRef(0);

  useEffect(() => {
    persist(MESSAGES_KEY, JSON.stringify(messages));
    persist(OPTION_KEY, currentOption ? JSON.stringify(currentOption) : null);
  }, [messages, currentOption]);

  useEffect(() => {
    if (hasEnteredEditor) persist(HAS_ENTERED_KEY, "1");
  }, [hasEnteredEditor]);

  // Open a chart shared by link (#c=...). It joins the conversation as a new message,
  // is added to Saved charts, and the fragment is removed so a reload keeps local state.
  useEffect(() => {
    const encoded = sharedChartInLocation();
    if (!encoded) return;
    let cancelled = false;
    decodeShare(encoded).then((spec) => {
      if (cancelled) return;
      history.replaceState(null, "", window.location.pathname + window.location.search);
      requestIdRef.current++;
      setIsLoading(false);
      setStage(null);
      setStreamingText(null);
      setHasEnteredEditor(true);
      if (!spec) {
        setMessages((prev) => [
          ...prev,
          { id: uuidv4(), role: "ai", text: "This share link is incomplete or damaged, so the chart couldn't be opened." },
        ]);
        return;
      }
      const title = spec.title || "Untitled chart";
      setMessages((prev) => [...prev, { id: uuidv4(), role: "ai", text: `Opened a shared chart: **${title}**`, chartOption: spec }]);
      setCurrentOption(spec);
      try {
        saveChart(JSON.stringify(spec), title);
      } catch (e) {
        console.warn("Failed to save chart", e);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSendMessage = async (text: string, options?: SendMessageOptions) => {
    const attachedData = options?.attachedData?.trim() || undefined;
    if ((!text.trim() && !attachedData) || isLoading) return;

    setHasEnteredEditor(true);

    const prompt = text.trim() || "Create a chart from the attached data";
    const userMsg: Message = { id: uuidv4(), role: "user", text: prompt };
    const history = messages;
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);
    const requestId = ++requestIdRef.current;

    try {
      const apiKey = getApiKey();
      if (!apiKey) {
        throw new Error("Please enter your Gemini API key in Settings.");
      }
      const { message, chart } = await generateChart({
        apiKey,
        text: prompt,
        history,
        currentOption,
        attachedData,
        onProgress: (s) => {
          if (requestId === requestIdRef.current) setStage(s);
        },
        onMessageText: (t) => {
          if (requestId === requestIdRef.current) setStreamingText(t);
        },
        validate: async (spec) => {
          const result = await validateChart(spec, resolvedTheme === "dark" ? "dark" : "light");
          return result.ok ? null : result.error || "Unknown rendering error";
        },
      });
      if (requestId !== requestIdRef.current) return;

      const aiMsg: Message = { id: uuidv4(), role: "ai", text: message, chartOption: chart };
      setMessages((prev) => [...prev, aiMsg]);
      if (chart) {
        setCurrentOption(chart);
        try {
          saveChart(JSON.stringify(chart), chart.title || prompt.slice(0, 50));
        } catch (e) {
          console.warn("Failed to save chart", e);
        }
      }
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      console.error("Error sending message:", error);
      const errorMsg: Message = {
        id: uuidv4(),
        role: "ai",
        text: `Sorry, I encountered an error while processing your request: ${
          error instanceof Error ? error.message : String(error)
        }`,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
        setStage(null);
        setStreamingText(null);
      }
    }
  };

  const handleRollback = (messageId: string) => {
    const index = messages.findIndex((m) => m.id === messageId);
    if (index === -1) return;
    requestIdRef.current++;
    setIsLoading(false);
    setStage(null);
    setStreamingText(null);
    const newMessages = messages.slice(0, index + 1);
    setMessages(newMessages);

    // Restore the last chart in the remaining conversation
    let lastOption: ChartOption = null;
    for (let i = newMessages.length - 1; i >= 0; i--) {
      if (newMessages[i].chartOption) {
        lastOption = newMessages[i].chartOption ?? null;
        break;
      }
    }
    setCurrentOption(lastOption);
  };

  const handleClear = () => {
    requestIdRef.current++;
    setIsLoading(false);
    setStage(null);
    setStreamingText(null);
    setMessages([]);
    setCurrentOption(null);
  };

  const handleSelectChart = (option: string) => {
    setCurrentOption(option);
  };

  /** A chart edited by hand in the data view replaces the current chart (and the message that made it). */
  const handleEditChart = (spec: ChartSpec) => {
    setCurrentOption(spec);
    setMessages((prev) => {
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i].chartOption) {
          const next = prev.slice();
          next[i] = { ...prev[i], chartOption: spec };
          return next;
        }
      }
      return prev;
    });
  };

  const showLanding = messages.length === 0 && !hasEnteredEditor;

  return showLanding ? (
    <Landing onSendMessage={handleSendMessage} isLoading={isLoading} hasApiKey={hasKey} />
  ) : (
    <Editor
      messages={messages}
      currentOption={currentOption}
      isLoading={isLoading}
      loadingStage={stage}
      streamingText={streamingText}
      onEditChart={handleEditChart}
      onSendMessage={handleSendMessage}
      onRollback={handleRollback}
      onClear={handleClear}
      onSelectChart={handleSelectChart}
      hasApiKey={hasKey}
    />
  );
}
