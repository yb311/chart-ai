"use client";

import { useState, useRef, useEffect } from "react";
import { Message } from "@/app/page";
import { useTheme } from "next-themes";
import { Trash2, Moon, Sun, Paperclip, Send, User, Bot, RotateCcw } from "lucide-react";

interface ChatPanelProps {
  messages: Message[];
  isLoading: boolean;
  onSendMessage: (text: string) => void;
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
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { theme, setTheme } = useTheme();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (input.trim() && !isLoading) {
      onSendMessage(input);
      setInput("");
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Mock file upload functionality
      setInput((prev) => prev + ` [Attached: ${file.name}] `);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
  };

  return (
    <div className="bg-white dark:bg-[#111318] flex flex-col h-full overflow-hidden">
      {/* Chat Messages Area */}
      <div className="flex-1 overflow-y-auto scrollbar-hide bg-[#f8f9fa] dark:bg-[#0a0d14] flex flex-col">
        {mobileHeader}
        
        <div className="px-4 py-6 space-y-6 flex-1">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 min-h-[200px]">
              <div className="w-16 h-16 bg-blue-50 dark:bg-blue-900/20 rounded-full flex items-center justify-center mb-4">
                <Bot className="text-blue-600 dark:text-blue-400" size={32} />
              </div>
              <h3 className="text-gray-900 dark:text-white font-semibold mb-2">Welcome to ChartAI</h3>
              <p className="text-gray-500 text-sm max-w-xs">
                Describe the chart you want to create, or upload data to get started.
              </p>
            </div>
          ) : (
            <div className="flex justify-center mb-6">
              <span className="text-[10px] font-bold text-gray-400 tracking-widest uppercase bg-[#f8f9fa] dark:bg-[#0a0d14] px-2">Today</span>
            </div>
          )}

          {messages.map((msg, idx) => {
            const isUser = msg.role === "user";
            return (
              <div key={msg.id} className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
                {/* Avatar */}
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-1 ${
                  isUser ? "bg-gray-200 dark:bg-gray-700" : "bg-[#1d4ed8]"
                }`}>
                  {isUser ? (
                    <User size={16} className="text-gray-600 dark:text-gray-300" />
                  ) : (
                    <Bot size={18} className="text-white" />
                  )}
                </div>

                {/* Message Content */}
                <div className={`flex flex-col gap-1 max-w-[85%] ${isUser ? "items-end" : "items-start"}`}>
                  {!isUser && (
                    <span className="text-xs font-semibold text-gray-800 dark:text-gray-200 ml-1 mb-0.5">ChartAI</span>
                  )}
                  <div className={`px-4 py-2.5 text-[15px] leading-relaxed ${
                    isUser 
                      ? "bg-[#1d4ed8] text-white rounded-2xl rounded-tr-sm shadow-sm" 
                      : "bg-white dark:bg-[#1a1d24] border border-gray-100 dark:border-gray-800 text-gray-800 dark:text-gray-200 rounded-2xl rounded-tl-sm shadow-sm"
                  }`}>
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  </div>

                  {/* Rollback Button */}
                  {!isUser && idx !== messages.length - 1 && (
                    <button
                      onClick={() => onRollback(msg.id)}
                      className="mt-1.5 flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[#1a1d24] border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-medium text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-600/30 transition-all shadow-sm group"
                    >
                      <RotateCcw size={14} className="group-hover:-rotate-180 transition-transform duration-500" />
                      Rollback to here
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Loading Indicator */}
          {isLoading && (
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-full bg-[#1d4ed8] flex items-center justify-center shrink-0 mt-1 shadow-sm">
                <Bot size={18} className="text-white" />
              </div>
              <div className="flex flex-col gap-1 items-start">
                <span className="text-xs font-semibold text-gray-800 dark:text-gray-200 ml-1 mb-0.5">ChartAI</span>
                <div className="px-4 py-3 bg-white dark:bg-[#1a1d24] border border-gray-100 dark:border-gray-800 rounded-2xl rounded-tl-sm shadow-sm flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></div>
                  <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></div>
                  <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></div>
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} className="h-1" />
        </div>
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white dark:bg-[#111318] z-10 border-t border-gray-100 dark:border-gray-800">
        <div className="relative flex items-end gap-2 bg-white dark:bg-[#1a1d24] border border-gray-200 dark:border-gray-700 rounded-2xl p-1.5 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition-all shadow-sm">
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileUpload} 
            className="hidden" 
            accept=".csv,.json,.xlsx"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 shrink-0 transition-colors rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800"
            title="Attach Data"
          >
            <Paperclip size={20} />
          </button>
          
          <textarea
            ref={textareaRef}
            className="flex-1 bg-transparent text-[#111318] dark:text-white text-[15px] placeholder:text-gray-400 outline-none resize-none py-2.5 min-h-[44px] max-h-[120px] scrollbar-hide"
            placeholder="Modify chart or ask a question..."
            value={input}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            disabled={isLoading}
            rows={1}
          />
          
          <button
            onClick={handleSubmit}
            disabled={isLoading || !input.trim()}
            className={`w-10 h-10 rounded-xl shrink-0 transition-all flex items-center justify-center ${
              input.trim() && !isLoading
                ? "bg-[#1d4ed8] text-white hover:bg-blue-700 shadow-md shadow-blue-600/20"
                : "bg-gray-100 dark:bg-gray-800 text-gray-400 cursor-not-allowed"
            }`}
          >
            <Send size={18} className={input.trim() && !isLoading ? "ml-0.5" : ""} />
          </button>
        </div>
        <div className="text-center mt-3">
          <p className="text-xs text-gray-500 font-medium">AI can make mistakes. Verify important data.</p>
        </div>
      </div>
    </div>
  );
}
