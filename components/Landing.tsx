"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useTheme } from "next-themes";
import ChartLogo from "./ChartLogo";
import { parseTableFile, TABLE_FILE_ACCEPT } from "@/lib/parseTable";
import { setApiKey, hasApiKey as checkApiKey } from "@/lib/apiKeyStorage";

interface LandingProps {
  onSendMessage: (text: string, options?: { attachedData?: string }) => void;
  isLoading: boolean;
  hasApiKey: boolean;
}

const SUGGESTIONS = [
  "Sales growth Q3",
  "User retention heatmap",
  "Compare revenue vs expenses",
  "Market share by region",
];

const GEMINI_KEY_URL = "https://aistudio.google.com/apikey";

export default function Landing({ onSendMessage, isLoading, hasApiKey }: LandingProps) {
  const [input, setInput] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadDropdownRef = useRef<HTMLDivElement>(null);
  const [showUploadDropdown, setShowUploadDropdown] = useState(false);
  const [pastedData, setPastedData] = useState("");
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [keyReady, setKeyReady] = useState(hasApiKey);
  const [attachedData, setAttachedData] = useState<{ data: string; name: string } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => setMounted(true), []);
  useEffect(() => { setKeyReady(hasApiKey); }, [hasApiKey]);
  useEffect(() => {
    const handler = () => setKeyReady(checkApiKey());
    window.addEventListener("chartai-apikey-changed", handler);
    return () => window.removeEventListener("chartai-apikey-changed", handler);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (showUploadDropdown && uploadDropdownRef.current && !uploadDropdownRef.current.contains(e.target as Node)) {
        setShowUploadDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showUploadDropdown]);

  const getAttachedData = () => pastedData.trim() ? { data: pastedData.trim(), name: "Pasted data" } : attachedData;

  const handlePasteChange = (text: string) => {
    setPastedData(text);
    if (text.trim()) setAttachedData(null);
  };

  const saveApiKey = () => {
    if (!apiKeyInput.trim()) return;
    setApiKey(apiKeyInput.trim());
    setKeyReady(true);
    setApiKeyInput("");
    setShowKeyModal(false);
    window.dispatchEvent(new Event("chartai-apikey-changed"));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = getAttachedData();
    const prompt = input.trim() || (data ? "Create a chart from this data" : "");
    if ((prompt || data) && !isLoading) {
      onSendMessage(prompt, { attachedData: data?.data });
      setAttachedData(null);
      setPastedData("");
      setInput("");
    }
  };

  const processFile = useCallback(async (file: File) => {
    setUploadError(null);
    const result = await parseTableFile(file);
    if (result.success) {
      setAttachedData({ data: result.data, name: file.name });
    } else {
      setUploadError(result.error);
    }
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = "";
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  }, [processFile]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
  }, []);

  const isDark = mounted && resolvedTheme === "dark";

  return (
    <div className="bg-background-light dark:bg-background-dark font-display text-slate-900 dark:text-white antialiased min-h-screen flex flex-col overflow-x-hidden transition-colors duration-200">
      <header className="flex items-center justify-between whitespace-nowrap border-b border-slate-200 dark:border-border-dark px-6 py-4 md:px-10 sticky top-0 z-50 bg-background-light/80 dark:bg-background-dark/80 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-3">
          <ChartLogo />
          <h2 className="text-slate-900 dark:text-white text-xl font-bold leading-tight tracking-tight">ChartAI</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowKeyModal(true)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm transition-colors ${
              keyReady
                ? "text-slate-500 dark:text-gray-400 hover:bg-slate-100 dark:hover:bg-border-dark"
                : "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 hover:bg-amber-100 dark:hover:bg-amber-900/30"
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">key</span>
            <span className="hidden sm:inline">{keyReady ? "API Key" : "Enter API Key"}</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="flex items-center justify-center w-10 h-10 rounded-full hover:bg-slate-100 dark:hover:bg-border-dark transition-colors text-slate-600 dark:text-gray-300"
          >
            <span className="material-symbols-outlined text-[24px]">{isDark ? "light_mode" : "dark_mode"}</span>
          </button>
        </div>
      </header>

      <main className="flex-grow flex flex-col justify-center items-center px-4 py-12 md:px-0 relative overflow-y-auto scrollbar-hide">
        <div className={`absolute top-1/4 left-1/4 w-96 h-96 rounded-full blur-[128px] pointer-events-none ${isDark ? "bg-primary/10 mix-blend-screen" : "bg-primary/20 mix-blend-multiply"}`} />
        <div className={`absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full blur-[128px] pointer-events-none ${isDark ? "bg-purple-600/10 mix-blend-screen" : "bg-purple-600/20 mix-blend-multiply"}`} />

        <div className="max-w-[800px] w-full flex flex-col items-center relative z-10">
          <h1 className="text-slate-900 dark:text-white text-4xl md:text-5xl lg:text-6xl font-bold leading-tight text-center mb-4 tracking-tight">
            Visualize your data{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-purple-500 dark:to-purple-400">with AI.</span>
          </h1>
          <p className="text-slate-500 dark:text-gray-400 text-lg font-normal leading-relaxed text-center mb-10 max-w-xl">
            Input raw data or describe the chart you want to see. We&apos;ll handle the rest instantly.
          </p>

          <div className="w-full relative group">
            <form
              onSubmit={handleSubmit}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              className={`relative flex items-center w-full h-16 bg-white dark:bg-surface-dark rounded-2xl border shadow-xl shadow-slate-200/50 dark:shadow-black/20 transition-all focus-within:ring-2 focus-within:ring-primary/50 focus-within:border-primary ${
                dragging
                  ? "border-primary ring-2 ring-primary/50 bg-primary/5 dark:bg-primary/10"
                  : "border-slate-200 dark:border-border-dark"
              }`}
            >
              <input ref={fileInputRef} type="file" accept={TABLE_FILE_ACCEPT} onChange={handleFileUpload} className="hidden" />
              <div className="pl-2 relative" ref={uploadDropdownRef}>
                <button
                  type="button"
                  onClick={() => setShowUploadDropdown((v) => !v)}
                  className={`flex items-center justify-center w-12 h-12 rounded-xl transition-all duration-200 ${
                    getAttachedData() ? "text-primary bg-primary/10" : "text-slate-400 hover:text-primary hover:bg-slate-100 dark:hover:bg-border-dark"
                  }`}
                  title="Upload or paste data"
                >
                  <span className="material-symbols-outlined text-[24px]">upload_file</span>
                </button>
                {showUploadDropdown && (
                  <div className="absolute left-0 top-full mt-1 p-2 w-80 bg-white dark:bg-surface-dark rounded-xl border border-slate-200 dark:border-border-dark shadow-2xl z-20">
                    <button
                      type="button"
                      onClick={() => { fileInputRef.current?.click(); setShowUploadDropdown(false); }}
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
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                {dragging ? (
                  <p className="text-primary text-lg px-4 font-medium">Drop file here...</p>
                ) : (
                  <input
                    className="w-full bg-transparent border-none focus:ring-0 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 text-lg px-4 outline-none"
                    placeholder={getAttachedData() ? `Attached: ${getAttachedData()?.name}` : "Describe a chart or drag a file here..."}
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    disabled={isLoading}
                  />
                )}
                {uploadError && <p className="px-4 text-xs text-red-500 dark:text-red-400 truncate">{uploadError}</p>}
              </div>
              {getAttachedData() && (
                <button
                  type="button"
                  onClick={() => { setAttachedData(null); setPastedData(""); }}
                  className="mr-1 p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                  title="Remove attachment"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              )}
              <div className="pr-2">
                <button
                  type="submit"
                  disabled={isLoading || (!input.trim() && !getAttachedData())}
                  className="h-12 px-6 rounded-xl bg-primary hover:bg-blue-600 text-white font-semibold flex items-center gap-2 transition-all duration-200 shadow-md shadow-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="hidden sm:inline">Generate</span>
                  <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
                </button>
              </div>
            </form>
          </div>

          <div className="mt-20 w-full flex flex-wrap justify-center gap-3">
            {SUGGESTIONS.map((text) => (
              <button
                key={text}
                type="button"
                onClick={() => onSendMessage(text)}
                disabled={isLoading}
                className="px-4 py-2 rounded-full border border-slate-200 dark:border-border-dark bg-white dark:bg-surface-dark hover:border-primary dark:hover:border-primary text-slate-600 dark:text-gray-300 text-sm transition-all hover:-translate-y-0.5 shadow-sm disabled:opacity-50"
              >
                {text}
              </button>
            ))}
          </div>
        </div>
      </main>

      <footer className="py-6 text-center text-slate-400 dark:text-gray-600 text-sm shrink-0">
        <p>&copy; {new Date().getFullYear()} ChartAI. All rights reserved.</p>
      </footer>

      {/* API Key Modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setShowKeyModal(false)}>
          <div className="bg-white dark:bg-surface-dark rounded-2xl shadow-2xl w-full max-w-sm mx-4 p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Gemini API Key</h3>
            <p className="text-sm text-slate-500 dark:text-gray-400 mb-4">
              <a href={GEMINI_KEY_URL} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Get a free key</a>
              {" · "}Stored in session only
            </p>
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") saveApiKey(); }}
              placeholder={keyReady ? "Enter new key to update" : "Paste your API key"}
              className="w-full rounded-lg border border-slate-200 dark:border-border-dark bg-slate-50 dark:bg-border-dark/50 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              autoFocus
            />
            {keyReady && (
              <p className="mt-2 text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">check_circle</span>
                Key configured
              </p>
            )}
            <div className="flex gap-2 mt-4">
              <button onClick={() => setShowKeyModal(false)} className="flex-1 px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-border-dark text-slate-700 dark:text-gray-300 hover:bg-slate-50 dark:hover:bg-border-dark transition-colors">
                Cancel
              </button>
              <button onClick={saveApiKey} disabled={!apiKeyInput.trim()} className="flex-1 px-4 py-2 text-sm rounded-lg bg-primary text-white hover:bg-blue-600 disabled:opacity-50 transition-colors">
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
