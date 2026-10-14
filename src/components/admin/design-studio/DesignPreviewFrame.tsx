"use client";

/**
 * A template preview — the mobile app's own screens, framed.
 *
 * The frame shows /design-preview, the app's web export served from THIS
 * origin (client-platform-app/scripts/export-design-preview.js). What an
 * administrator sees here is therefore what the app's studio and the next app
 * build render, not a second drawing of twenty designs that could drift.
 *
 * The first state goes in the URL; later changes are posted to the frame so
 * the preview follows the editor without reloading. Messages go only to this
 * origin and are accepted only from this frame, and the preview passes
 * everything it receives through the same normalisers a stored selection
 * does (app/design-studio/embed.tsx).
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { DesignOverrides, ScreenId } from "@platform/client-core/dist/design";

export type PreviewDevice = "compact" | "standard" | "large";
export type PreviewMode = "light" | "dark" | null;
export type PreviewState = "content" | "loading" | "empty" | "error" | "offline";

const BASE = "/design-preview/design-studio/embed";

/** Whether this deployment has the preview installed — asked once per page. */
let installed: Promise<boolean> | null = null;
function previewInstalled(): Promise<boolean> {
  if (!installed) {
    installed = fetch("/design-preview/index.html", { method: "HEAD", cache: "no-store" })
      .then((r) => r.ok)
      .catch(() => false);
  }
  return installed;
}

export default function DesignPreviewFrame({
  templateId,
  overrides,
  screen,
  mode,
  state = "content",
  device = "standard",
  onScreen,
  title,
  className = "h-[720px]",
}: {
  templateId: string;
  overrides: DesignOverrides;
  screen: ScreenId;
  mode: PreviewMode;
  state?: PreviewState;
  device?: PreviewDevice;
  /** The preview moved to another screen (a tap inside it). */
  onScreen?: (screen: ScreenId) => void;
  title: string;
  className?: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const onScreenRef = useRef(onScreen);
  onScreenRef.current = onScreen;

  useEffect(() => {
    let live = true;
    previewInstalled().then((ok) => live && setAvailable(ok));
    return () => {
      live = false;
    };
  }, []);

  // The URL is the FIRST state only: changing it would reload the frame on
  // every keystroke in the colour field.
  const [src] = useState(() => {
    const q = new URLSearchParams({ t: templateId, screen, state, device });
    if (mode) q.set("mode", mode);
    if (overrides.primaryColor) q.set("primary", overrides.primaryColor);
    if (overrides.accentColor) q.set("accent", overrides.accentColor);
    if (overrides.appearance) q.set("appearance", overrides.appearance);
    if (overrides.density) q.set("density", overrides.density);
    return `${BASE}?${q.toString()}`;
  });

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const data = event.data as { source?: string; type?: string; screen?: ScreenId } | null;
      if (!data || data.source !== "design-preview") return;
      if (data.type === "ready") setReady(true);
      if (data.type === "screen" && data.screen) onScreenRef.current?.(data.screen);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const message = useMemo(
    () => ({ source: "design-preview-host", templateId, overrides, screen, mode, state, device }),
    [templateId, overrides, screen, mode, state, device],
  );

  useEffect(() => {
    if (!ready) return;
    frame.current?.contentWindow?.postMessage(message, window.location.origin);
  }, [ready, message]);

  if (available === false) {
    return (
      <div className={`${className} flex items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center`}>
        <div className="max-w-sm text-sm text-slate-600">
          <p className="font-medium text-slate-800">The live preview is not installed on this site.</p>
          <p className="mt-1">
            It is built from the mobile app. Run <code className="rounded bg-white px-1">npm run export:design-preview</code> in
            client-platform-app and redeploy. Everything else here works without it.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`${className} relative overflow-hidden rounded-2xl bg-gradient-to-b from-slate-100 to-slate-200`}>
      {!ready ? (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">Loading preview…</div>
      ) : null}
      {available ? (
        <iframe
          ref={frame}
          src={src}
          title={title}
          className={`h-full w-full border-0 transition-opacity ${ready ? "opacity-100" : "opacity-0"}`}
          // Same-origin static content; scripts are its own. No forms, popups
          // or navigating this page.
          sandbox="allow-scripts allow-same-origin"
          referrerPolicy="no-referrer"
        />
      ) : null}
    </div>
  );
}
