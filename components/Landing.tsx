"use client";

import { useState, useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import ChartLogo from "./ChartLogo";
import { parseTableFile, TABLE_FILE_ACCEPT } from "@/lib/parseTable";
import { setApiKey } from "@/lib/apiKeyStorage";

interface LandingProps {
  onSendMessage: (text: string, options?: { useWebSearch?: boolean; attachedData?: string }) => void;
  isLoading: boolean;
  webSearchEnabled: boolean;
  onWebSearchChange: (enabled: boolean) => void;
  hasApiKey: boolean;
}

const SUGGESTIONS = [
  "Sales growth Q3",
  "User retention heatmap",
  "Compare revenue vs expenses",
  "Market share by region",
];

export default function Landing({ onSendMessage, isLoading, webSearchEnabled, onWebSearchChange, hasApiKey }: LandingProps) {
  const [input, setInput] = useState("");
  const [showDataSources, setShowDataSources] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const dataSourcesRef = useRef<HTMLDivElement>(null);
  const uploadDropdownRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showUploadDropdown, setShowUploadDropdown] = useState(false);
  const [pastedData, setPastedData] = useState("");
  const [apiKeyInput, setApiKeyInput] = useState("");

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (showDataSources && dataSourcesRef.current && !dataSourcesRef.current.contains(e.target as Node)) {
        setShowDataSources(false);
      }
      if (showUploadDropdown && uploadDropdownRef.current && !uploadDropdownRef.current.contains(e.target as Node)) {
        setShowUploadDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showDataSources, showUploadDropdown]);

  const [attachedData, setAttachedData] = useState<{ data: string; name: string } | null>(null);

  const getAttachedData = () => pastedData.trim() ? { data: pastedData.trim(), name: "Pasted data" } : attachedData;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = getAttachedData();
    const prompt = input.trim() || (data ? "Create a chart from this data" : "");
    if ((prompt || data) && !isLoading) {
      onSendMessage(prompt, {
        useWebSearch: webSearchEnabled,
        attachedData: data?.data,
      });
      setAttachedData(null);
      setPastedData("");
      setInput("");
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setPastedData("");
    const file = e.target.files?.[0];
    if (!file) return;
    const result = await parseTableFile(file);
    e.target.value = "";
    if (result.success) {
      setAttachedData({ data: result.data, name: file.name });
    } else {
      setUploadError(result.error);
    }
  };

  const handlePasteChange = (text: string) => {
    setPastedData(text);
    if (text.trim()) setAttachedData(null);
  };

  const isDark = mounted && resolvedTheme === "dark";

  return (
    <div className="bg-background-light dark:bg-background-dark font-display text-slate-900 dark:text-white antialiased min-h-screen flex flex-col overflow-x-hidden transition-colors duration-200">
      {/* Header */}
      <header className="flex items-center justify-between whitespace-nowrap border-b border-slate-200 dark:border-border-dark px-6 py-4 md:px-10 sticky top-0 z-50 bg-background-light/80 dark:bg-background-dark/80 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-3">
          <ChartLogo />
          <h2 className="text-slate-900 dark:text-white text-xl font-bold leading-tight tracking-tight">ChartAI</h2>
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            aria-label={isDark ? "切换到浅色模式" : "切换到深色模式"}
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="flex items-center justify-center w-10 h-10 rounded-full hover:bg-slate-100 dark:hover:bg-border-dark transition-colors text-slate-600 dark:text-gray-300"
          >
            <span className="material-symbols-outlined text-[24px]">
              {isDark ? "light_mode" : "dark_mode"}
            </span>
          </button>
        </div>
      </header>

      {/* Main */}
      <main className="flex-grow flex flex-col justify-center items-center px-4 py-12 md:px-0 relative overflow-y-auto scrollbar-hide">
        {/* Background blur orbs */}
        <div
          className={`absolute top-1/4 left-1/4 w-96 h-96 rounded-full blur-[128px] pointer-events-none ${
            isDark ? "bg-primary/10 mix-blend-screen" : "bg-primary/20 mix-blend-multiply"
          }`}
        />
        <div
          className={`absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full blur-[128px] pointer-events-none ${
            isDark ? "bg-purple-600/10 mix-blend-screen" : "bg-purple-600/20 mix-blend-multiply"
          }`}
        />

        <div className="max-w-[800px] w-full flex flex-col items-center relative z-10">
          <h1 className="text-slate-900 dark:text-white text-4xl md:text-5xl lg:text-6xl font-bold leading-tight text-center mb-4 tracking-tight">
            Visualize your data{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-purple-500 dark:to-purple-400">
              with AI.
            </span>
          </h1>
          <p className="text-slate-500 dark:text-gray-400 text-lg font-normal leading-relaxed text-center mb-10 max-w-xl">
            Input raw data or describe the chart you want to see. We&apos;ll handle the rest instantly.
          </p>

          {/* Search / Input */}
          <div className="w-full relative group">
            <form onSubmit={handleSubmit} className="relative flex items-center w-full h-16 bg-white dark:bg-surface-dark rounded-2xl border border-slate-200 dark:border-border-dark shadow-xl shadow-slate-200/50 dark:shadow-black/20 transition-all focus-within:ring-2 focus-within:ring-primary/50 focus-within:border-primary">
              <input
                ref={fileInputRef}
                type="file"
                accept={TABLE_FILE_ACCEPT}
                onChange={handleFileUpload}
                className="hidden"
              />
              <div className="pl-2 flex items-center gap-0.5 relative" ref={uploadDropdownRef}>
                <button
                  type="button"
                  aria-label="Upload or paste data"
                  onClick={() => setShowUploadDropdown((v) => !v)}
                  className={`flex items-center justify-center w-12 h-12 rounded-xl transition-all duration-200 ${
                    (attachedData || pastedData.trim()) ? "text-primary bg-primary/10" : "text-slate-400 hover:text-primary hover:bg-slate-100 dark:hover:bg-border-dark"
                  }`}
                  title="Upload or paste data"
                >
                  <span className="material-symbols-outlined text-[24px]">upload_file</span>
                </button>
                {showUploadDropdown && (
                  <div className="absolute left-0 top-full mt-1 p-2 w-80 bg-white dark:bg-surface-dark rounded-xl border border-slate-200 dark:border-border-dark shadow-2xl z-20">
                    <button
                      type="button"
                      onClick={() => {
                        fileInputRef.current?.click();
                        setShowUploadDropdown(false);
                      }}
                      className="w-full px-3 py-2 text-left text-sm text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-border-dark rounded-lg flex items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-[18px]">folder_open</span>
                      Upload file
                    </button>
                    <textarea
                      placeholder="Or paste data here (CSV, TSV...)"
                      value={pastedData}
                      onChange={(e) => handlePasteChange(e.target.value)}
                      className="mt-2 w-full h-24 px-3 py-2 text-sm text-slate-900 dark:text-white bg-slate-50 dark:bg-border-dark/50 border border-slate-200 dark:border-border-dark rounded-lg resize-none placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary/50"
                      onClick={(e) => e.stopPropagation()}
                    />
                  </div>
                )}
                <button
                  type="button"
                  aria-label="Settings"
                  onClick={() => setShowDataSources((v) => !v)}
                  className="flex items-center justify-center w-12 h-12 rounded-xl text-slate-400 hover:text-primary hover:bg-slate-100 dark:hover:bg-border-dark transition-all duration-200"
                >
                  <span className="material-symbols-outlined text-[24px]">tune</span>
                </button>
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <input
                  className="w-full bg-transparent border-none focus:ring-0 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 text-lg px-4 outline-none"
                  placeholder={getAttachedData() ? `Attached: ${getAttachedData()?.name}` : "Describe a chart or upload a table..."}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={isLoading}
                />
                {uploadError && (
                  <p className="px-4 text-xs text-red-500 dark:text-red-400 truncate">{uploadError}</p>
                )}
              </div>
              <div className="pr-2">
                <button
                  type="submit"
                  disabled={isLoading || !hasApiKey || (!input.trim() && !getAttachedData())}
                  className="h-12 px-6 rounded-xl bg-primary hover:bg-blue-600 text-white font-semibold flex items-center gap-2 transition-all duration-200 shadow-md shadow-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="hidden sm:inline">Generate</span>
                  <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
                </button>
              </div>
            </form>

            {/* Data Sources dropdown */}
            {showDataSources && (
              <div
                ref={dataSourcesRef}
                className="absolute top-full left-0 mt-3 w-72 rounded-xl border border-slate-200 dark:border-border-dark bg-white dark:bg-surface-dark p-3 shadow-xl z-20 animate-in fade-in zoom-in-95 duration-200"
              >
                <div className="text-xs font-medium text-slate-500 dark:text-gray-400 mb-2">API Key</div>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  onBlur={() => {
                    if (apiKeyInput.trim()) {
                      setApiKey(apiKeyInput.trim());
                      window.dispatchEvent(new Event("chartai-apikey-changed"));
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && apiKeyInput.trim()) {
                      setApiKey(apiKeyInput.trim());
                      setApiKeyInput("");
                      setShowDataSources(false);
                      window.dispatchEvent(new Event("chartai-apikey-changed"));
                    }
                  }}
                  placeholder={hasApiKey ? "API key configured" : "Gemini API key"}
                  className="w-full rounded-lg border border-slate-200 dark:border-border-dark bg-slate-50 dark:bg-border-dark/50 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary mb-3"
                  onClick={(e) => e.stopPropagation()}
                />
                <div className="border-t border-slate-200 dark:border-border-dark my-3" />
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-700 dark:text-gray-300">Web Search</span>
                  <label className="relative inline-flex cursor-pointer items-center">
                    <input
                      type="checkbox"
                      checked={webSearchEnabled}
                      onChange={(e) => onWebSearchChange(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="relative h-6 w-11 rounded-full bg-slate-200 dark:bg-slate-600 peer-checked:bg-primary transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-all after:content-[''] peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5" />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Suggestion chips */}
          <div className="mt-20 w-full flex flex-wrap justify-center gap-3">
            {SUGGESTIONS.map((text) => (
              <button
                key={text}
                type="button"
                onClick={() => onSendMessage(text, { useWebSearch: webSearchEnabled })}
                disabled={isLoading || !hasApiKey}
                className="px-4 py-2 rounded-full border border-slate-200 dark:border-border-dark bg-white dark:bg-surface-dark hover:border-primary dark:hover:border-primary text-slate-600 dark:text-gray-300 text-sm transition-all hover:-translate-y-0.5 shadow-sm disabled:opacity-50"
              >
                {text}
              </button>
            ))}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-6 text-center text-slate-400 dark:text-gray-600 text-sm shrink-0">
        <p>© {new Date().getFullYear()} ChartAI. All rights reserved.</p>
      </footer>
    </div>
  );
}
