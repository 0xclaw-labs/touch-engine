"use client";

import React from "react";

export interface AppSwitchMeta {
  key: string;
  shortcut: string;
  name: string;
  desc: string;
  markClass: string;
  glyph: "dazi" | "goboost" | "peng" | "leads" | "guanlan";
}

// 对齐 painuo-unified-design-v2.html 的 5 应用切换目录（零硬编码 style/hex，色彩收口于 painuo-v2.css）
export const ECO_APP_REGISTRY: readonly AppSwitchMeta[] = [
  {
    key: "dazi",
    shortcut: "⌘1",
    name: "随身搭子",
    desc: "发一句话，替你对接到位",
    markClass: "pn-mark-dazi",
    glyph: "dazi",
  },
  {
    key: "goboost",
    shortcut: "⌘2",
    name: "GoBoost",
    desc: "AI 视频创作工作流",
    markClass: "pn-mark-goboost",
    glyph: "goboost",
  },
  {
    key: "touch",
    shortcut: "⌘3",
    name: "碰一碰",
    desc: "门店一碰即得与核销台",
    markClass: "pn-mark-peng",
    glyph: "peng",
  },
  {
    key: "leads-engine",
    shortcut: "⌘4",
    name: "数海获客",
    desc: "线索收件箱与商机推进",
    markClass: "pn-mark-leads",
    glyph: "leads",
  },
  {
    key: "guanlan",
    shortcut: "⌘5",
    name: "数海观澜",
    desc: "设计交付与验收接单",
    markClass: "pn-mark-guanlan",
    glyph: "guanlan",
  },
] as const;

export function matchEcoAppMeta(appId: string, displayName?: string): AppSwitchMeta | undefined {
  const id = appId.toLowerCase();
  const label = (displayName ?? "").toLowerCase();
  if (id.includes("touch") || id.includes("peng") || label.includes("碰")) return ECO_APP_REGISTRY[2];
  if (id.includes("lead") || label.includes("获客")) return ECO_APP_REGISTRY[3];
  if (id.includes("goboost") || id.includes("boost") || label.includes("video")) return ECO_APP_REGISTRY[1];
  if (id.includes("guanlan") || id.includes("order") || label.includes("观澜")) return ECO_APP_REGISTRY[4];
  if (id.includes("dazi") || id.includes("companion") || label.includes("搭子")) return ECO_APP_REGISTRY[0];
  return undefined;
}

export function AppMarkSvg({
  glyph,
  size = 16,
}: {
  glyph: AppSwitchMeta["glyph"];
  size?: number;
}) {
  if (glyph === "dazi") {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 17V7h7a4 4 0 0 1 0 8H9v2" />
        <circle cx="17.5" cy="17.5" r="2" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (glyph === "goboost") {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polygon points="8,6 19,12 8,18" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (glyph === "peng") {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true">
        <path d="M6 12a6 6 0 0 1 6-6" />
        <path d="M9.5 12a2.5 2.5 0 0 1 2.5-2.5" />
        <circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none" />
        <path d="M18 12a6 6 0 0 1-6 6" />
        <path d="M14.5 12a2.5 2.5 0 0 1-2.5 2.5" />
      </svg>
    );
  }
  if (glyph === "leads") {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="7.5" />
        <polygon points="10,14 11.4,10.4 15,9 13.6,12.6" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <path d="M9 12h6M12 9v6" />
    </svg>
  );
}

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.65,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function IconToday({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

export function IconStore({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <path d="M4 10V19a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9" />
      <path d="M3 10l2-5h14l2 5" />
      <path d="M3 10a2.5 2.5 0 0 0 4.5 1.5A2.5 2.5 0 0 0 12 10a2.5 2.5 0 0 0 4.5 1.5A2.5 2.5 0 0 0 21 10" />
    </svg>
  );
}

export function IconTicket({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2.2a2 2 0 0 0 0 3.6V16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2.2a2 2 0 0 0 0-3.6Z" />
      <path d="M10 9v6M14 9v6" />
    </svg>
  );
}

export function IconSearch({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function IconChevDown({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function IconPlus({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconPrint({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <path d="M7 8V4h10v4" />
      <rect x="4" y="8" width="16" height="8" rx="2" />
      <path d="M7 14h10v6H7z" />
    </svg>
  );
}

export function IconQR({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <path d="M14 14h3v3h-3zM17 17h3v3M14 20h3" />
    </svg>
  );
}

export function IconCopy({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function IconWifi({ size = 15 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <path d="M4.5 9.5a12 12 0 0 1 15 0" />
      <path d="M7.5 13a7.5 7.5 0 0 1 9 0" />
      <path d="M10.5 16.5a3 3 0 0 1 3 0" />
      <circle cx="12" cy="19.5" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconCheck({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <path d="m5 12.5 4.2 4.2L19 7" />
    </svg>
  );
}

export function IconMenu({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

export function IconX({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function IconUser({ size = 15 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <circle cx="12" cy="8" r="4" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </svg>
  );
}

export function IconArrowUpRight({ size = 13 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...STROKE}>
      <path d="M7 17 17 7M9 7h8v8" />
    </svg>
  );
}
