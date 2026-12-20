"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { billingBadgeText, type EcoNavModel } from "@/lib/eco-nav/model";
import type { MembershipScope } from "@/lib/workspace-tenant";
import { roleDisplayLabel, type WorkNavItem } from "@/lib/work/workbench-shell";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { IconX } from "./PnIcons";

type DrawerTab = "account" | "members" | "billing" | "connections";

const TABS: ReadonlyArray<{ id: DrawerTab; label: string }> = [
  { id: "account", label: "账号" },
  { id: "members", label: "成员与权限" },
  { id: "billing", label: "用量与账单" },
  { id: "connections", label: "全部模块" },
];

export function WorkspaceAccountDrawer({
  open,
  onClose,
  nickname,
  tenantName,
  role,
  tenantId,
  tenantChoices,
  onSwitchTenant,
  onLogout,
  navModel,
  secondaryNav,
}: {
  open: boolean;
  onClose: () => void;
  nickname: string;
  tenantName: string;
  role: string;
  tenantId: string;
  tenantChoices: MembershipScope[];
  onSwitchTenant?: (tenantId: string) => void;
  onLogout?: () => void;
  navModel: EcoNavModel | null;
  secondaryNav: readonly WorkNavItem[];
}) {
  const [tab, setTab] = useState<DrawerTab>("account");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const initialChar = (nickname || tenantName || "店").slice(0, 1).toUpperCase();
  const roleLabel = roleDisplayLabel(role) || navModel?.role_label || "门店成员";
  const billingLabel = navModel ? billingBadgeText(navModel) : "暂未读取";

  return (
    <div
      className="pn-scrim"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pn-drawer wide" role="dialog" aria-modal="true" aria-label="空间与账号">
        <div className="pn-drawer-head">
          <div className="pn-drawer-head-main">
            <div className="pn-drawer-avatar" aria-hidden="true">
              {initialChar}
            </div>
            <div className="pn-drawer-titles">
              <h3>{tenantName || "当前组织"}</h3>
              <p>
                {nickname || "商家"} · {roleLabel}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="关闭抽屉"
            onClick={onClose}
          >
            <IconX size={16} />
          </Button>
        </div>

        <div className="pn-tab-bar" role="tablist" aria-label="空间与账号分栏">
          {TABS.map((item) => (
            <Button
              key={item.id}
              type="button"
              variant="ghost"
              role="tab"
              aria-selected={tab === item.id}
              className={tab === item.id ? "is-on" : undefined}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </div>

        <div className="pn-drawer-body">
          {tab === "account" ? (
            <div className="pn-drawer-stack">
              <div className="pn-panel-box">
                <div className="pn-panel-row">
                  <div>
                    <div className="pn-panel-title">当前门店组织</div>
                    <div className="pn-panel-sub">切换组织后，页面门店列表、活动与核销记录同步刷新</div>
                  </div>
                  {tenantChoices.length > 0 && onSwitchTenant ? (
                    <Select
                      value={tenantId}
                      onValueChange={(value) => {
                        if (value && value !== tenantId) onSwitchTenant(value);
                      }}
                    >
                      <SelectTrigger aria-label="切换当前组织" className="w-[180px]">
                        <SelectValue placeholder={tenantName || "当前组织"} />
                      </SelectTrigger>
                      <SelectContent>
                        {tenantChoices.map((scope) => (
                          <SelectItem key={scope.tenant_id} value={scope.tenant_id}>
                            {scope.display_name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="pn-chip pn-chip-plain">{tenantName || "当前组织"}</span>
                  )}
                </div>
              </div>

              <div className="pn-panel-box">
                <div className="pn-panel-row">
                  <div>
                    <div className="pn-panel-title">账号会话</div>
                    <div className="pn-panel-sub">{nickname || "已登录成员"}</div>
                  </div>
                  {onLogout ? (
                    <Button type="button" variant="outline" size="sm" onClick={onLogout}>
                      退出登录
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {tab === "members" ? (
            <div className="pn-drawer-stack">
              <div className="pn-panel-box">
                <div className="pn-panel-row">
                  <div>
                    <div className="pn-panel-title">当前席位角色</div>
                    <div className="pn-panel-sub">{roleLabel}</div>
                  </div>
                  <span className="pn-chip pn-chip-accent">{roleLabel}</span>
                </div>
              </div>
              {secondaryNav.some((item) => item.href === "/work/settings") ? (
                <div className="pn-panel-box">
                  <div className="pn-panel-row">
                    <div>
                      <div className="pn-panel-title">团队、权限与代理协作</div>
                      <div className="pn-panel-sub">管理门店店员席位、代理委托与渠道授权</div>
                    </div>
                    <Link className="pn-btn pn-btn-outline pn-btn-sm" href="/work/settings" onClick={onClose}>
                      进入设置
                    </Link>
                  </div>
                </div>
              ) : null}
              {secondaryNav.some((item) => item.href === "/agency") ? (
                <div className="pn-panel-box">
                  <div className="pn-panel-row">
                    <div>
                      <div className="pn-panel-title">代理工作台</div>
                      <div className="pn-panel-sub">切换受托运营的商户与执行任务</div>
                    </div>
                    <Link className="pn-btn pn-btn-outline pn-btn-sm" href="/agency" onClick={onClose}>
                      打开代理台
                    </Link>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === "billing" ? (
            <div className="pn-drawer-stack">
              <div className="pn-panel-box">
                <div className="pn-panel-row">
                  <div>
                    <div className="pn-panel-title">账户额度状态</div>
                    <div className="pn-panel-sub">{billingLabel}</div>
                  </div>
                  {secondaryNav.some((item) => item.href === "/work/billing") ? (
                    <Link className="pn-btn pn-btn-primary pn-btn-sm" href="/work/billing" onClick={onClose}>
                      账单明细
                    </Link>
                  ) : null}
                </div>
              </div>
              <div className="pn-panel-box">
                <div className="pn-panel-row">
                  <div>
                    <div className="pn-panel-title">经营结果汇总</div>
                    <div className="pn-panel-sub">查看全店碰触、领券、留资与核销复盘报表</div>
                  </div>
                  <Link className="pn-btn pn-btn-outline pn-btn-sm" href="/work/analytics" onClick={onClose}>
                    经营结果
                  </Link>
                </div>
              </div>
            </div>
          ) : null}

          {tab === "connections" ? (
            <div className="pn-drawer-stack">
              <div className="pn-link-grid">
                {secondaryNav.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="pn-link-card"
                    onClick={onClose}
                  >
                    <span className="pn-link-title">{item.label}</span>
                    <span className="pn-link-path">{item.href}</span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
