"use client";

import { useState } from "react";
import { useTheme } from "next-themes";
import {
  getDefaultChartSettings,
  setDefaultChartSettings,
  COLOR_PALETTES,
  BACKGROUND_COLORS,
  FONT_FAMILIES,
} from "@/lib/chartSettings";
import { setApiKey, clearApiKey, useHasApiKey } from "@/lib/apiKeyStorage";

const PALETTE_LABELS: Record<string, string> = {
  original: "AI Original",
  default: "Default",
  vintage: "Vintage",
  dark: "Dark",
  macarons: "Macarons",
  roma: "Roma",
  shine: "Shine",
};

const BG_LABELS: Record<string, string> = {
  transparent: "Transparent",
  white: "White",
  light: "Light Gray",
  dark: "Dark",
};

const FONT_LABELS: Record<string, string> = {
  sans: "Sans-serif",
  serif: "Serif",
  mono: "Monospace",
};

const GEMINI_KEY_URL = "https://aistudio.google.com/apikey";

/* Inline SVG icons — 20×20, currentColor (ui-ux-pro-max: icon-style-consistent) */
function IconKey({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden>
      <path d="M953.576067 767.43974 587.612095 396.544455c35.753295-95.363951 15.47239-200.659089-55.477522-271.613094C483.524458 76.321246 419.484933 49.5403 350.739223 49.5403c-68.750827 0-133.084041 26.779923-181.694155 75.391061C120.428813 173.542498 93.803409 238.174518 93.803409 306.931484c0 68.74571 26.849508 133.378753 75.465762 181.988868 49.374524 49.384757 116.001991 75.93546 183.428659 75.924203 24.37106 0 48.836265-3.697205 72.655763-10.80816l110.324688 110.550839c3.227508 3.233648 7.235798 5.191232 11.417027 5.929036 1.566682 0.551562 3.195785 0.981351 4.92108 1.156336l52.467979 5.368264 5.406127 54.031591c0.988514 9.858532 8.613168 17.759479 18.434861 19.098987l55.110155 7.503904 4.117784 49.835012c0.408299 4.939499 2.517333 9.586332 5.969968 13.144368l109.777219 113.25953c1.425466 1.826602 3.082198 3.461845 5.019317 4.746094 3.852748 3.00852 8.458649 2.309602 13.113669 2.309602 2.12643 0 4.231371-3.330862 6.284123-3.330862l114.27465 0c17.638729 0 18.584264-6.043646 18.584264-23.844058L960.576505 800.865014C960.576505 794.387485 964.219475 778.167059 953.576067 767.43974zM917.597645 894.660236l-88.098477 0L729.638809 793.982256l-4.90266-58.161654c-0.826831-10.015098-8.507768-17.527189-18.46556-18.876929l-55.407937-7.251148-5.462408-54.480822c-1.01512-10.130731-9.021467-18.083867-19.151176-19.10922l-64.974827-6.600325L446.571848 514.572592c-6.060019-6.075369-14.842033-7.682983-22.413476-4.962012l-0.019443-0.048095c-77.515445 27.92091-165.615968 7.91425-224.487797-50.952462-40.515762-40.510646-62.833047-94.383624-62.833047-151.680585 0-57.307194 22.317285-111.170962 62.833047-151.691841s94.385671-62.832024 151.686724-62.832024c57.296961 0 111.165846 22.312168 151.686724 62.833047 58.774615 58.779731 76.608795 146.175197 47.124274 225.605248-1.157359 0.769526-2.26253 1.653663-3.285836 2.670829-8.398274 8.340969-8.445346 21.914102-0.104377 30.30726L921.909857 796.439214c0.25071 0.952698-4.312212 2.605338-4.312212 4.426823L917.597645 894.660236 917.597645 894.660236z" />
      <path d="M301.221436 174.36933c-41.36306 0-75.014484 33.655518-75.014484 75.014484s33.650401 75.014484 75.014484 75.014484 75.014484-33.655518 75.014484-75.014484S342.584496 174.36933 301.221436 174.36933zM301.221436 281.532001c-17.727757 0-32.149211-14.421454-32.149211-32.149211s14.421454-32.149211 32.149211-32.149211 32.149211 14.421454 32.149211 32.149211C333.370647 267.110547 318.949192 281.532001 301.221436 281.532001z" />
    </svg>
  );
}
function IconEye({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function IconEyeOff({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M10.73 5.61a10 10 0 0 1 11.27 6.39 1 1 0 0 1 0 .8 10 10 0 0 1-1.41 2.22" /><path d="M14 14.2a3 3 0 0 1-4.2-4.2" /><path d="M17.13 17.13A10 10 0 0 1 2 12a1 1 0 0 1 0-.8 10 10 0 0 1 4.16-4.16" /><path d="m2 2 20 20" />
    </svg>
  );
}
function IconSun({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}
function IconMoon({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}
function IconPalette({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <circle cx="13.5" cy="7.5" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="17" cy="11" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="6" cy="13" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}
function IconLayout({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18" /><path d="M9 21V9" />
    </svg>
  );
}
function IconType({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M4 7V4h16v3" /><path d="M9 20h6" /><path d="M12 4v16" />
    </svg>
  );
}

export default function SettingsPanel() {
  const { setTheme, resolvedTheme } = useTheme();
  const [palette, setPalette] = useState(() => getDefaultChartSettings().palette);
  const [background, setBackground] = useState(() => getDefaultChartSettings().background);
  const [fontFamily, setFontFamily] = useState(() => getDefaultChartSettings().fontFamily);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [apiKeyVisible, setApiKeyVisible] = useState(false);
  const keyConfigured = useHasApiKey();

  const handlePaletteChange = (v: string) => {
    setPalette(v);
    setDefaultChartSettings({ palette: v });
  };

  const handleBackgroundChange = (v: string) => {
    setBackground(v);
    setDefaultChartSettings({ background: v });
  };

  const handleFontChange = (v: string) => {
    setFontFamily(v);
    setDefaultChartSettings({ fontFamily: v });
  };

  return (
    <div className="flex flex-col h-full bg-background-light dark:bg-background-dark">
      <header className="shrink-0 px-6 py-5 border-b border-stone-200 dark:border-border-dark bg-white dark:bg-surface-dark">
        <h2 className="font-display text-xl font-bold text-stone-900 dark:text-white tracking-tight">Settings</h2>
        <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">API key and chart defaults</p>
      </header>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-xl mx-auto space-y-8">
          {/* Section: API Key */}
          <section className="rounded-2xl border-2 border-stone-200 dark:border-border-dark bg-white dark:bg-surface-dark shadow-sm overflow-hidden">
            <div className="flex items-center gap-3 px-5 py-4 border-b border-stone-100 dark:border-border-dark/80">
              <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/10 dark:bg-primary/20 text-primary" aria-hidden>
                <IconKey />
              </span>
              <div>
                <h3 className="font-display font-semibold text-stone-900 dark:text-white">Gemini API Key</h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">Stored in session only · never sent to our servers</p>
              </div>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-stone-600 dark:text-stone-300">
                <a href={GEMINI_KEY_URL} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none rounded">
                  Get a free key
                </a>
                {" "}from Google AI Studio, then paste below.
              </p>
              <div className="flex gap-2">
                <label htmlFor="settings-api-key" className="sr-only">API key</label>
                <input
                  id="settings-api-key"
                  type={apiKeyVisible ? "text" : "password"}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={keyConfigured ? "Enter new key to update" : "Paste your Gemini API key"}
                  className="flex-1 min-h-[44px] px-4 py-2.5 text-sm border-2 border-stone-200 dark:border-border-dark rounded-xl bg-stone-50 dark:bg-border-dark/50 text-stone-900 dark:text-white placeholder:text-stone-400 focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary focus-visible:outline-none transition-shadow"
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => setApiKeyVisible((v) => !v)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-stone-400 hover:text-stone-600 dark:hover:text-stone-300 hover:bg-stone-100 dark:hover:bg-border-dark focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-colors"
                  aria-label={apiKeyVisible ? "Hide API key" : "Show API key"}
                >
                  {apiKeyVisible ? <IconEyeOff /> : <IconEye />}
                </button>
              </div>
              {keyConfigured && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1.5" role="status">
                  <span className="w-1.5 h-1.5 rounded-full bg-current" aria-hidden /> Key configured
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (apiKeyInput.trim()) {
                      setApiKey(apiKeyInput.trim());
                      setApiKeyInput("");
                    }
                  }}
                  disabled={!apiKeyInput.trim()}
                  className="min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-xl bg-primary text-white hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none transition-colors"
                >
                  {keyConfigured ? "Update" : "Save"}
                </button>
                {keyConfigured && (
                  <button
                    type="button"
                    onClick={() => {
                      clearApiKey();
                      setApiKeyInput("");
                    }}
                    className="min-h-[44px] px-4 py-2.5 text-sm font-medium rounded-xl border-2 border-stone-200 dark:border-border-dark text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-border-dark focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-colors"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Section: Appearance */}
          <section className="rounded-2xl border-2 border-stone-200 dark:border-border-dark bg-white dark:bg-surface-dark shadow-sm overflow-hidden">
            <div className="flex items-center gap-3 px-5 py-4 border-b border-stone-100 dark:border-border-dark/80">
              <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-stone-100 dark:bg-border-dark text-stone-600 dark:text-stone-400" aria-hidden>
                {resolvedTheme === "dark" ? <IconSun /> : <IconMoon />}
              </span>
              <div>
                <h3 className="font-display font-semibold text-stone-900 dark:text-white">Appearance</h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">Light or dark interface</p>
              </div>
            </div>
            <div className="p-5">
              <button
                type="button"
                onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                className="w-full min-h-[48px] flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-stone-100 dark:bg-border-dark text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-border-dark border-2 border-transparent hover:border-stone-200 dark:hover:border-border-dark focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-all"
              >
                {resolvedTheme === "dark" ? <IconSun /> : <IconMoon />}
                <span className="font-medium">{resolvedTheme === "dark" ? "Light mode" : "Dark mode"}</span>
              </button>
            </div>
          </section>

          {/* Section: Chart defaults */}
          <section className="rounded-2xl border-2 border-stone-200 dark:border-border-dark bg-white dark:bg-surface-dark shadow-sm overflow-hidden">
            <div className="flex items-center gap-3 px-5 py-4 border-b border-stone-100 dark:border-border-dark/80">
              <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-stone-100 dark:bg-border-dark text-stone-600 dark:text-stone-400" aria-hidden>
                <IconPalette />
              </span>
              <div>
                <h3 className="font-display font-semibold text-stone-900 dark:text-white">Chart defaults</h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">Color, background, and font for new charts</p>
              </div>
            </div>
            <div className="p-5 space-y-5">
              <div>
                <label htmlFor="settings-palette" className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-2 flex items-center gap-2">
                  <IconPalette className="shrink-0 opacity-70" />
                  Color palette
                </label>
                <select
                  id="settings-palette"
                  value={palette}
                  onChange={(e) => handlePaletteChange(e.target.value)}
                  className="w-full min-h-[44px] text-sm border-2 border-stone-200 dark:border-border-dark rounded-xl px-4 py-2.5 bg-white dark:bg-surface-dark text-stone-900 dark:text-white focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-shadow"
                >
                  {Object.keys(COLOR_PALETTES).map((k) => (
                    <option key={k} value={k}>
                      {PALETTE_LABELS[k] || k}
                    </option>
                  ))}
                </select>
                {palette !== "original" && COLOR_PALETTES[palette]?.length > 0 && (
                  <div className="flex h-2 w-full rounded-md overflow-hidden mt-2 gap-px" role="img" aria-label="Palette preview">
                    {COLOR_PALETTES[palette].slice(0, 8).map((color, i) => (
                      <div key={i} className="flex-1 min-w-0" style={{ backgroundColor: color }} />
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="settings-background" className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-2 flex items-center gap-2">
                  <IconLayout className="shrink-0 opacity-70" />
                  Background
                </label>
                <select
                  id="settings-background"
                  value={background}
                  onChange={(e) => handleBackgroundChange(e.target.value)}
                  className="w-full min-h-[44px] text-sm border-2 border-stone-200 dark:border-border-dark rounded-xl px-4 py-2.5 bg-white dark:bg-surface-dark text-stone-900 dark:text-white focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-shadow"
                >
                  {Object.keys(BACKGROUND_COLORS).map((k) => (
                    <option key={k} value={k}>
                      {BG_LABELS[k] || k}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="settings-font" className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-2 flex items-center gap-2">
                  <IconType className="shrink-0 opacity-70" />
                  Font family
                </label>
                <select
                  id="settings-font"
                  value={fontFamily}
                  onChange={(e) => handleFontChange(e.target.value)}
                  className="w-full min-h-[44px] text-sm border-2 border-stone-200 dark:border-border-dark rounded-xl px-4 py-2.5 bg-white dark:bg-surface-dark text-stone-900 dark:text-white focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-shadow"
                >
                  {Object.keys(FONT_FAMILIES).map((k) => (
                    <option key={k} value={k}>
                      {FONT_LABELS[k] || k}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <p className="text-xs leading-relaxed text-stone-400 dark:text-stone-500 px-1">
            ChartAI is open source under the MIT license. Map data:{" "}
            <a className="underline hover:text-primary" href="https://github.com/chfw/echarts-countries-js" target="_blank" rel="noopener noreferrer">
              echarts-countries-js
            </a>{" "}
            (ODbL), Natural Earth.{" "}
            <a className="underline hover:text-primary" href="https://github.com/yb311/chart-ai/blob/main/THIRD_PARTY_NOTICES.md" target="_blank" rel="noopener noreferrer">
              Third-party licenses
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
