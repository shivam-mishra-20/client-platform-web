"use client";

/**
 * A template at a glance, for the gallery: its resolved palette, corners,
 * surfaces and navigation drawn as a tiny phone in plain HTML.
 *
 * Twenty live previews would be twenty copies of the app in one page. The
 * sketch costs nothing and still answers the gallery's question — what does
 * this one feel like — from the SAME resolved tokens the app paints with. The
 * real screens are one click away in the full preview.
 */

import React from "react";
import type { ResolvedDesign } from "@platform/client-core/dist/design";

function radius(c: { tl: number; tr: number; br: number; bl: number } | number[] | number, scale = 0.45): string {
  if (typeof c === "number") return `${Math.round(c * scale)}px`;
  if (Array.isArray(c)) return c.map((v) => `${Math.round(v * scale)}px`).join(" ");
  return [c.tl, c.tr, c.br, c.bl].map((v) => `${Math.round(v * scale)}px`).join(" ");
}

export default function TemplateSketch({ design }: { design: ResolvedDesign }) {
  const c = design.color;
  const card = radius(design.shape.card as never);
  const hero = radius(design.shape.hero as never);
  const border = design.surface.borderWidth ? `${Math.max(1, design.surface.borderWidth)}px solid ${c.border}` : "none";
  const heroFill =
    design.surface.style === "glass" || c.gradient.length > 1
      ? `linear-gradient(135deg, ${c.gradient.join(", ")})`
      : c.primary;
  const floatingNav = ["floating-pill", "floating-icons", "glass-dock", "segmented"].includes(design.layout.nav);

  return (
    <div
      aria-hidden
      className="relative mx-auto h-[210px] w-[120px] overflow-hidden rounded-[18px] border-[3px] border-slate-900 shadow-sm"
      style={{ background: c.canvas }}
    >
      <div className="px-2 pt-3">
        <div className="h-1.5 w-10 rounded-full" style={{ background: c.textSecondary, opacity: 0.6 }} />
        <div className="mt-1 h-2.5 w-16 rounded-full" style={{ background: c.text }} />
      </div>
      <div className="mx-2 mt-2 p-2" style={{ background: heroFill, borderRadius: hero }}>
        <div className="h-1.5 w-8 rounded-full" style={{ background: c.onPrimary, opacity: 0.7 }} />
        <div className="mt-1 h-2 w-14 rounded-full" style={{ background: c.onPrimary }} />
        <div className="mt-2 h-3 w-10 rounded-full" style={{ background: c.accent }} />
      </div>
      <div className="mx-2 mt-2 grid grid-cols-2 gap-1.5">
        {[0, 1].map((i) => (
          <div key={i} className="p-1.5" style={{ background: c.surface, border, borderRadius: card }}>
            <div className="h-3 w-3 rounded" style={{ background: c.subjects[i]?.bg ?? c.primarySoft }} />
            <div className="mt-1 h-1.5 w-8 rounded-full" style={{ background: c.text, opacity: 0.8 }} />
          </div>
        ))}
      </div>
      <div className="mx-2 mt-1.5 p-1.5" style={{ background: c.surface, border, borderRadius: card }}>
        <div className="flex items-center gap-1">
          <div className="h-2 w-2 rounded-full" style={{ background: c.success }} />
          <div className="h-1.5 w-12 rounded-full" style={{ background: c.textSecondary, opacity: 0.7 }} />
        </div>
      </div>
      <div
        className={`absolute flex items-center justify-around ${floatingNav ? "bottom-2 left-2 right-2 h-5 rounded-full" : "bottom-0 left-0 right-0 h-6"}`}
        style={{ background: c.nav }}
      >
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: i === 0 ? c.navIndicator : c.navText, opacity: i === 0 ? 1 : 0.6 }}
          />
        ))}
      </div>
    </div>
  );
}
