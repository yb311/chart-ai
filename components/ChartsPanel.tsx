"use client";

import { useEffect, useState } from "react";
import { getSavedCharts, deleteChart, type SavedChart } from "@/lib/chartStorage";

interface ChartsPanelProps {
  onSelectChart: (option: string) => void;
}

function formatDate(ts: number) {
  const d = new Date(ts);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  return isToday ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString();
}

/* Inline SVG icons — stroke 1.5, 20×20, currentColor (ui-ux-pro-max: icon-style-consistent) */
function IconChartBar({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M3 17v-4" /><path d="M7 17v-8" /><path d="M11 17V9" /><path d="M15 17V5" /><path d="M19 17v-2" /><path d="M3 21h18" />
    </svg>
  );
}
function IconFolder({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
    </svg>
  );
}
function IconTrash({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /><path d="M10 11v6" /><path d="M14 11v6" />
    </svg>
  );
}

export default function ChartsPanel({ onSelectChart }: ChartsPanelProps) {
  const [charts, setCharts] = useState<SavedChart[]>([]);

  useEffect(() => {
    setCharts(getSavedCharts());
  }, []);

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    deleteChart(id);
    setCharts(getSavedCharts());
  };

  return (
    <div className="flex flex-col h-full bg-background-light dark:bg-background-dark">
      <header className="shrink-0 px-6 py-5 border-b border-stone-200 dark:border-border-dark bg-white dark:bg-surface-dark">
        <h2 className="font-display text-xl font-bold text-stone-900 dark:text-white tracking-tight">Saved Charts</h2>
        <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">Charts you&apos;ve generated in this session</p>
      </header>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-xl mx-auto">
          <section className="rounded-2xl border-2 border-stone-200 dark:border-border-dark bg-white dark:bg-surface-dark shadow-sm overflow-hidden">
            <div className="flex items-center gap-3 px-5 py-4 border-b border-stone-100 dark:border-border-dark/80">
              <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/10 dark:bg-primary/20 text-primary" aria-hidden>
                <IconFolder />
              </span>
              <div>
                <h3 className="font-display font-semibold text-stone-900 dark:text-white">Your charts</h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">Tap a chart to open it in the editor</p>
              </div>
            </div>
            <div className="p-5">
              {charts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                  <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-stone-100 dark:bg-border-dark text-stone-400 dark:text-stone-500 mb-4" aria-hidden>
                    <IconChartBar />
                  </span>
                  <p className="text-sm font-medium text-stone-700 dark:text-stone-300">No saved charts yet</p>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 max-w-[240px]">
                    Generate a chart in the chat to see it here.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2" role="list">
                  {charts.map((c) => (
                    <li key={c.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelectChart(c.option)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelectChart(c.option);
                          }
                        }}
                        className="group w-full flex items-center gap-3 p-3 rounded-xl border-2 border-stone-200 dark:border-border-dark hover:border-primary/50 hover:bg-stone-50 dark:hover:bg-border-dark/50 focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-all cursor-pointer"
                      >
                        <span className="flex items-center justify-center size-10 rounded-xl bg-primary/10 dark:bg-primary/20 text-primary shrink-0" aria-hidden>
                          <IconChartBar />
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-stone-900 dark:text-white truncate">{c.title}</p>
                          <p className="text-xs text-stone-500 dark:text-stone-400">{formatDate(c.createdAt)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, c.id)}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-stone-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-colors"
                          aria-label={`Delete ${c.title}`}
                        >
                          <IconTrash />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
