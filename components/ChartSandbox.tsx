"use client";

import React, { useEffect, useRef, useImperativeHandle, forwardRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type { ChartSpec } from "@/lib/types";
import { SANDBOX_PERMISSIONS, SANDBOX_URL } from "@/lib/sandboxClient";

export interface ChartSandboxRef {
  exportImage: (bgColor: string) => void;
  resetZoom: () => void;
}

interface ChartSandboxProps {
  spec: ChartSpec;
  theme: string;
  palette?: string[];
  backgroundColor?: string;
  fontFamily?: string;
}

function hash(str: string): string {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * Renders a chart inside a sandboxed iframe (public/sandbox). A fresh iframe is created
 * whenever the chart or theme changes, so every render starts from a clean state.
 */
const ChartSandbox = forwardRef<ChartSandboxRef, ChartSandboxProps>(
  ({ spec, theme, palette, backgroundColor, fontFamily }, ref) => {
    // Free-form HTML charts read customizations once, at load time, so they re-render on change.
    const key = hash(
      spec.renderer +
        "\u0000" +
        spec.code +
        "\u0000" +
        theme +
        (spec.renderer === "html" ? "\u0000" + JSON.stringify([palette, backgroundColor, fontFamily]) : ""),
    );
    return (
      <SandboxFrame
        key={key}
        ref={ref}
        spec={spec}
        theme={theme}
        palette={palette}
        backgroundColor={backgroundColor}
        fontFamily={fontFamily}
      />
    );
  },
);
ChartSandbox.displayName = "ChartSandbox";

const SandboxFrame = forwardRef<ChartSandboxRef, ChartSandboxProps>(
  ({ spec, theme, palette, backgroundColor, fontFamily }, ref) => {
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const [isReady, setIsReady] = useState(false);
    const [isRendered, setIsRendered] = useState(false);

    const post = (msg: unknown) => iframeRef.current?.contentWindow?.postMessage(msg, "*");

    useImperativeHandle(ref, () => ({
      exportImage: (bgColor) => post({ action: "export", bgColor }),
      resetZoom: () => post({ action: "resetZoom" }),
    }));

    // Latest props, read when the iframe becomes ready.
    const latest = useRef({ spec, theme, palette, backgroundColor, fontFamily });
    useEffect(() => {
      latest.current = { spec, theme, palette, backgroundColor, fontFamily };
    });

    useEffect(() => {
      const handleMessage = (event: MessageEvent) => {
        // Only accept messages from our own sandbox iframe
        if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
        const data = event.data;
        if (!data) return;
        if (data.type === "iframeReady") {
          const l = latest.current;
          post({
            type: "render",
            renderer: l.spec.renderer,
            code: l.spec.code,
            theme: l.theme,
            palette: l.palette,
            backgroundColor: l.backgroundColor,
            fontFamily: l.fontFamily,
          });
          setIsReady(true);
        } else if (data.type === "renderResult") {
          setIsRendered(true);
        } else if (
          data.type === "exportResult" &&
          typeof data.dataUrl === "string" &&
          data.dataUrl.startsWith("data:image/")
        ) {
          const link = document.createElement("a");
          link.download = typeof data.filename === "string" && data.filename ? data.filename : "chart.png";
          link.href = data.dataUrl;
          link.click();
        }
      };
      window.addEventListener("message", handleMessage);
      return () => window.removeEventListener("message", handleMessage);
    }, []);

    // Lightweight update when only palette / background / font change
    const sentInitial = useRef(false);
    useEffect(() => {
      if (!isReady) return;
      if (!sentInitial.current) {
        sentInitial.current = true;
        return;
      }
      post({ type: "updateCustomizations", palette, backgroundColor, fontFamily });
    }, [isReady, palette, backgroundColor, fontFamily]);

    return (
      <>
        {!isRendered && (
          <div className="absolute inset-0 flex items-center justify-center text-stone-400 dark:text-stone-500">
            <Loader2 size={28} className="animate-spin" aria-label="Rendering chart" />
          </div>
        )}
        <iframe
          ref={iframeRef}
          title="Chart preview"
          src={SANDBOX_URL}
          className="absolute inset-0 w-full h-full border-0 transition-opacity duration-200"
          style={{ opacity: isRendered ? 1 : 0 }}
          // No allow-same-origin: AI-generated chart code runs in an opaque origin and
          // cannot read the app's storage (e.g. the Gemini API key).
          sandbox={SANDBOX_PERMISSIONS}
        />
      </>
    );
  },
);
SandboxFrame.displayName = "SandboxFrame";

export default ChartSandbox;
