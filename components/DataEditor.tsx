"use client";

import { useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { displayCode } from "@/lib/chartSpec";
import { JSON_RENDERERS, type ChartSpec } from "@/lib/types";

interface DataEditorProps {
  spec: ChartSpec;
  onApply: (spec: ChartSpec) => void;
}

/**
 * Editable view of the chart's data / code. Small changes (a number, a label, a colour)
 * can be made here and redrawn straight away, without asking the AI.
 * Remount it (via `key`) when the chart changes so the draft starts from the new code.
 */
export default function DataEditor({ spec, onApply }: DataEditorProps) {
  const original = displayCode(spec);
  const [draft, setDraft] = useState(original);
  const [error, setError] = useState<string | null>(null);
  const isJson = JSON_RENDERERS.has(spec.renderer);
  const dirty = draft !== original;

  const apply = () => {
    if (!dirty) return;
    let code = draft;
    if (isJson) {
      try {
        code = JSON.stringify(JSON.parse(draft));
      } catch (e) {
        setError(`Invalid JSON: ${e instanceof Error ? e.message : String(e)}`);
        return;
      }
    } else if (!draft.trim()) {
      setError("The code can't be empty.");
      return;
    }
    setError(null);
    onApply({ ...spec, code });
  };

  return (
    <div className="absolute inset-0 flex flex-col bg-background-light dark:bg-background-dark rounded-2xl">
      <div className="flex items-center gap-2 px-3 md:px-4 py-2 border-b border-stone-200 dark:border-border-dark">
        <span className="flex-1 min-w-0 truncate text-[11px] md:text-xs text-stone-500 dark:text-stone-400">
          {isJson ? "Edit the JSON, then apply to redraw." : "Edit the code, then apply to redraw."}
        </span>
        <button
          type="button"
          onClick={() => {
            setDraft(original);
            setError(null);
          }}
          disabled={!dirty}
          className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-border-dark disabled:opacity-40 disabled:pointer-events-none"
        >
          <RotateCcw size={13} />
          Revert
        </button>
        <button
          type="button"
          onClick={apply}
          disabled={!dirty}
          title="Apply (Ctrl/⌘ + Enter)"
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-primary text-white hover:bg-primary-hover disabled:opacity-40 disabled:pointer-events-none"
        >
          <Check size={13} />
          Apply
        </button>
      </div>
      {error && (
        <div role="alert" className="px-3 md:px-4 py-1.5 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30">
          {error}
        </div>
      )}
      <textarea
        aria-label="Chart data"
        value={draft}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        onChange={(e) => {
          setDraft(e.target.value);
          if (error) setError(null);
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            apply();
          }
          // Tab inserts two spaces instead of leaving the editor.
          if (e.key === "Tab" && !e.shiftKey) {
            e.preventDefault();
            const t = e.currentTarget;
            const { selectionStart: a, selectionEnd: b } = t;
            const next = draft.slice(0, a) + "  " + draft.slice(b);
            setDraft(next);
            requestAnimationFrame(() => t.setSelectionRange(a + 2, a + 2));
          }
        }}
        className="flex-1 min-h-0 w-full resize-none bg-transparent p-3 md:p-5 font-mono text-[13px] md:text-sm leading-relaxed text-stone-800 dark:text-stone-300 outline-none"
      />
    </div>
  );
}
