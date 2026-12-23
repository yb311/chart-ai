"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTheme } from "next-themes";
import { BarChart3, Check, Code, Download, Link2, RefreshCw, Settings2, X } from "lucide-react";
import ChartSandbox, { ChartSandboxRef } from "./ChartSandbox";
import DataEditor from "./DataEditor";
import { buildShareUrl } from "@/lib/share";
import {
  getDefaultChartSettings,
  COLOR_PALETTES,
  BACKGROUND_COLORS,
  FONT_FAMILIES,
} from "@/lib/chartSettings";
import { extractChartTitle, normalizeChart } from "@/lib/chartSpec";
import type { ChartOption, ChartSpec } from "@/lib/types";

interface ChartPanelProps {
  currentOption: ChartOption;
  onEditChart: (spec: ChartSpec) => void;
}

type ShareState = { status: "copied" } | { status: "manual"; url: string } | { status: "error"; message: string } | null;

export default function ChartPanel({ currentOption, onEditChart }: ChartPanelProps) {
  const sandboxRef = useRef<ChartSandboxRef>(null);
  const [viewMode, setViewMode] = useState<"preview" | "raw">("preview");
  const [showSettings, setShowSettings] = useState(false);

  const [selectedPalette, setSelectedPalette] = useState<string>(() => getDefaultChartSettings().palette);
  const [selectedBg, setSelectedBg] = useState<string>(() => getDefaultChartSettings().background);
  const [selectedFont, setSelectedFont] = useState<string>(() => getDefaultChartSettings().fontFamily);

  const { theme, resolvedTheme } = useTheme();
  const spec = normalizeChart(currentOption);
  const chartTitle = extractChartTitle(currentOption);
  const [share, setShare] = useState<ShareState>(null);

  useEffect(() => {
    if (share?.status !== "copied") return;
    const t = setTimeout(() => setShare(null), 2200);
    return () => clearTimeout(t);
  }, [share]);

  const handleShare = async () => {
    if (!spec) return;
    let url: string;
    try {
      url = await buildShareUrl({ ...spec, title: spec.title || chartTitle || undefined });
    } catch (e) {
      setShare({ status: "error", message: e instanceof Error ? e.message : "Could not create a link." });
      return;
    }
    // Phones: the system share sheet. Elsewhere: copy to the clipboard.
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: chartTitle || "Chart", url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShare({ status: "copied" });
    } catch {
      setShare({ status: "manual", url });
    }
  };

  const handleExportPNG = () => {
    if (sandboxRef.current) {
      sandboxRef.current.exportImage(selectedBg === 'transparent' ? ((resolvedTheme || theme) === "dark" ? "#1e232d" : "#ffffff") : BACKGROUND_COLORS[selectedBg]);
    }
  };

  const handleResetZoom = () => {
    if (sandboxRef.current) {
      sandboxRef.current.resetZoom();
    }
  };

  useEffect(() => {
    if (!showSettings) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setShowSettings(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showSettings]);

  const settingsForm = (
    <div className="flex flex-col gap-4 sm:gap-3">
      {/* Color Palette */}
      <div className="flex flex-col gap-2 sm:gap-1.5">
        <label className="text-sm sm:text-xs font-medium text-stone-700 dark:text-stone-300">Color Palette</label>
        <select
          value={selectedPalette}
          onChange={(e) => setSelectedPalette(e.target.value)}
          className="w-full text-base sm:text-sm border-2 border-stone-200 dark:border-border-dark rounded-xl px-3 py-2 sm:py-1.5 bg-white dark:bg-surface-dark text-stone-900 dark:text-white"
        >
          <option value="original">AI Original</option>
          <option value="default">Default</option>
          <option value="vintage">Vintage</option>
          <option value="dark">Dark</option>
          <option value="macarons">Macarons</option>
          <option value="roma">Roma</option>
          <option value="shine">Shine</option>
        </select>
        {selectedPalette !== 'original' && (
          <div className="flex h-3 sm:h-2 w-full rounded-md overflow-hidden mt-1">
            {COLOR_PALETTES[selectedPalette].slice(0, 6).map((color, i) => (
              <div key={i} className="flex-1" style={{ backgroundColor: color }} />
            ))}
          </div>
        )}
      </div>

      {/* Background Color */}
      <div className="flex flex-col gap-2 sm:gap-1.5">
        <label className="text-sm sm:text-xs font-medium text-stone-700 dark:text-stone-300">Background</label>
        <select
          value={selectedBg}
          onChange={(e) => setSelectedBg(e.target.value)}
          className="w-full text-base sm:text-sm border-2 border-stone-200 dark:border-border-dark rounded-xl px-3 py-2 sm:py-1.5 bg-white dark:bg-surface-dark text-stone-900 dark:text-white"
        >
          <option value="transparent">Transparent</option>
          <option value="white">White</option>
          <option value="light">Light Gray</option>
          <option value="dark">Dark</option>
        </select>
      </div>

      {/* Font Family */}
      <div className="flex flex-col gap-2 sm:gap-1.5">
        <label className="text-sm sm:text-xs font-medium text-stone-700 dark:text-stone-300">Font Family</label>
        <select
          value={selectedFont}
          onChange={(e) => setSelectedFont(e.target.value)}
          className="w-full text-base sm:text-sm border-2 border-stone-200 dark:border-border-dark rounded-xl px-3 py-2 sm:py-1.5 bg-white dark:bg-surface-dark text-stone-900 dark:text-white"
        >
          <option value="sans">Sans-serif</option>
          <option value="serif">Serif</option>
          <option value="mono">Monospace</option>
        </select>
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col h-full bg-background-light dark:bg-background-dark relative md:rounded-none rounded-2xl">
      {/* Grid Background */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] dark:opacity-[0.05]" style={{
        backgroundSize: '40px 40px',
        backgroundImage: 'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)'
      }}></div>

      {/* Chart Header */}
      <div className="h-12 md:h-16 border-b border-stone-200 dark:border-border-dark flex items-center justify-between px-3 md:px-6 bg-white dark:bg-surface-dark z-30 shrink-0 relative md:rounded-none rounded-t-2xl">
        <div className="flex-1 min-w-0 mr-2 md:mr-4">
          <h1 className="font-display text-stone-900 dark:text-white font-bold text-sm md:text-lg leading-tight truncate">{chartTitle || "Chart Analysis"}</h1>
          <p className="text-[10px] md:text-xs text-stone-500 dark:text-stone-400 hidden sm:block truncate">Generated by ChartAI</p>
        </div>

        <div className="flex items-center gap-2 md:gap-4 shrink-0">
          {/* View Toggle */}
          <div className="flex bg-stone-100 dark:bg-surface-dark p-1 rounded-xl border border-stone-200 dark:border-border-dark">
            <button
              onClick={() => setViewMode("preview")}
              aria-label="Preview"
              aria-pressed={viewMode === "preview"}
              className={`px-2 md:px-3 py-1 md:py-1.5 rounded-lg text-[11px] md:text-xs font-medium flex items-center gap-1 transition-all ${
                viewMode === "preview"
                  ? "bg-white dark:bg-border-dark text-stone-900 dark:text-white shadow-sm"
                  : "text-stone-500 hover:text-stone-900 dark:hover:text-white"
              }`}
            >
              <BarChart3 size={14} />
              <span className="hidden sm:inline whitespace-nowrap">Preview</span>
            </button>
            <button
              onClick={() => setViewMode("raw")}
              aria-label="Edit data"
              aria-pressed={viewMode === "raw"}
              title="View and edit the chart's data"
              className={`px-2 md:px-3 py-1 md:py-1.5 rounded-lg text-[11px] md:text-xs font-medium flex items-center gap-1 transition-all ${
                viewMode === "raw"
                  ? "bg-white dark:bg-border-dark text-stone-900 dark:text-white shadow-sm"
                  : "text-stone-500 hover:text-stone-900 dark:hover:text-white"
              }`}
            >
              <Code size={14} />
              <span className="hidden sm:inline whitespace-nowrap">Data</span>
            </button>
          </div>

          <div className="hidden sm:block h-6 w-px bg-stone-200 dark:bg-border-dark shrink-0"></div>

          {/* Export Buttons */}
          <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
            <button
              onClick={handleShare}
              disabled={!spec}
              className="disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center w-7 h-7 md:w-8 md:h-8 rounded-xl bg-white dark:bg-surface-dark border border-stone-200 dark:border-border-dark text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-border-dark transition-all"
              title="Copy share link"
              aria-label="Share chart"
            >
              {share?.status === "copied" ? <Check size={14} className="text-green-600" /> : <Link2 size={14} />}
            </button>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className={`flex items-center justify-center w-7 h-7 md:w-8 md:h-8 rounded-xl transition-all ${
                showSettings 
                  ? "bg-primary/20 dark:bg-primary/30 text-primary" 
                  : "bg-white dark:bg-surface-dark border border-stone-200 dark:border-border-dark text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-border-dark"
              }`}
              title="Customize Chart"
              aria-label="Customize Chart"
            >
              <Settings2 size={14} />
            </button>
            <button
              onClick={handleExportPNG}
              disabled={!spec || viewMode !== "preview"}
              title={viewMode !== "preview" ? "Switch to Preview to export" : "Export as PNG"}
              className="disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 md:gap-1.5 px-2 md:px-3 py-1 md:py-1.5 bg-primary hover:bg-primary-hover text-white rounded-xl text-[11px] md:text-xs font-medium transition-all shadow-md shadow-primary/25 shrink-0"
            >
              <Download size={14} />
              <span className="hidden sm:inline whitespace-nowrap">Export</span>
            </button>
          </div>
        </div>

        {share && (
          <div
            role="status"
            className="absolute top-full right-3 md:right-6 mt-2 z-50 max-w-[calc(100%-1.5rem)] w-auto bg-white dark:bg-surface-dark border border-stone-200 dark:border-border-dark rounded-xl shadow-floating dark:shadow-floating-dark px-3 py-2 text-xs text-stone-700 dark:text-stone-200 animate-fade-in"
          >
            {share.status === "copied" && "Link copied. Anyone with it can view this chart."}
            {share.status === "error" && <span className="text-red-600 dark:text-red-400">{share.message}</span>}
            {share.status === "manual" && (
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  aria-label="Share link"
                  value={share.url}
                  onFocus={(e) => e.currentTarget.select()}
                  autoFocus
                  className="w-56 md:w-72 bg-stone-100 dark:bg-background-dark rounded-lg px-2 py-1 font-mono text-[11px]"
                />
                <button onClick={() => setShare(null)} aria-label="Close" className="text-stone-400 hover:text-stone-600">
                  <X size={14} />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Settings: popover on larger screens */}
        {showSettings && (
          <div className="hidden sm:flex absolute top-full right-4 md:right-6 mt-2 w-64 z-50 bg-white dark:bg-surface-dark border-2 border-stone-200 dark:border-border-dark rounded-xl shadow-floating-dark p-4 flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-stone-900 dark:text-white">Customize Chart</h3>
              <button onClick={() => setShowSettings(false)} aria-label="Close" className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200">
                <X size={16} />
              </button>
            </div>
            {settingsForm}
          </div>
        )}
      </div>

      {/* Settings: bottom sheet on phones (portaled so it covers the whole screen) */}
      {showSettings &&
        createPortal(
          <div className="sm:hidden fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label="Customize Chart">
            <div className="absolute inset-0 bg-black/30 dark:bg-black/50 animate-fade-in" onClick={() => setShowSettings(false)} />
            <div className="absolute inset-x-0 bottom-0 bg-white dark:bg-surface-dark rounded-t-3xl shadow-floating-dark border-t border-stone-200 dark:border-border-dark px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4 animate-sheet-up">
              <div className="mx-auto h-1 w-10 rounded-full bg-stone-200 dark:bg-border-dark" aria-hidden />
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-stone-900 dark:text-white">Customize Chart</h3>
                <button onClick={() => setShowSettings(false)} aria-label="Close" className="text-stone-500 bg-stone-100 dark:bg-border-dark p-2 rounded-xl">
                  <X size={16} />
                </button>
              </div>
              {settingsForm}
            </div>
          </div>,
          document.body,
        )}

      {/* Chart Content */}
      <div className="flex-1 min-h-0 p-2 md:p-6 relative z-0 flex flex-col md:rounded-none rounded-b-2xl">
        {viewMode === "preview" && spec && spec.renderer !== "html" && (
          <div className="absolute bottom-4 right-4 md:bottom-10 md:right-10 flex flex-col gap-2 z-20">
            <button
              onClick={handleResetZoom}
              className="w-8 h-8 md:w-10 md:h-10 bg-white/90 dark:bg-surface-dark/90 backdrop-blur border md:border-2 border-stone-200 dark:border-border-dark rounded-xl flex items-center justify-center text-stone-600 dark:text-stone-400 hover:text-primary dark:hover:text-primary hover:border-primary/30 transition-all shadow-floating dark:shadow-floating-dark"
              title="Reset View"
              aria-label="Reset view"
            >
              <RefreshCw className="size-4 md:size-5" />
            </button>
          </div>
        )}

        <div className="flex-1 min-h-0 md:min-h-[300px] bg-white dark:bg-surface-dark rounded-xl md:rounded-2xl border md:border-2 border-stone-200 dark:border-border-dark shadow-sm overflow-hidden flex flex-col relative p-1 md:p-8">
          <div className="flex-1 min-h-0 overflow-hidden rounded-2xl relative">
            {viewMode === "preview" ? (
              spec ? (
                <ChartSandbox
                  ref={sandboxRef}
                  spec={spec}
                  theme={resolvedTheme || theme || 'light'} 
                  palette={selectedPalette !== 'original' ? COLOR_PALETTES[selectedPalette] : undefined}
                  backgroundColor={BACKGROUND_COLORS[selectedBg]}
                  fontFamily={FONT_FAMILIES[selectedFont]}
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-stone-400 dark:text-stone-500">
                  <BarChart3 size={64} className="mb-4 opacity-20" />
                  <p className="text-sm md:text-base font-medium">No chart data available.</p>
                </div>
              )
            ) : (
              spec ? (
                <DataEditor
                  key={`${spec.renderer}:${spec.code}`}
                  spec={spec}
                  onApply={(edited) => {
                    onEditChart(edited);
                    setViewMode("preview");
                  }}
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-sm text-stone-400 dark:text-stone-500">No chart yet.</div>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
