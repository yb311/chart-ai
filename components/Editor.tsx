"use client";

import { useState, useEffect } from "react";
import { Message } from "@/app/page";
import ChatPanel from "./ChatPanel";
import ChartPanel from "./ChartPanel";
import ChartsPanel from "./ChartsPanel";
import SettingsPanel from "./SettingsPanel";

interface EditorProps {
  messages: Message[];
  currentOption: any;
  isLoading: boolean;
  onSendMessage: (text: string, options?: { useWebSearch?: boolean; attachedData?: string }) => void;
  onRollback: (messageId: string) => void;
  onClear: () => void;
  onSelectChart: (option: string) => void;
  webSearchEnabled: boolean;
  onWebSearchChange: (enabled: boolean) => void;
}

type SidebarView = "chat" | "charts" | "settings";

const SIDEBAR_VIEW_KEY = "chartai_sidebar_view";

function getStoredSidebarView(): SidebarView {
  if (typeof window === "undefined") return "chat";
  const v = localStorage.getItem(SIDEBAR_VIEW_KEY);
  if (v === "chat" || v === "charts" || v === "settings") return v;
  return "chat";
}

export default function Editor({
  messages,
  currentOption,
  isLoading,
  onSendMessage,
  onRollback,
  onClear,
  onSelectChart,
  webSearchEnabled,
  onWebSearchChange,
}: EditorProps) {
  const [isMobile, setIsMobile] = useState<boolean | null>(null);
  const [sidebarView, setSidebarView] = useState<SidebarView>(() => getStoredSidebarView());

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const setSidebarViewAndStore = (v: SidebarView) => {
    setSidebarView(v);
    if (typeof window !== "undefined") localStorage.setItem(SIDEBAR_VIEW_KEY, v);
  };

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-background-light dark:bg-background-dark text-slate-900 dark:text-white font-display">
      {/* Left Sidebar */}
      <aside className="w-16 h-full bg-white dark:bg-[#111318] border-r border-gray-200 dark:border-[#282e39] flex flex-col items-center py-6 gap-6 shrink-0 z-20 shadow-[4px_0_24px_rgba(0,0,0,0.02)] dark:shadow-none">
        <div className="size-10 bg-gradient-to-br from-primary to-blue-400 rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
          <span className="material-symbols-outlined text-white text-[24px]">bar_chart_4_bars</span>
        </div>
        <div className="flex flex-col gap-4 mt-4 w-full px-2">
          <button
            onClick={() => setSidebarViewAndStore("chat")}
            className={`group flex items-center justify-center p-2 rounded-lg relative border transition-colors ${
              sidebarView === "chat"
                ? "bg-gray-100 dark:bg-[#282e39] text-primary border-gray-200 dark:border-transparent shadow-sm dark:shadow-none"
                : "text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#282e39] border-transparent"
            }`}
            title="Chat"
          >
            <span className="material-symbols-outlined text-[24px]">chat</span>
            <div className="absolute left-full ml-3 px-2 py-1 bg-slate-800 dark:bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50">
              Chat
            </div>
          </button>
          <button
            onClick={() => setSidebarViewAndStore("charts")}
            className={`group flex items-center justify-center p-2 rounded-lg relative border transition-colors ${
              sidebarView === "charts"
                ? "bg-gray-100 dark:bg-[#282e39] text-primary border-gray-200 dark:border-transparent shadow-sm dark:shadow-none"
                : "text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#282e39] border-transparent"
            }`}
            title="Saved Charts"
          >
            <span className="material-symbols-outlined text-[24px]">folder_open</span>
            <div className="absolute left-full ml-3 px-2 py-1 bg-slate-800 dark:bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50">
              Saved Charts
            </div>
          </button>
          <button
            onClick={() => setSidebarViewAndStore("settings")}
            className={`group flex items-center justify-center p-2 rounded-lg relative border transition-colors ${
              sidebarView === "settings"
                ? "bg-gray-100 dark:bg-[#282e39] text-primary border-gray-200 dark:border-transparent shadow-sm dark:shadow-none"
                : "text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#282e39] border-transparent"
            }`}
            title="Settings"
          >
            <span className="material-symbols-outlined text-[24px]">settings</span>
            <div className="absolute left-full ml-3 px-2 py-1 bg-slate-800 dark:bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50">
              Settings
            </div>
          </button>
        </div>
      </aside>

      {/* Chat Section - only when chat view */}
      {sidebarView === "chat" && (
        <>
          <section className="w-full md:w-[380px] h-full flex flex-col border-r border-slate-200 dark:border-border-dark relative z-10 shrink-0 shadow-xl md:shadow-none">
            <ChatPanel
              messages={messages}
              isLoading={isLoading}
              onSendMessage={onSendMessage}
              onRollback={onRollback}
              onClear={onClear}
              webSearchEnabled={webSearchEnabled}
              onWebSearchChange={onWebSearchChange}
              mobileHeader={
                isMobile === true ? (
                  <div className="md:hidden p-4 pb-0 bg-background-light dark:bg-background-dark">
                    <div className="bg-white dark:bg-surface-dark rounded-2xl shadow-sm border border-gray-200 dark:border-border-dark h-[45vh] min-h-[350px] flex flex-col">
                      <ChartPanel
                        currentOption={currentOption}
                        webSearchEnabled={webSearchEnabled}
                        onWebSearchChange={onWebSearchChange}
                      />
                    </div>
                  </div>
                ) : null
              }
            />
          </section>
          <div className="hidden md:flex flex-1 flex-col relative z-0 min-w-0">
            {isMobile === false && (
              <ChartPanel
                currentOption={currentOption}
                webSearchEnabled={webSearchEnabled}
                onWebSearchChange={onWebSearchChange}
              />
            )}
          </div>
        </>
      )}

      {/* Saved Charts - full page */}
      {sidebarView === "charts" && (
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <ChartsPanel
            onSelectChart={(option) => {
              onSelectChart(option);
              setSidebarViewAndStore("chat");
            }}
          />
        </div>
      )}

      {/* Settings - full page */}
      {sidebarView === "settings" && (
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <SettingsPanel />
        </div>
      )}
    </div>
  );
}
