"use client";

import { useState } from "react";
import { useTheme } from "next-themes";

interface LandingProps {
  onSendMessage: (text: string) => void;
  isLoading: boolean;
}

export default function Landing({ onSendMessage, isLoading }: LandingProps) {
  const [input, setInput] = useState("");
  const { theme, setTheme } = useTheme();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !isLoading) {
      onSendMessage(input);
    }
  };

  return (
    <div className="bg-[#eef0f5] dark:bg-background-dark flex items-center justify-center min-h-screen font-display text-[#111318] dark:text-white w-full">
      <div className="relative w-full h-[100dvh] bg-white dark:bg-[#111318] flex flex-col overflow-hidden">
        {/* Top Navigation */}
        <header className="flex items-center justify-between px-6 py-4 bg-white dark:bg-[#111318] shrink-0">
          <div className="flex items-center gap-2 text-[#111318] dark:text-white">
            <div className="flex items-center justify-center text-primary">
              <span className="material-symbols-outlined text-[28px]">insights</span>
            </div>
            <h2 className="text-xl font-bold tracking-tight">ChartAI</h2>
          </div>
          <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="flex items-center justify-center w-10 h-10 rounded-full hover:bg-background-light dark:hover:bg-gray-800 transition-colors text-[#111318] dark:text-white">
            <span className="material-symbols-outlined text-[28px]">{theme === 'dark' ? 'light_mode' : 'dark_mode'}</span>
          </button>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col items-center justify-center px-6 relative overflow-y-auto scrollbar-hide pb-20">
          {/* Hero Text */}
          <div className="w-full flex flex-col items-center text-center mb-10">
            <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mb-6 text-primary">
              <span className="material-symbols-outlined text-[32px]">auto_awesome</span>
            </div>
            <h1 className="tracking-tight text-[36px] font-extrabold leading-[1.15] mb-4">
              Visualize your <br/><span className="text-primary">data instantly</span>
            </h1>
            <p className="text-[#64748B] dark:text-gray-400 text-lg font-medium leading-relaxed max-w-[300px]">
              Turn raw ideas into professional charts with a simple prompt.
            </p>
          </div>

          {/* Composer / Input Section */}
          <div className="w-full relative z-10 group max-w-2xl">
            <form onSubmit={handleSubmit} className="relative flex items-center w-full p-2 bg-white dark:bg-[#1a1d24] rounded-2xl border border-slate-200 dark:border-gray-800 shadow-floating focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary transition-all duration-300">
              <button type="button" className="flex items-center justify-center w-10 h-10 rounded-xl text-slate-400 hover:text-primary hover:bg-primary/5 transition-colors shrink-0">
                <span className="material-symbols-outlined text-[24px]">tune</span>
              </button>
              <input 
                className="flex-1 min-w-0 bg-transparent border-none p-2 text-base font-medium placeholder:text-slate-400 text-[#111318] dark:text-white focus:ring-0 leading-normal h-12 outline-none" 
                placeholder="Ask anything..." 
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={isLoading}
              />
              <button type="submit" disabled={isLoading || !input.trim()} className="flex items-center justify-center w-12 h-12 rounded-xl bg-primary text-white hover:bg-primary-hover shadow-lg shadow-primary/30 transition-all shrink-0 disabled:opacity-50">
                <span className="material-symbols-outlined text-[24px]">arrow_upward</span>
              </button>
            </form>
          </div>

          {/* Chips / Suggestions */}
          <div className="w-full mt-8 overflow-hidden max-w-2xl">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 text-center">Try asking about</p>
            <div className="flex flex-wrap justify-center gap-2.5">
              <button onClick={() => onSendMessage("Sales Q3")} className="flex items-center gap-2 px-4 py-2 bg-slate-50 dark:bg-gray-800 hover:bg-slate-100 dark:hover:bg-gray-700 border border-slate-100 dark:border-gray-700 rounded-full transition-colors cursor-pointer group">
                <span className="material-symbols-outlined text-[18px] text-primary group-hover:scale-110 transition-transform">show_chart</span>
                <span className="text-slate-700 dark:text-gray-300 text-sm font-semibold">Sales Q3</span>
              </button>
              <button onClick={() => onSendMessage("Demographics")} className="flex items-center gap-2 px-4 py-2 bg-slate-50 dark:bg-gray-800 hover:bg-slate-100 dark:hover:bg-gray-700 border border-slate-100 dark:border-gray-700 rounded-full transition-colors cursor-pointer group">
                <span className="material-symbols-outlined text-[18px] text-orange-500 group-hover:scale-110 transition-transform">pie_chart</span>
                <span className="text-slate-700 dark:text-gray-300 text-sm font-semibold">Demographics</span>
              </button>
              <button onClick={() => onSendMessage("Web Traffic")} className="flex items-center gap-2 px-4 py-2 bg-slate-50 dark:bg-gray-800 hover:bg-slate-100 dark:hover:bg-gray-700 border border-slate-100 dark:border-gray-700 rounded-full transition-colors cursor-pointer group">
                <span className="material-symbols-outlined text-[18px] text-green-500 group-hover:scale-110 transition-transform">bar_chart</span>
                <span className="text-slate-700 dark:text-gray-300 text-sm font-semibold">Web Traffic</span>
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
