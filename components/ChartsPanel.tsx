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
    <div className="flex flex-col h-full bg-white dark:bg-surface-dark">
      <div className="px-6 py-4 border-b border-slate-200 dark:border-border-dark shrink-0">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Saved Charts</h2>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-2xl mx-auto space-y-3">
        {charts.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-gray-400 text-center py-16">No saved charts yet</p>
        ) : (
          charts.map((c) => (
            <div
              key={c.id}
              onClick={() => onSelectChart(c.option)}
              className="group flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-border-dark hover:border-primary/50 hover:bg-slate-50 dark:hover:bg-border-dark/50 cursor-pointer transition-all"
            >
              <div className="size-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-primary text-[22px]">bar_chart</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{c.title}</p>
                <p className="text-xs text-slate-500 dark:text-gray-400">{formatDate(c.createdAt)}</p>
              </div>
              <button
                onClick={(e) => handleDelete(e, c.id)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <span className="material-symbols-outlined text-[18px]">delete</span>
              </button>
            </div>
          ))
        )}
        </div>
      </div>
    </div>
  );
}
