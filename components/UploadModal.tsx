"use client";

import { X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import UploadIcon from "./UploadIcon";

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  pastedData: string;
  onPasteChange: (value: string) => void;
  onChooseFile: () => void;
  /** Optional unique id for the paste textarea (e.g. when multiple instances in DOM). */
  pasteInputId?: string;
}

export default function UploadModal({
  open,
  onClose,
  pastedData,
  onPasteChange,
  onChooseFile,
  pasteInputId = "upload-modal-paste",
}: UploadModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  // Portal to <body> so the backdrop covers the whole app (nav bar, chart header),
  // not just the stacking context of the panel that opened it.
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-stone-900/50 dark:bg-black/60 backdrop-blur-sm p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-surface-dark rounded-2xl shadow-floating-dark w-full max-w-md border-2 border-stone-200 dark:border-border-dark overflow-hidden animate-in-up"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-modal-title"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-border-dark">
          <h3 id="upload-modal-title" className="font-display text-lg font-semibold text-stone-900 dark:text-white">
            Upload or paste data
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-border-dark transition-colors focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none"
            aria-label="Close"
          >
            <X className="size-[22px]" aria-hidden />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <button
            type="button"
            onClick={onChooseFile}
            className="w-full px-4 py-3 rounded-xl border-2 border-dashed border-stone-200 dark:border-border-dark hover:border-primary dark:hover:border-primary hover:bg-primary-muted/30 dark:hover:bg-primary/10 text-stone-600 dark:text-stone-300 hover:text-primary dark:hover:text-primary font-medium flex items-center justify-center gap-2 transition-colors focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <UploadIcon size={24} strokeWidth={2} className="shrink-0" />
            Choose file (CSV, TSV, Excel…)
          </button>
          <div>
            <label htmlFor={pasteInputId} className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-2">
              Or paste data here
            </label>
            <textarea
              id={pasteInputId}
              placeholder="Paste CSV, TSV or table data…"
              value={pastedData}
              onChange={(e) => onPasteChange(e.target.value)}
              className="w-full h-32 px-3 py-2.5 text-sm text-stone-900 dark:text-white bg-stone-50 dark:bg-border-dark/50 border-2 border-stone-200 dark:border-border-dark rounded-xl resize-none placeholder:text-stone-400 outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
          </div>
        </div>
        <div className="px-6 py-4 border-t border-stone-200 dark:border-border-dark flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-sm font-medium rounded-xl border-2 border-stone-200 dark:border-border-dark text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-border-dark transition-colors focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-sm font-semibold rounded-xl bg-primary text-white hover:bg-primary-hover transition-colors focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
