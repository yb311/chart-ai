"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useTheme } from "next-themes";
import ChartLogo from "./ChartLogo";
import UploadIcon from "./UploadIcon";
import UploadModal from "./UploadModal";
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
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [pastedData, setPastedData] = useState("");
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [keyReady, setKeyReady] = useState(hasApiKey);
  const [attachedData, setAttachedData] = useState<{ data: string; name: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [showApiKeyPrompt, setShowApiKeyPrompt] = useState(false);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (keyReady) setShowApiKeyPrompt(false);
  }, [keyReady]);
  useEffect(() => { setKeyReady(hasApiKey); }, [hasApiKey]);
  useEffect(() => {
    const handler = () => setKeyReady(checkApiKey());
    window.addEventListener("chartai-apikey-changed", handler);
    return () => window.removeEventListener("chartai-apikey-changed", handler);
  }, []);

  useEffect(() => {
    if (!showUploadModal) return;
    const onEscape = (e: KeyboardEvent) => { if (e.key === "Escape") setShowUploadModal(false); };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [showUploadModal]);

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
    if (!keyReady) {
      setShowApiKeyPrompt(true);
      return;
    }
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
    <div className="bg-background-light dark:bg-background-dark text-stone-900 dark:text-stone-100 min-h-screen flex flex-col overflow-x-hidden transition-colors duration-300 relative">
      <div className="noise-overlay absolute inset-0 pointer-events-none z-[1]" aria-hidden />

      <header className="flex items-center justify-between whitespace-nowrap border-b border-stone-200/80 dark:border-border-dark px-6 py-4 md:px-10 sticky top-0 z-50 bg-background-light/90 dark:bg-background-dark/90 backdrop-blur-xl shrink-0 relative">
        <div className="flex items-center gap-3">
          <ChartLogo />
          <h2 className="font-display text-stone-900 dark:text-white text-xl font-bold tracking-tight">ChartAI</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowKeyModal(true)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200 ${
              keyReady
                ? "text-text-muted dark:text-text-muted-dark hover:bg-stone-100 dark:hover:bg-surface-dark"
                : "text-primary dark:text-amber-400 bg-primary-muted dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50 border border-amber-200/60 dark:border-amber-800/50"
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">key</span>
            <span className="hidden sm:inline">{keyReady ? "API Key" : "Enter API Key"}</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="flex items-center justify-center w-10 h-10 rounded-xl hover:bg-stone-100 dark:hover:bg-surface-dark transition-colors text-stone-600 dark:text-stone-400"
          >
            <span className="material-symbols-outlined text-[24px]">{isDark ? "light_mode" : "dark_mode"}</span>
          </button>
        </div>
      </header>

      <main className="flex-grow flex flex-col justify-center items-center px-4 py-12 md:py-16 relative overflow-y-auto scrollbar-hide z-0">
        <div className={`absolute top-1/5 left-1/5 w-[420px] h-[420px] rounded-full blur-[120px] pointer-events-none transition-opacity duration-500 ${isDark ? "bg-primary/15 mix-blend-screen" : "bg-primary/12"}`} />
        <div className={`absolute bottom-1/5 right-1/5 w-80 h-80 rounded-full blur-[100px] pointer-events-none transition-opacity duration-500 ${isDark ? "bg-accent/20 mix-blend-screen" : "bg-accent/8"}`} />

        <div className="max-w-[820px] w-full flex flex-col items-center relative z-10">
          <h1 className="font-display text-stone-900 dark:text-white text-4xl md:text-5xl lg:text-[3.25rem] font-bold leading-[1.12] text-center mb-5 tracking-tight animate-in-up">
            Visualize your data{" "}
            <span className="text-primary">with AI.</span>
          </h1>
          <p className="text-text-muted dark:text-text-muted-dark text-lg md:text-xl font-normal leading-relaxed text-center mb-12 max-w-xl animate-in-up-delay-1">
            Input raw data or describe the chart you want. We&apos;ll handle the rest.
          </p>

          {showApiKeyPrompt && (
            <div className="w-full mb-3 flex items-center justify-between gap-3 rounded-xl border-2 border-amber-200 dark:border-amber-800/50 bg-primary-muted/50 dark:bg-primary/10 px-4 py-2.5 animate-in-up">
              <p className="text-sm font-medium text-stone-700 dark:text-stone-200">Please enter your API key to continue.</p>
              <button
                type="button"
                onClick={() => { setShowKeyModal(true); setShowApiKeyPrompt(false); }}
                className="shrink-0 px-3 py-1.5 text-sm font-semibold rounded-lg bg-primary text-white hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-colors"
              >
                Enter API Key
              </button>
            </div>
          )}
          <div className="w-full relative group animate-in-up animate-in-up-delay-2">
            <form
              onSubmit={handleSubmit}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              className={`relative flex items-center w-full h-[4.25rem] bg-white dark:bg-surface-dark rounded-2xl border-2 transition-all duration-300 focus-within:ring-4 focus-within:ring-primary/20 focus-within:border-primary shadow-floating dark:shadow-floating-dark ${
                dragging
                  ? "border-primary ring-4 ring-primary/20 bg-primary-muted/50 dark:bg-primary/10"
                  : "border-stone-200 dark:border-border-dark"
              }`}
            >
              <input ref={fileInputRef} type="file" accept={TABLE_FILE_ACCEPT} onChange={handleFileUpload} className="hidden" />
              <div className="pl-3">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(true)}
                  className={`flex items-center justify-center w-12 h-12 rounded-xl transition-all duration-200 ${
                    getAttachedData() ? "text-primary bg-primary-muted dark:bg-primary/20" : "text-stone-400 hover:text-primary hover:bg-stone-100 dark:hover:bg-surface-dark"
                  }`}
                  title="Upload or paste data"
                  aria-label="Upload or paste data"
                >
                  <UploadIcon size={24} className="shrink-0" />
                </button>
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                {dragging ? (
                  <p className="text-primary text-lg px-4 font-semibold">Drop file here...</p>
                ) : (
                  <input
                    className="w-full bg-transparent border-none focus:ring-0 text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder-stone-500 text-lg px-4 outline-none font-body"
                    placeholder={getAttachedData() ? `Attached: ${getAttachedData()?.name}` : "Describe a chart or drag a file here..."}
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    disabled={isLoading}
                  />
                )}
                {uploadError && <p className="px-4 text-xs text-red-600 dark:text-red-400 truncate">{uploadError}</p>}
              </div>
              {getAttachedData() && (
                <button
                  type="button"
                  onClick={() => { setAttachedData(null); setPastedData(""); }}
                  className="mr-1 p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                  title="Remove attachment"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              )}
              <div className="pr-3">
                <button
                  type="submit"
                  disabled={isLoading || (!input.trim() && !getAttachedData())}
                  className="h-12 px-6 rounded-xl bg-primary hover:bg-primary-hover text-white font-semibold flex items-center gap-2 transition-all duration-200 shadow-lg shadow-primary/25 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
                >
                  <span className="hidden sm:inline">Generate</span>
                  <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
                </button>
              </div>
            </form>
          </div>

          <div className="mt-16 w-full flex flex-wrap justify-center gap-3">
            {SUGGESTIONS.map((text, i) => (
              <button
                key={text}
                type="button"
                onClick={() => {
                  if (!keyReady) { setShowApiKeyPrompt(true); return; }
                  onSendMessage(text);
                }}
                disabled={isLoading}
                className={`px-5 py-2.5 rounded-xl border-2 border-stone-200 dark:border-border-dark bg-white dark:bg-surface-dark hover:border-primary dark:hover:border-primary text-stone-600 dark:text-stone-300 text-sm font-medium transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md disabled:opacity-50 ${
                  ["animate-in-up-delay-3", "animate-in-up-delay-4", "animate-in-up-delay-5", "animate-in-up-delay-6"][i]
                }`}
              >
                {text}
              </button>
            ))}
          </div>
        </div>
      </main>

      <footer className="py-6 text-center text-text-muted dark:text-text-muted-dark text-sm shrink-0 relative z-0">
        <p>&copy; {new Date().getFullYear()} ChartAI</p>
      </footer>

      <UploadModal
        open={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        pastedData={pastedData}
        onPasteChange={handlePasteChange}
        onChooseFile={() => fileInputRef.current?.click()}
      />

      {/* API Key Modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-stone-900/50 dark:bg-black/60 backdrop-blur-sm" onClick={() => setShowKeyModal(false)}>
          <div className="bg-white dark:bg-surface-dark rounded-2xl shadow-floating-dark w-full max-w-sm mx-4 p-6 border border-stone-200 dark:border-border-dark" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-white mb-1">Gemini API Key</h3>
            <p className="text-sm text-text-muted dark:text-text-muted-dark mb-4">
              <a href={GEMINI_KEY_URL} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">Get a free key</a>
              {" · "}Stored in session only
            </p>
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") saveApiKey(); }}
              placeholder={keyReady ? "Enter new key to update" : "Paste your API key"}
              className="w-full rounded-xl border-2 border-stone-200 dark:border-border-dark bg-stone-50 dark:bg-border-dark/50 px-3 py-2.5 text-sm text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              autoFocus
            />
            {keyReady && (
              <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
                <span className="material-symbols-outlined text-[14px]">check_circle</span>
                Key configured
              </p>
            )}
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowKeyModal(false)} className="flex-1 px-4 py-2.5 text-sm font-medium rounded-xl border-2 border-stone-200 dark:border-border-dark text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-border-dark transition-colors">
                Cancel
              </button>
              <button onClick={saveApiKey} disabled={!apiKeyInput.trim()} className="flex-1 px-4 py-2.5 text-sm font-semibold rounded-xl bg-primary text-white hover:bg-primary-hover disabled:opacity-50 transition-colors">
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
