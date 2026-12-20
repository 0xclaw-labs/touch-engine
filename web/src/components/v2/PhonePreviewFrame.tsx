"use client";

import React from "react";

export type HeroArtKind = "tea" | "cake" | "coffee";
export type StoreTemplateKind = "paper" | "dark" | "sun";

export function HeroArtworkSVG({
  art = "tea",
  className = "",
}: {
  art?: HeroArtKind;
  className?: string;
}) {
  const safeArt: HeroArtKind = art === "cake" || art === "coffee" ? art : "tea";
  return (
    <svg
      viewBox="0 0 320 200"
      aria-hidden="true"
      className={`pn-art-svg pn-art-${safeArt} ${className}`.trim()}
      preserveAspectRatio="xMidYMid slice"
    >
      <rect x="0" y="0" width="320" height="200" className="pn-art-bg" />
      <circle cx="248" cy="54" r="38" className="pn-art-l1" />
      <path d="M0 154 C72 118 144 134 218 112 C264 98 296 108 320 124 L320 200 L0 200 Z" className="pn-art-l2" />
      {safeArt === "tea" ? (
        <>
          <rect x="116" y="72" width="88" height="62" rx="14" className="pn-art-l3" />
          <path d="M204 86 C222 86 226 112 204 118" fill="none" strokeWidth="7" className="pn-art-l3" />
          <ellipse cx="160" cy="72" rx="44" ry="8" className="pn-art-l4" />
        </>
      ) : safeArt === "cake" ? (
        <>
          <path d="M104 134 L216 134 L204 84 L116 84 Z" className="pn-art-l3" />
          <rect x="112" y="96" width="96" height="10" rx="5" className="pn-art-l4" />
          <circle cx="160" cy="74" r="10" className="pn-art-l4" />
        </>
      ) : (
        <>
          <rect x="122" y="68" width="76" height="70" rx="10" className="pn-art-l3" />
          <rect x="132" y="78" width="56" height="12" rx="6" className="pn-art-l4" />
          <circle cx="160" cy="108" r="11" className="pn-art-l1" />
        </>
      )}
    </svg>
  );
}

export function QrMatrixSVG({ seed, className = "" }: { seed: string; className?: string }) {
  const size = 9;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const cells: boolean[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const corner =
        (r < 3 && c < 3) || (r < 3 && c >= size - 3) || (r >= size - 3 && c < 3);
      if (corner) {
        const edge = r === 0 || c === 0 || r === 2 || c === 2 || r === size - 1 || c === size - 1 || r === size - 3 || c === size - 3;
        const center = (r === 1 && c === 1) || (r === 1 && c === size - 2) || (r === size - 2 && c === 1);
        cells.push(edge || center);
      } else {
        const bit = ((hash >>> ((r * size + c) % 24)) ^ (r * 7 + c * 13)) & 1;
        cells.push(bit === 1);
      }
    }
  }
  return (
    <svg viewBox="0 0 90 90" aria-hidden="true" className={`pn-qr-svg ${className}`.trim()}>
      {cells.map((on, idx) => {
        const x = (idx % size) * 10;
        const y = Math.floor(idx / size) * 10;
        return (
          <rect
            key={idx}
            x={x}
            y={y}
            width="8.8"
            height="8.8"
            rx="1.5"
            className={on ? "pn-qr-cell-on" : "pn-qr-cell-off"}
          />
        );
      })}
    </svg>
  );
}

export interface PhonePreviewModule {
  title: string;
  subtitle?: string;
}

export function PhonePreviewFrame({
  art = "tea",
  template = "paper",
  storeName,
  heroTitle,
  heroSubtitle,
  badgeText,
  disabledNotice,
  modules,
  ctaLabel,
  emptyHint,
}: {
  art?: HeroArtKind;
  template?: StoreTemplateKind;
  storeName: string;
  heroTitle: string;
  heroSubtitle: string;
  badgeText: string;
  disabledNotice?: string;
  modules: PhonePreviewModule[];
  ctaLabel?: string;
  emptyHint?: string;
}) {
  const tplClass = template === "dark" ? "tpl-dark" : template === "sun" ? "tpl-sun" : "";
  return (
    <div className={`pn-phone ${tplClass}`.trim()} data-state="preview">
      <div className="pn-phone-screen-wrap">
        <div className="pn-phone-screen">
          <div className="pn-phone-hero">
            <HeroArtworkSVG art={art} />
            <div className="pn-phone-hero-shade" />
          </div>
          <div className="pn-phone-sheet">
            <div className="pn-phone-brand">{storeName || "本店门店"}</div>
            <div className="pn-phone-title">{heroTitle || storeName || "欢迎光临"}</div>
            <div className="pn-phone-sub">{heroSubtitle || "到店碰一碰，立享门店服务与福利"}</div>
            <p className="pn-chip pn-chip-plain mt-2 w-fit" data-state="preview-badge">
              {badgeText}
            </p>
            {disabledNotice ? <p className="pn-inline-err mt-2">{disabledNotice}</p> : null}
            {ctaLabel ? <div className="pn-phone-cta">{ctaLabel}</div> : null}
            <div className="pn-phone-modules">
              {modules.length === 0 ? (
                <p className="pn-state-text py-3 text-center" data-state="empty">
                  {emptyHint || "还没有可显示的栏目。"}
                </p>
              ) : (
                modules.map((mod, idx) => (
                  <div key={`${mod.title}-${idx}`} className="pn-phone-mod">
                    <div className="pn-pm-ico">{idx + 1}</div>
                    <div className="pn-pm-txt">
                      <b>{mod.title}</b>
                      <span>{mod.subtitle || "点击办理"}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
