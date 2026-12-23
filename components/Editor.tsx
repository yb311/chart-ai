"use client";

import { ChartColumn, MessageSquareText, FolderOpen, Settings, type LucideIcon } from "lucide-react";
import { useState, useEffect } from "react";
import type { ChartOption, ChartSpec, Message } from "@/lib/types";
import type { SendMessageOptions } from "./ChartApp";
import type { GenerationStage } from "@/lib/gemini";
import ChatPanel from "./ChatPanel";
import ChartPanel from "./ChartPanel";
import ChartsPanel from "./ChartsPanel";
import SettingsPanel from "./SettingsPanel";

interface EditorProps {
  messages: Message[];
  currentOption: ChartOption;
  isLoading: boolean;
  loadingStage?: GenerationStage | null;
  streamingText?: string | null;
  onEditChart: (spec: ChartSpec) => void;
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
  loadingStage,
  streamingText,
  onEditChart,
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

  const NAV_ITEMS: { view: SidebarView; icon: LucideIcon; label: string; short: string }[] = [
    { view: "chat", icon: MessageSquareText, label: "Chat", short: "Chat" },
    { view: "charts", icon: FolderOpen, label: "Saved Charts", short: "Saved" },
    { view: "settings", icon: Settings, label: "Settings", short: "Settings" },
  ];

  return (
    <div className="flex flex-col-reverse md:flex-row h-[100dvh] w-full overflow-hidden bg-background-light dark:bg-background-dark text-stone-900 dark:text-stone-100">
      {/* Navigation: left sidebar on desktop, bottom tab bar on phones */}
      <nav
        aria-label="Main"
        className="shrink-0 z-20 bg-white dark:bg-surface-dark border-t md:border-t-0 md:border-r border-stone-200 dark:border-border-dark flex md:flex-col items-center md:w-16 md:h-full md:py-6 md:gap-6 pb-[env(safe-area-inset-bottom)] md:pb-6 md:shadow-[4px_0_24px_rgba(0,0,0,0.04)] dark:shadow-none"
      >
        <div className="hidden md:flex size-10 bg-primary rounded-xl items-center justify-center shadow-lg shadow-primary/25">
          <ChartColumn className="size-6 text-white" strokeWidth={2.25} aria-hidden />
        </div>
        <div className="flex md:flex-col w-full md:gap-2 md:mt-4 md:px-2">
          {NAV_ITEMS.map((item) => {
            const active = sidebarView === item.view;
            return (
              <button
                key={item.view}
                onClick={() => setSidebarViewAndStore(item.view)}
                className={`group flex-1 md:flex-none flex flex-col items-center justify-center gap-0.5 py-2 md:p-2.5 md:rounded-xl relative transition-all duration-200 ${
                  active
                    ? "text-primary md:bg-primary/10 md:dark:bg-primary/20"
                    : "text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white md:hover:bg-stone-100 md:dark:hover:bg-border-dark"
                }`}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
              >
                <item.icon
                  className={`size-6 ${active ? "fill-current/15 md:fill-none" : ""}`}
                  strokeWidth={active ? 2.25 : 2}
                  aria-hidden
                />
                <span className="md:hidden text-[11px] font-medium leading-none">{item.short}</span>
                <div className="hidden md:block absolute left-full ml-3 px-2.5 py-1.5 bg-stone-800 text-white text-xs font-medium rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50 shadow-lg">
                  {item.label}
                </div>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Chat Section - only when chat view */}
      {sidebarView === "chat" && (
        <>
          <section className="flex-1 min-w-0 min-h-0 md:flex-none md:w-[380px] h-full flex flex-col md:border-r border-stone-200 dark:border-border-dark relative z-10 shrink-0 shadow-xl md:shadow-none">
            <ChatPanel
              messages={messages}
              isLoading={isLoading}
              loadingStage={loadingStage}
              streamingText={streamingText}
              onSendMessage={onSendMessage}
              onRollback={onRollback}
              onClear={onClear}
              hasApiKey={hasApiKey}
              onOpenSettings={() => setSidebarViewAndStore("settings")}
              mobileHeader={
                isMobile ? (
                  <div className="md:hidden px-3 pt-3 bg-background-light dark:bg-background-dark shrink-0">
                    <div className="bg-white dark:bg-surface-dark rounded-2xl shadow-floating dark:shadow-floating-dark border border-stone-200 dark:border-border-dark h-[40dvh] min-h-[260px] max-h-[460px] flex flex-col overflow-hidden">
                      <ChartPanel currentOption={currentOption} onEditChart={onEditChart} />
                    </div>
                  </div>
                ) : null
              }
            />
          </section>
          <div className="hidden md:flex flex-1 flex-col relative z-0 min-w-0 min-h-0">
            {!isMobile && <ChartPanel currentOption={currentOption} onEditChart={onEditChart} />}
          </div>
        </>
      )}

      {/* Saved Charts - full page */}
      {sidebarView === "charts" && (
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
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
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <SettingsPanel />
        </div>
      )}
    </div>
  );
}
