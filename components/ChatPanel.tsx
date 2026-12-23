"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Message } from "@/lib/types";
import type { SendMessageOptions } from "./ChartApp";
import type { GenerationStage } from "@/lib/gemini";

const STAGE_LABELS: Record<GenerationStage, string> = {
  research: "Looking up data…",
  design: "Designing the chart…",
  check: "Checking the result…",
  repair: "Fixing a rendering issue…",
};
import { useTheme } from "next-themes";
import { Send, User, Bot, RotateCcw, X, Plus } from "lucide-react";
import UploadIcon from "./UploadIcon";
import UploadModal from "./UploadModal";
import { parseTableFile, TABLE_FILE_ACCEPT } from "@/lib/parseTable";

interface ChatPanelProps {
  messages: Message[];
  isLoading: boolean;
  loadingStage?: GenerationStage | null;
  /** The AI's reply as it streams in, shown before the chart is ready. */
  streamingText?: string | null;
  onSendMessage: (text: string, options?: SendMessageOptions) => void;
  onRollback: (messageId: string) => void;
  onClear: () => void;
  hasApiKey: boolean;
  onOpenSettings: () => void;
  mobileHeader?: React.ReactNode;
}

export default function ChatPanel({
  messages,
  isLoading,
  loadingStage,
  streamingText,
  onSendMessage,
  onRollback,
  onClear,
  hasApiKey,
  onOpenSettings,
  mobileHeader,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [attachedData, setAttachedData] = useState<{ data: string; name: string } | null>(null);
  const [pastedData, setPastedData] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showApiKeyBanner, setShowApiKeyBanner] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, streamingText]);

  useEffect(() => {
    if (!showUploadModal) return;
    const onEscape = (e: KeyboardEvent) => { if (e.key === "Escape") setShowUploadModal(false); };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [showUploadModal]);

  const getAttachedData = () => pastedData.trim() ? { data: pastedData.trim(), name: "Pasted data" } : attachedData;

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!hasApiKey) {
      setShowApiKeyBanner(true);
      return;
    }
    const data = getAttachedData();
    const prompt = input.trim() || (data ? "Create a chart from this data" : "");
    if ((prompt || data) && !isLoading) {
      onSendMessage(prompt, { attachedData: data?.data });
      setInput("");
      setAttachedData(null);
      setPastedData("");
      setUploadError(null);
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    }
  };

  const [dragging, setDragging] = useState(false);

  const processFile = useCallback(async (file: File) => {
    setUploadError(null);
    setPastedData("");
    const result = await parseTableFile(file);
    if (result.success) {
      setAttachedData({ data: result.data, name: file.name });
    } else {
      setUploadError(result.error);
    }
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

  const handleDragOver = useCallback((e: React.DragEvent) => { e.preventDefault(); setDragging(true); }, []);
  const handleDragLeave = useCallback((e: React.DragEvent) => { e.preventDefault(); setDragging(false); }, []);

  const handlePasteChange = (text: string) => {
    setPastedData(text);
    if (text.trim()) setAttachedData(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white dark:bg-surface-dark">
      {/* Header */}
      <div className="h-12 md:h-16 flex items-center justify-between px-4 md:px-5 border-b border-stone-200 dark:border-border-dark bg-white dark:bg-surface-dark shrink-0">
        <h2 className="font-display text-stone-900 dark:text-white font-bold text-lg tracking-tight">AI Assistant</h2>
        <button
          onClick={onClear}
          className="text-stone-400 dark:text-stone-500 hover:text-stone-800 dark:hover:text-white transition-colors p-2 rounded-xl hover:bg-stone-100 dark:hover:bg-border-dark"
          title="New chat"
        >
          <Plus className="size-[22px]" aria-hidden />
        </button>
      </div>

      {/* Chat Messages Area */}
      {mobileHeader}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-hide bg-background-light dark:bg-background-dark flex flex-col">
        <div className="px-3 md:px-4 py-4 md:py-6 space-y-5 md:space-y-6 flex-1">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 min-h-[140px] md:min-h-[200px]">
              <div className="w-16 h-16 bg-primary/10 dark:bg-primary/20 rounded-2xl flex items-center justify-center mb-4 text-primary">
                <Bot size={32} />
              </div>
              <h3 className="font-display text-stone-900 dark:text-white font-semibold mb-2">Welcome to ChartAI</h3>
              <p className="text-stone-500 dark:text-stone-400 text-sm max-w-xs">
                Describe the chart you want to create, or upload data to get started.
              </p>
            </div>
          ) : (
            <div className="flex justify-center mb-6">
              <span className="text-[10px] font-bold text-stone-400 dark:text-stone-500 tracking-widest uppercase bg-background-light dark:bg-background-dark px-2">Today</span>
            </div>
          )}

          {messages.map((msg, idx) => {
            const isUser = msg.role === "user";
            return (
              <div key={msg.id} className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-1 ${
                    isUser ? "bg-stone-200 dark:bg-border-dark" : "bg-primary"
                  }`}
                >
                  {isUser ? (
                    <User size={16} className="text-stone-600 dark:text-stone-300" />
                  ) : (
                    <Bot size={18} className="text-white" />
                  )}
                </div>
                <div className={`flex flex-col gap-1 max-w-[85%] ${isUser ? "items-end" : "items-start"}`}>
                  {!isUser && (
                    <span className="text-xs font-semibold text-stone-800 dark:text-stone-200 ml-1 mb-0.5">ChartAI</span>
                  )}
                  <div
                    className={`px-4 py-2.5 text-[15px] leading-relaxed prose prose-sm max-w-none ${
                      isUser
                        ? "bg-primary text-white rounded-2xl rounded-tr-sm shadow-md shadow-primary/25 prose-invert prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0 prose-headings:my-1 prose-pre:my-1 prose-pre:overflow-x-auto prose-code:bg-white/20 prose-code:px-1 prose-code:rounded prose-a:text-white prose-a:underline prose-a:underline-offset-2"
                        : `bg-white dark:bg-surface-dark border border-stone-200 dark:border-border-dark text-stone-800 dark:text-stone-200 rounded-2xl rounded-tl-sm shadow-sm prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0 prose-headings:my-1 prose-pre:my-1 prose-pre:overflow-x-auto prose-pre:bg-stone-100 dark:prose-pre:bg-stone-800 prose-code:bg-stone-100 dark:prose-code:bg-stone-800 prose-code:px-1 prose-code:rounded prose-code:text-sm ${isDark ? "prose-invert" : ""}`
                    }`}
                  >
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                  </div>
                  {!isUser && !isLoading && idx !== messages.length - 1 && (
                    <button
                      onClick={() => onRollback(msg.id)}
                      className="mt-1.5 flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-surface-dark border border-stone-200 dark:border-border-dark rounded-xl text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-primary dark:hover:text-primary hover:border-primary/30 transition-all shadow-sm group"
                    >
                      <RotateCcw size={14} className="group-hover:-rotate-180 transition-transform duration-500" />
                      Rollback to here
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center shrink-0 mt-1 shadow-md shadow-primary/20">
                <Bot size={18} className="text-white" />
              </div>
              <div className="flex flex-col gap-1 items-start max-w-[85%]">
                <span className="text-xs font-semibold text-stone-800 dark:text-stone-200 ml-1 mb-0.5">ChartAI</span>
                {streamingText && (
                  <div
                    data-testid="streaming-reply"
                    className={`px-4 py-2.5 text-[15px] leading-relaxed prose prose-sm max-w-none bg-white dark:bg-surface-dark border border-stone-200 dark:border-border-dark text-stone-800 dark:text-stone-200 rounded-2xl rounded-tl-sm shadow-sm prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0 ${isDark ? "prose-invert" : ""}`}
                  >
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{streamingText}</ReactMarkdown>
                  </div>
                )}
                <div
                  className={
                    streamingText
                      ? "px-1 py-1 flex items-center gap-1.5"
                      : "px-4 py-3 bg-white dark:bg-surface-dark border border-stone-200 dark:border-border-dark rounded-2xl rounded-tl-sm shadow-sm flex items-center gap-1.5"
                  }
                >
                  <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                  <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                  <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                  {loadingStage && (
                    <span className="ml-1.5 text-xs font-medium text-stone-500 dark:text-stone-400">{STAGE_LABELS[loadingStage]}</span>
                  )}
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} className="h-1" />
        </div>
      </div>

      {/* Input Area */}
      <div className="p-3 md:p-4 bg-white dark:bg-surface-dark z-10 border-t border-stone-200 dark:border-border-dark">
        {showApiKeyBanner && !hasApiKey && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-amber-200 dark:border-amber-800/50 bg-primary-muted/50 dark:bg-primary/10 px-3 py-2">
            <p className="text-xs font-medium text-stone-700 dark:text-stone-200">Please enter your API key to continue.</p>
            <button
              type="button"
              onClick={() => { onOpenSettings(); setShowApiKeyBanner(false); }}
              className="shrink-0 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-primary text-white hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-colors"
            >
              Open Settings
            </button>
          </div>
        )}
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={`relative flex items-end gap-2 bg-white dark:bg-surface-dark border-2 rounded-2xl p-1.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-all shadow-sm ${
            dragging ? "border-primary ring-2 ring-primary/20 bg-primary/5 dark:bg-primary/10" : "border-stone-200 dark:border-border-dark"
          }`}
        >
          <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept={TABLE_FILE_ACCEPT} />
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className={`flex items-center justify-center w-12 h-12 rounded-xl transition-all duration-200 ${
                getAttachedData() ? "text-primary bg-primary-muted dark:bg-primary/20" : "text-stone-400 hover:text-primary hover:bg-stone-100 dark:hover:bg-border-dark"
              }`}
              title="Upload or paste data"
              aria-label="Upload or paste data"
            >
              <UploadIcon size={24} className="shrink-0" />
            </button>
          </div>
          <UploadModal
            open={showUploadModal}
            onClose={() => setShowUploadModal(false)}
            pastedData={pastedData}
            onPasteChange={handlePasteChange}
            onChooseFile={() => fileInputRef.current?.click()}
            pasteInputId="chat-upload-modal-paste"
          />
          <div className="flex-1 min-w-0 flex flex-col">
            <textarea
              ref={textareaRef}
              className="flex-1 bg-transparent text-stone-900 dark:text-white text-base md:text-[15px] placeholder:text-stone-400 outline-none resize-none py-2.5 min-h-[44px] max-h-[120px] scrollbar-hide"
              placeholder={getAttachedData() ? `Attached: ${getAttachedData()?.name}` : "Modify chart or ask…"}
              value={input}
              onChange={handleInput}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              rows={1}
            />
            {uploadError && <p className="text-xs text-red-600 dark:text-red-400 truncate px-1">{uploadError}</p>}
          </div>
          {getAttachedData() && (
            <button
              type="button"
              onClick={() => { setAttachedData(null); setPastedData(""); }}
              className="self-center p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
              title="Remove attachment"
              aria-label="Remove attachment"
            >
              <X size={16} />
            </button>
          )}
          <button
            type="submit"
            onClick={() => handleSubmit()}
            disabled={isLoading || (!input.trim() && !getAttachedData())}
            className={`flex items-center justify-center w-12 h-12 rounded-xl shrink-0 transition-all duration-200 focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none ${
              (input.trim() || getAttachedData()) && !isLoading
                ? "bg-primary text-white hover:bg-primary-hover shadow-md shadow-primary/25"
                : "bg-stone-100 dark:bg-border-dark text-stone-400 cursor-not-allowed"
            }`}
            aria-label="Send message"
          >
            <Send size={20} className={(input.trim() || getAttachedData()) && !isLoading ? "ml-0.5" : ""} />
          </button>
        </div>
        <div className="text-center mt-2 md:mt-3">
          <p className="text-[11px] md:text-xs text-stone-500 dark:text-stone-400 font-medium">AI can make mistakes. Verify important data.</p>
        </div>
      </div>
    </div>
  );
}
