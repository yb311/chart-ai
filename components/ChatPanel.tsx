"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Message } from "@/app/page";
import { useTheme } from "next-themes";
import { Paperclip, Send, User, Bot, RotateCcw } from "lucide-react";
import { parseTableFile, TABLE_FILE_ACCEPT } from "@/lib/parseTable";

interface ChatPanelProps {
  messages: Message[];
  isLoading: boolean;
  onSendMessage: (text: string, options?: { useWebSearch?: boolean; attachedData?: string }) => void;
  onRollback: (messageId: string) => void;
  onClear: () => void;
  mobileHeader?: React.ReactNode;
}

export default function ChatPanel({
  messages,
  isLoading,
  onSendMessage,
  onRollback,
  onClear,
  mobileHeader,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [attachedData, setAttachedData] = useState<{ data: string; name: string } | null>(null);
  const [pastedData, setPastedData] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showUploadDropdown, setShowUploadDropdown] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadDropdownRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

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

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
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
      {/* Header - stitch design */}
      <div className="h-16 flex items-center justify-between px-5 border-b border-slate-200 dark:border-border-dark bg-white dark:bg-surface-dark shrink-0">
        <h2 className="text-slate-900 dark:text-white font-bold text-lg tracking-tight">AI Assistant</h2>
        <button
          onClick={onClear}
          className="text-slate-400 dark:text-gray-400 hover:text-slate-800 dark:hover:text-white transition-colors p-1"
          title="New chat"
        >
          <span className="material-symbols-outlined">add</span>
        </button>
      </div>

      {/* Chat Messages Area */}
      <div className="flex-1 overflow-y-auto scrollbar-hide bg-background-light dark:bg-background-dark flex flex-col">
        {mobileHeader}
        <div className="px-4 py-6 space-y-6 flex-1">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 min-h-[200px]">
              <div className="w-16 h-16 bg-blue-50 dark:bg-blue-900/20 rounded-full flex items-center justify-center mb-4 text-primary">
                <Bot size={32} />
              </div>
              <h3 className="text-gray-900 dark:text-white font-semibold mb-2">Welcome to ChartAI</h3>
              <p className="text-gray-500 dark:text-gray-400 text-sm max-w-xs">
                Describe the chart you want to create, or upload data to get started.
              </p>
            </div>
          ) : (
            <div className="flex justify-center mb-6">
              <span className="text-[10px] font-bold text-gray-400 tracking-widest uppercase bg-background-light dark:bg-background-dark px-2">Today</span>
            </div>
          )}

          {messages.map((msg, idx) => {
            const isUser = msg.role === "user";
            return (
              <div key={msg.id} className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-1 ${
                    isUser ? "bg-slate-200 dark:bg-border-dark" : "bg-primary"
                  }`}
                >
                  {isUser ? (
                    <User size={16} className="text-gray-600 dark:text-gray-300" />
                  ) : (
                    <Bot size={18} className="text-white" />
                  )}
                </div>
                <div className={`flex flex-col gap-1 max-w-[85%] ${isUser ? "items-end" : "items-start"}`}>
                  {!isUser && (
                    <span className="text-xs font-semibold text-gray-800 dark:text-gray-200 ml-1 mb-0.5">ChartAI</span>
                  )}
                  <div
                    className={`px-4 py-2.5 text-[15px] leading-relaxed prose prose-sm max-w-none ${
                      isUser
                        ? "bg-primary text-white rounded-2xl rounded-tr-sm shadow-sm shadow-primary/20 prose-invert prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0 prose-headings:my-1 prose-pre:my-1 prose-pre:overflow-x-auto prose-code:bg-white/20 prose-code:px-1 prose-code:rounded prose-a:text-white prose-a:underline prose-a:underline-offset-2"
                        : `bg-white dark:bg-surface-dark border border-slate-200 dark:border-border-dark text-gray-800 dark:text-gray-200 rounded-2xl rounded-tl-sm shadow-sm prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0 prose-headings:my-1 prose-pre:my-1 prose-pre:overflow-x-auto prose-pre:bg-slate-100 dark:prose-pre:bg-slate-800 prose-code:bg-slate-100 dark:prose-code:bg-slate-800 prose-code:px-1 prose-code:rounded prose-code:text-sm ${isDark ? "prose-invert" : ""}`
                    }`}
                  >
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                  </div>
                  {!isUser && idx !== messages.length - 1 && (
                    <button
                      onClick={() => onRollback(msg.id)}
                      className="mt-1.5 flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-surface-dark border border-slate-200 dark:border-border-dark rounded-lg text-xs font-medium text-gray-600 dark:text-gray-400 hover:text-primary dark:hover:text-primary hover:border-primary/30 transition-all shadow-sm group"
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
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shrink-0 mt-1 shadow-sm">
                <Bot size={18} className="text-white" />
              </div>
              <div className="flex flex-col gap-1 items-start">
                <span className="text-xs font-semibold text-gray-800 dark:text-gray-200 ml-1 mb-0.5">ChartAI</span>
                <div className="px-4 py-3 bg-white dark:bg-surface-dark border border-slate-200 dark:border-border-dark rounded-2xl rounded-tl-sm shadow-sm flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                  <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                  <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} className="h-1" />
        </div>
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white dark:bg-surface-dark z-10 border-t border-slate-200 dark:border-border-dark">
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={`relative flex items-end gap-2 bg-white dark:bg-surface-dark border rounded-2xl p-1.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-all shadow-sm ${
            dragging ? "border-primary ring-2 ring-primary/20 bg-primary/5 dark:bg-primary/10" : "border-slate-200 dark:border-border-dark"
          }`}
        >
          <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept={TABLE_FILE_ACCEPT} />
          <div className="relative shrink-0" ref={uploadDropdownRef}>
            <button
              type="button"
              onClick={() => setShowUploadDropdown((v) => !v)}
              className={`p-2.5 rounded-xl transition-colors ${
                (attachedData || pastedData.trim()) ? "text-primary bg-primary/10" : "text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-slate-100 dark:hover:bg-border-dark"
              }`}
              title="Upload or paste data"
            >
              <Paperclip size={20} />
            </button>
            {showUploadDropdown && (
              <div className="absolute left-0 bottom-full mb-1 p-2 w-72 bg-white dark:bg-surface-dark rounded-xl border border-slate-200 dark:border-border-dark shadow-2xl z-20">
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
                  placeholder="Or paste data here..."
                  value={pastedData}
                  onChange={(e) => handlePasteChange(e.target.value)}
                  className="mt-2 w-full h-20 px-3 py-2 text-sm text-slate-900 dark:text-white bg-slate-50 dark:bg-border-dark/50 border border-slate-200 dark:border-border-dark rounded-lg resize-none placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary/50"
                  onClick={(e) => e.stopPropagation()}
                />
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0 flex flex-col">
            <textarea
              ref={textareaRef}
              className="flex-1 bg-transparent text-slate-900 dark:text-white text-[15px] placeholder:text-gray-400 outline-none resize-none py-2.5 min-h-[44px] max-h-[120px] scrollbar-hide"
              placeholder={getAttachedData() ? `Attached: ${getAttachedData()?.name}` : "Modify chart or ask a question..."}
              value={input}
              onChange={handleInput}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              rows={1}
            />
            {uploadError && <p className="text-xs text-red-500 dark:text-red-400 truncate px-1">{uploadError}</p>}
          </div>
          <button
            onClick={handleSubmit}
            disabled={isLoading || (!input.trim() && !getAttachedData())}
            className={`w-10 h-10 rounded-xl shrink-0 transition-all flex items-center justify-center ${
              (input.trim() || getAttachedData()) && !isLoading
                ? "bg-primary text-white hover:bg-primary-hover shadow-md shadow-primary/20"
                : "bg-slate-100 dark:bg-border-dark text-gray-400 cursor-not-allowed"
            }`}
          >
            <Send size={18} className={(input.trim() || getAttachedData()) && !isLoading ? "ml-0.5" : ""} />
          </button>
        </div>
        <div className="text-center mt-3">
          <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">AI can make mistakes. Verify important data.</p>
        </div>
      </div>
    </div>
  );
}
