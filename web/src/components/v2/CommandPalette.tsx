"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { canLaunchManually, type LaunchAvailability, type VisibleApp } from "@/lib/eco-nav/model";
import type { WorkNavItem } from "@/lib/work/workbench-shell";
import { Button } from "@/components/ui/button";
import { IconPlus, IconSearch, IconStore, IconTicket, IconToday, IconUser } from "./PnIcons";

export interface CommandItem {
  id: string;
  group: string;
  label: string;
  right: string;
  href?: string;
  keywords?: string;
  disabled?: boolean;
  onSelect?: () => void;
}

export function CommandPalette({
  open,
  onClose,
  primaryNav,
  secondaryNav,
  onNewActivity,
  ecoApps,
  canSwitchApp,
  resolveLaunchTarget,
  onLaunchApp,
}: {
  open: boolean;
  onClose: () => void;
  primaryNav: readonly WorkNavItem[];
  secondaryNav: readonly WorkNavItem[];
  onNewActivity: () => void;
  ecoApps: VisibleApp[];
  canSwitchApp: boolean;
  resolveLaunchTarget: LaunchAvailability;
  onLaunchApp?: (appId: string, targetId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIdx(0);
    inputRef.current?.focus();
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const out: CommandItem[] = [];
    for (const item of primaryNav) {
      out.push({
        id: `nav-${item.href}`,
        group: "主页面",
        label: item.label,
        right: item.href,
        href: item.href,
        keywords: `${item.label} ${item.href}`,
      });
    }
    out.push({
      id: "act-new-activity",
      group: "快捷操作",
      label: "创建一场碰一碰活动",
      right: "弹窗",
      keywords: "新活动 创建 促销",
      onSelect: () => {
        onClose();
        onNewActivity();
      },
    });
    for (const item of secondaryNav) {
      out.push({
        id: `sec-${item.href}`,
        group: "全部模块",
        label: item.label,
        right: item.href,
        href: item.href,
        keywords: `${item.label} ${item.href}`,
      });
    }
    for (const app of ecoApps) {
      if (app.state === "current") continue;
      const launchable = canLaunchManually(app, canSwitchApp, resolveLaunchTarget) && Boolean(app.launch_target_id) && Boolean(onLaunchApp);
      out.push({
        id: `app-${app.app_id}`,
        group: "切换产品",
        label: app.display_name,
        right: launchable ? "前往" : app.state === "entitlement_required" ? "需开通权益" : "暂不可用",
        disabled: !launchable,
        keywords: `${app.display_name} ${app.app_id}`,
        onSelect: () => {
          if (!launchable || !app.launch_target_id || !onLaunchApp) return;
          onClose();
          onLaunchApp(app.app_id, app.launch_target_id);
        },
      });
    }
    return out;
  }, [canSwitchApp, ecoApps, onClose, onLaunchApp, onNewActivity, primaryNav, resolveLaunchTarget, secondaryNav]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.keywords ?? "").toLowerCase().includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const grouped: Array<{ group: string; entries: Array<{ item: CommandItem; idx: number }> }> = [];
  const seenGroup = new Map<string, number>();
  filtered.forEach((item, idx) => {
    const gIdx = seenGroup.get(item.group);
    if (gIdx === undefined) {
      seenGroup.set(item.group, grouped.length);
      grouped.push({ group: item.group, entries: [{ item, idx }] });
    } else {
      grouped[gIdx].entries.push({ item, idx });
    }
  });

  const triggerItem = (item: CommandItem) => {
    if (item.disabled) return;
    if (item.href) {
      const anchor = linkRefs.current[item.id];
      if (anchor) {
        anchor.click();
        return;
      }
      onClose();
      return;
    }
    item.onSelect?.();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIdx((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIdx((prev) => (filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const target = filtered[activeIdx];
      if (target) triggerItem(target);
    }
  };

  return (
    <div
      className="pn-cmd-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="pn-cmd-box"
        role="dialog"
        aria-modal="true"
        aria-label="全局命令面板"
        onKeyDown={handleKeyDown}
      >
        <div className="pn-cmd-head">
          <IconSearch size={16} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索页面、门店能力或切换应用…"
            aria-label="搜索命令或页面"
          />
          <kbd className="pn-kbd">ESC</kbd>
        </div>
        <div className="pn-cmd-list">
          {grouped.length === 0 ? (
            <div className="pn-cmd-empty">没有找到匹配页面或操作。</div>
          ) : (
            grouped.map((sec) => (
              <div key={sec.group}>
                <div className="pn-cmd-group-label">{sec.group}</div>
                {sec.entries.map(({ item, idx }) => {
                  const icon = item.id.includes("new-activity") ? (
                    <IconPlus size={14} />
                  ) : item.href === "/" ? (
                    <IconToday size={14} />
                  ) : item.href === "/work/stores" ? (
                    <IconStore size={14} />
                  ) : item.href === "/work/service" ? (
                    <IconTicket size={14} />
                  ) : (
                    <IconUser size={14} />
                  );
                  if (item.href) {
                    return (
                      <Link
                        key={item.id}
                        ref={(el) => {
                          linkRefs.current[item.id] = el;
                        }}
                        href={item.href}
                        className={`pn-cmd-item${idx === activeIdx ? " is-active" : ""}`}
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={onClose}
                      >
                        {icon}
                        <span className="cmd-label">{item.label}</span>
                        <span className="cmd-right">{item.right}</span>
                      </Link>
                    );
                  }
                  return (
                    <Button
                      key={item.id}
                      type="button"
                      variant="ghost"
                      disabled={item.disabled}
                      className={`pn-cmd-item justify-start${idx === activeIdx ? " is-active" : ""}`}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => triggerItem(item)}
                    >
                      {icon}
                      <span className="cmd-label">{item.label}</span>
                      <span className="cmd-right">{item.right}</span>
                    </Button>
                  );
                })}
              </div>
            ))
          )}
        </div>
        <div className="pn-cmd-foot">
          <span>↑↓ 移动</span>
          <span>Enter 打开</span>
          <span>Esc 关闭</span>
        </div>
      </div>
    </div>
  );
}
