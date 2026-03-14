"use client";

import { useState, useEffect } from "react";
import { useTheme } from "next-themes";
import {
  getDefaultChartSettings,
  setDefaultChartSettings,
  COLOR_PALETTES,
  BACKGROUND_COLORS,
  FONT_FAMILIES,
} from "@/lib/chartSettings";
import { setApiKey, clearApiKey, hasApiKey } from "@/lib/apiKeyStorage";

const PALETTE_LABELS: Record<string, string> = {
  original: "AI Original",
  default: "Default",
  vintage: "Vintage",
  dark: "Dark",
  macarons: "Macarons",
  roma: "Roma",
  shine: "Shine",
};

const BG_LABELS: Record<string, string> = {
  transparent: "Transparent",
  white: "White",
  light: "Light Gray",
  dark: "Dark",
};

const FONT_LABELS: Record<string, string> = {
  sans: "Sans-serif",
  serif: "Serif",
  mono: "Monospace",
};

const GEMINI_KEY_URL = "https://aistudio.google.com/apikey";

export default function SettingsPanel() {
  const { setTheme, resolvedTheme } = useTheme();
  const [palette, setPalette] = useState("original");
  const [background, setBackground] = useState("transparent");
  const [fontFamily, setFontFamily] = useState("sans");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [apiKeyVisible, setApiKeyVisible] = useState(false);
  const [keyConfigured, setKeyConfigured] = useState(false);

  useEffect(() => {
    const s = getDefaultChartSettings();
    setPalette(s.palette);
    setBackground(s.background);
    setFontFamily(s.fontFamily);
    setKeyConfigured(hasApiKey());
  }, []);

  useEffect(() => {
    const handler = () => setKeyConfigured(hasApiKey());
    window.addEventListener("chartai-apikey-changed", handler);
    return () => window.removeEventListener("chartai-apikey-changed", handler);
  }, []);

  const handlePaletteChange = (v: string) => {
    setPalette(v);
    setDefaultChartSettings({ palette: v });
  };

  const handleBackgroundChange = (v: string) => {
    setBackground(v);
    setDefaultChartSettings({ background: v });
  };

  const handleFontChange = (v: string) => {
    setFontFamily(v);
    setDefaultChartSettings({ fontFamily: v });
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-surface-dark">
      <div className="px-6 py-4 border-b border-slate-200 dark:border-border-dark shrink-0">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Settings</h2>
      </div>
      <div className="flex-1 overflow-y-auto p-6 max-w-xl">
        <div className="space-y-6">
          <div>
            <span className="text-sm font-medium text-slate-700 dark:text-gray-300">Gemini API Key</span>
            <p className="text-xs text-slate-500 dark:text-gray-400 mt-1 mb-2">
              Stored in session only. Never sent to our servers.{" "}
              <a href={GEMINI_KEY_URL} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                Get key
              </a>
            </p>
            <div className="flex gap-2">
              <input
                type={apiKeyVisible ? "text" : "password"}
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={keyConfigured ? "Enter new key to update" : "Enter your Gemini API key"}
                className="flex-1 px-3 py-2 text-sm border border-slate-200 dark:border-border-dark rounded-lg bg-slate-50 dark:bg-border-dark/50 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => setApiKeyVisible((v) => !v)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-gray-300"
              >
                <span className="material-symbols-outlined text-[20px]">
                  {apiKeyVisible ? "visibility_off" : "visibility"}
                </span>
              </button>
            </div>
            <div className="flex gap-2 mt-2">
              <button
                type="button"
                onClick={() => {
                  if (apiKeyInput.trim()) {
                    setApiKey(apiKeyInput.trim());
                    setApiKeyInput("");
                    window.dispatchEvent(new Event("chartai-apikey-changed"));
                  }
                }}
                disabled={!apiKeyInput.trim()}
                className="px-3 py-1.5 text-sm rounded-lg bg-primary text-white hover:bg-blue-600 disabled:opacity-50"
              >
                {keyConfigured ? "Update" : "Save"}
              </button>
              {keyConfigured && (
                <button
                  type="button"
                  onClick={() => {
                    clearApiKey();
                    setApiKeyInput("");
                    setKeyConfigured(false);
                    window.dispatchEvent(new Event("chartai-apikey-changed"));
                  }}
                  className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-border-dark"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div>
            <span className="text-sm font-medium text-slate-700 dark:text-gray-300">Theme</span>
            <div className="mt-2">
              <button
                onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-100 dark:bg-border-dark text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-[#282e39] transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {resolvedTheme === "dark" ? "light_mode" : "dark_mode"}
                </span>
                {resolvedTheme === "dark" ? "Light Mode" : "Dark Mode"}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-gray-300 mb-2">
              Default Color Palette
            </label>
            <select
              value={palette}
              onChange={(e) => handlePaletteChange(e.target.value)}
              className="w-full text-sm border border-slate-200 dark:border-border-dark rounded-lg px-3 py-1.5"
            >
              {Object.keys(COLOR_PALETTES).map((k) => (
                <option key={k} value={k}>
                  {PALETTE_LABELS[k] || k}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-gray-300 mb-2">
              Default Background
            </label>
            <select
              value={background}
              onChange={(e) => handleBackgroundChange(e.target.value)}
              className="w-full text-sm border border-slate-200 dark:border-border-dark rounded-lg px-3 py-1.5"
            >
              {Object.keys(BACKGROUND_COLORS).map((k) => (
                <option key={k} value={k}>
                  {BG_LABELS[k] || k}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-gray-300 mb-2">
              Default Font Family
            </label>
            <select
              value={fontFamily}
              onChange={(e) => handleFontChange(e.target.value)}
              className="w-full text-sm border border-slate-200 dark:border-border-dark rounded-lg px-3 py-1.5"
            >
              {Object.keys(FONT_FAMILIES).map((k) => (
                <option key={k} value={k}>
                  {FONT_LABELS[k] || k}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
