"use client";

import { useState, useEffect } from "react";
import type { ChartOption, Message } from "@/lib/types";
import type { SendMessageOptions } from "./ChartApp";
import ChatPanel from "./ChatPanel";
import ChartPanel from "./ChartPanel";
import ChartsPanel from "./ChartsPanel";
import SettingsPanel from "./SettingsPanel";

interface EditorProps {
  messages: Message[];
  currentOption: ChartOption;
  isLoading: boolean;
  onSendMessage: (text: string, options?: SendMessageOptions) => void;
  onRollback: (messageId: string) => void;
  onClear: () => void;
  onSelectChart: (option: string) => void;
  hasApiKey: boolean;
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
  hasApiKey,
}: EditorProps) {
  const [isMobile, setIsMobile] = useState<boolean>(() => window.innerWidth < 768);
  const [sidebarView, setSidebarView] = useState<SidebarView>(() => getStoredSidebarView());

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const setSidebarViewAndStore = (v: SidebarView) => {
    setSidebarView(v);
    if (typeof window !== "undefined") localStorage.setItem(SIDEBAR_VIEW_KEY, v);
  };

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-background-light dark:bg-background-dark text-stone-900 dark:text-stone-100">
      {/* Left Sidebar */}
      <aside className="w-16 h-full bg-white dark:bg-surface-dark border-r border-stone-200 dark:border-border-dark flex flex-col items-center py-6 gap-6 shrink-0 z-20 shadow-[4px_0_24px_rgba(0,0,0,0.04)] dark:shadow-none">
        <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/25">
          <span className="material-symbols-outlined text-white text-[24px]">bar_chart_4_bars</span>
        </div>
        <div className="flex flex-col gap-2 mt-4 w-full px-2">
          <button
            onClick={() => setSidebarViewAndStore("chat")}
            className={`group flex items-center justify-center p-2.5 rounded-xl relative transition-all duration-200 ${
              sidebarView === "chat"
                ? "bg-primary/10 dark:bg-primary/20 text-primary"
                : "text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-border-dark"
            }`}
            title="Chat"
          >
            <span className="material-symbols-outlined text-[24px]">chat</span>
            <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-stone-800 dark:bg-stone-800 text-white text-xs font-medium rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50 shadow-lg">
              Chat
            </div>
          </button>
          <button
            onClick={() => setSidebarViewAndStore("charts")}
            className={`group flex items-center justify-center p-2.5 rounded-xl relative transition-all duration-200 ${
              sidebarView === "charts"
                ? "bg-primary/10 dark:bg-primary/20 text-primary"
                : "text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-border-dark"
            }`}
            title="Saved Charts"
          >
            <span className="material-symbols-outlined text-[24px]">folder_open</span>
            <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-stone-800 dark:bg-stone-800 text-white text-xs font-medium rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50 shadow-lg">
              Saved Charts
            </div>
          </button>
          <button
            onClick={() => setSidebarViewAndStore("settings")}
            className={`group flex items-center justify-center p-2.5 rounded-xl relative transition-all duration-200 ${
              sidebarView === "settings"
                ? "bg-primary/10 dark:bg-primary/20 text-primary"
                : "text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-border-dark"
            }`}
            title="Settings"
          >
            <span className="material-symbols-outlined text-[24px]">settings</span>
            <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-stone-800 dark:bg-stone-800 text-white text-xs font-medium rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50 shadow-lg">
              Settings
            </div>
          </button>
        </div>
      </aside>

      {/* Chat Section - only when chat view */}
      {sidebarView === "chat" && (
        <>
          <section className="flex-1 min-w-0 md:flex-none md:w-[380px] h-full flex flex-col border-r border-stone-200 dark:border-border-dark relative z-10 shrink-0 shadow-xl md:shadow-none">
            <ChatPanel
              messages={messages}
              isLoading={isLoading}
              onSendMessage={onSendMessage}
              onRollback={onRollback}
              onClear={onClear}
              hasApiKey={hasApiKey}
              onOpenSettings={() => setSidebarViewAndStore("settings")}
              mobileHeader={
                isMobile ? (
                  <div className="md:hidden p-4 pb-0 bg-background-light dark:bg-background-dark">
                    <div className="bg-white dark:bg-surface-dark rounded-2xl shadow-floating dark:shadow-floating-dark border border-stone-200 dark:border-border-dark h-[45vh] min-h-[350px] flex flex-col">
                      <ChartPanel currentOption={currentOption} />
                    </div>
                  </div>
                ) : null
              }
            />
          </section>
          <div className="hidden md:flex flex-1 flex-col relative z-0 min-w-0">
            {!isMobile && <ChartPanel currentOption={currentOption} />}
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
