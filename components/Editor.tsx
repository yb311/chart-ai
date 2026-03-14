"use client";

import { useState, useEffect } from "react";
import { Message } from "@/app/page";
import ChatPanel from "./ChatPanel";
import ChartPanel from "./ChartPanel";
import { useTheme } from "next-themes";
import { BarChart3, Trash2, Moon, Sun } from "lucide-react";

interface EditorProps {
  messages: Message[];
  currentOption: any;
  isLoading: boolean;
  onSendMessage: (text: string) => void;
  onRollback: (messageId: string) => void;
  onClear: () => void;
}

export default function Editor({
  messages,
  currentOption,
  isLoading,
  onSendMessage,
  onRollback,
  onClear,
}: EditorProps) {
  const { theme, setTheme } = useTheme();
  const [isMobile, setIsMobile] = useState<boolean | null>(null);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  return (
    <div className="flex flex-col h-[100dvh] w-full overflow-hidden bg-[#f8f9fa] dark:bg-[#0a0d14] text-[#111318] dark:text-gray-100 font-sans">
      
      {/* Top Navigation Bar */}
      <header className="h-14 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-[#111318] flex items-center justify-between px-4 sm:px-6 shrink-0 z-20">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-[#1d4ed8] rounded-lg flex items-center justify-center shadow-sm">
            <BarChart3 size={18} className="text-white" />
          </div>
          <span className="font-bold text-lg tracking-tight text-[#111318] dark:text-white">ChartAI</span>
        </div>
        
        <div className="flex items-center gap-3">
          <button 
            onClick={onClear}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-600 dark:text-gray-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
          >
            <Trash2 size={16} />
            <span className="hidden sm:inline">Clear Chat</span>
          </button>
          
          <div className="w-px h-5 bg-gray-200 dark:bg-gray-700"></div>
          
          <button 
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            title="Toggle Theme"
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex flex-col md:flex-row flex-1 overflow-hidden relative">
        
        {/* Desktop Chart Panel (Hidden on mobile) */}
        <div className="hidden md:flex md:flex-1 order-2 flex-col relative z-0">
          {isMobile === false && <ChartPanel currentOption={currentOption} />}
        </div>

        {/* Chat Panel (Left on desktop, Full width on mobile) */}
        <div className="w-full md:w-[400px] h-full shrink-0 order-1 flex flex-col bg-white dark:bg-[#111318] z-10 border-r border-gray-200 dark:border-gray-800 shadow-xl md:shadow-none">
          <ChatPanel
            messages={messages}
            isLoading={isLoading}
            onSendMessage={onSendMessage}
            onRollback={onRollback}
            onClear={onClear}
            mobileHeader={
              isMobile === true ? (
                <div className="md:hidden p-4 pb-0 bg-[#f8f9fa] dark:bg-[#0a0d14]">
                  <div className="bg-white dark:bg-[#111318] rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 h-[45vh] min-h-[350px] flex flex-col">
                    <ChartPanel currentOption={currentOption} />
                  </div>
                </div>
              ) : null
            }
          />
        </div>

      </div>
    </div>
  );
}
