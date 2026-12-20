"use client";

import React, { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  canLaunchManually,
  type EcoNavModel,
  type LaunchAvailability,
  type VisibleApp,
} from "@/lib/eco-nav/model";
import { commitTenantSwitch } from "@/lib/eco-nav/touch-shell";
import { useAppSwitch, type AppSwitchResult } from "@/components/eco-nav/use-app-switch";
import { useLaunchTargets } from "@/components/eco-nav/use-launch-resolver";
import type { MembershipScope } from "@/lib/workspace-tenant";
import { SERVICE_DESK_HREF, SERVICE_DESK_LABEL } from "@/lib/work/service-desk";
import {
  roleDisplayLabel,
  switchableTenants,
  visibleWorkNav,
  workPageTitle,
  type StoreRef,
  type WorkNavItem,
} from "@/lib/work/workbench-shell";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  AppMarkSvg,
  ECO_APP_REGISTRY,
  IconChevDown,
  IconMenu,
  IconPlus,
  IconPrint,
  IconSearch,
  IconStore,
  IconTicket,
  IconToday,
  matchEcoAppMeta,
} from "./PnIcons";
import { CommandPalette } from "./CommandPalette";
import { WorkspaceAccountDrawer } from "./WorkspaceAccountDrawer";
import { NewActivityModal } from "./NewActivityModal";

export interface EcoNavShellBridge {
  model: EcoNavModel | null;
  nickname: string;
  onLogout?: () => void;
  onTenantChange?: (tenantId: string) => void;
  resolveLaunchTarget: LaunchAvailability;
  onSwitchApp: (appId: string, targetId: string) => Promise<AppSwitchResult>;
}

const EcoNavBridgeContext = createContext<EcoNavShellBridge | null>(null);

export function EcoNavShellProvider({
  value,
  children,
}: {
  value: EcoNavShellBridge;
  children: ReactNode;
}) {
  return <EcoNavBridgeContext.Provider value={value}>{children}</EcoNavBridgeContext.Provider>;
}

function useTouchEcoNav({
  tenantId,
}: {
  tenantId: string;
}): EcoNavShellBridge {
  const bridged = useContext(EcoNavBridgeContext);
  const [localModel, setLocalModel] = useState<EcoNavModel | null>(null);
  const resolveLocal = useLaunchTargets();
  const { switchApp } = useAppSwitch(tenantId);

  useEffect(() => {
    if (bridged) return;
    let alive = true;
    fetch("/api/eco-nav")
      .then(async (res) => {
        if (!res.ok) throw new Error("eco-nav");
        return (await res.json()) as EcoNavModel;
      })
      .then((next) => {
        if (alive) setLocalModel(next);
      })
      .catch(() => {
        if (alive) setLocalModel(null);
      });
    return () => {
      alive = false;
    };
  }, [bridged, tenantId]);

  if (bridged) return bridged;
  return {
    model: localModel,
    nickname: "商家",
    resolveLaunchTarget: resolveLocal,
    onSwitchApp: switchApp,
  };
}

function NavIcon({ href }: { href: string }) {
  if (href === "/") return <IconToday size={16} />;
  if (href === "/work/stores") return <IconStore size={16} />;
  return <IconTicket size={16} />;
}

function isTouchNavCurrent(path: string | null, href: string): boolean {
  if (!path) return false;
  if (href === "/") return path === "/";
  return path === href || path.startsWith(href + "/");
}

export function UnifiedTouchShell({
  tenantName = "",
  serviceDesk = false,
  role = "",
  tenantId = "",
  options,
  onSwitchTenant,
  primaryItemsOverride,
  secondaryItemsOverride,
  children,
}: {
  tenantName?: string;
  serviceDesk?: boolean;
  role?: string;
  tenantId?: string;
  options?: MembershipScope[];
  onSwitchTenant?: (tenantId: string) => void;
  primaryItemsOverride?: readonly WorkNavItem[];
  secondaryItemsOverride?: readonly WorkNavItem[];
  children: ReactNode;
}) {
  const path = usePathname();
  const bridge = useTouchEcoNav({ tenantId });

  const computedNav = visibleWorkNav({ role, serviceDesk });
  const primaryItems = primaryItemsOverride ?? computedNav.primary;
  const secondaryItems = secondaryItemsOverride ?? computedNav.secondary;
  const roleLabel = roleDisplayLabel(role);
  const tenantChoices = switchableTenants(options, tenantId);
  const currentTitle = workPageTitle(path, SERVICE_DESK_LABEL);
  const pengMeta = ECO_APP_REGISTRY[2];

  const [sideOpen, setSideOpen] = useState(false);
  const [appSwitchOpen, setAppSwitchOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [newActOpen, setNewActOpen] = useState(false);
  const [launchError, setLaunchError] = useState("");
  const [launchBusy, setLaunchBusy] = useState(false);
  const [stores, setStores] = useState<StoreRef[]>([]);
  const shellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSideOpen(false);
  }, [path]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    const onOpenNewAct = () => setNewActOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pn:open-new-activity", onOpenNewAct);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pn:open-new-activity", onOpenNewAct);
    };
  }, []);

  useEffect(() => {
    if (!newActOpen || stores.length > 0 || !tenantId) return;
    let alive = true;
    fetch("/api/stores", {
      headers: { "x-tenant-id": tenantId },
    })
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data: { items?: StoreRef[] }) => {
        if (alive && Array.isArray(data.items)) {
          setStores(data.items.filter((s) => s.status !== "disabled"));
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [newActOpen, stores.length, tenantId]);

  useEffect(() => {
    const el = shellRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (!el) return;
    el.inert = cmdOpen || drawerOpen || newActOpen;
  }, [cmdOpen, drawerOpen, newActOpen]);

  const handleLaunch = async (appId: string, targetId: string) => {
    setLaunchBusy(true);
    setLaunchError("");
    try {
      const res = await bridge.onSwitchApp(appId, targetId);
      if (!res.ok) {
        setLaunchError(res.message);
        return;
      }
      window.location.assign(res.launchUrl);
    } finally {
      setLaunchBusy(false);
    }
  };

  const navModel = bridge.model;
  const ecoApps: VisibleApp[] = navModel?.renderable ? navModel.apps : [];
  const canSwitchApp = Boolean(navModel?.capabilities.can_switch_app);
  const initialChar = (bridge.nickname || tenantName || "店").slice(0, 1).toUpperCase();

  const onStoresRoute = path === "/work/stores" || (path?.startsWith("/work/stores/") ?? false);
  const onServiceRoute = path === SERVICE_DESK_HREF || (path?.startsWith(SERVICE_DESK_HREF + "/") ?? false);

  return (
    <div className={`tk-page pn-shell${sideOpen ? " is-side-open" : ""}`}>
      <div ref={shellRef} className="pn-shell-fill">
        <div
          className="pn-side-scrim"
          role="presentation"
          onClick={() => setSideOpen(false)}
        />

        <aside className="pn-sidebar" aria-label="商家侧栏">
          <div className="pn-side-head">
            <Button
              type="button"
              variant="ghost"
              className="pn-brand-btn justify-start"
              aria-expanded={appSwitchOpen}
              aria-haspopup="menu"
              onClick={() => setAppSwitchOpen((v) => !v)}
            >
              <span className={`pn-app-mark ${pengMeta.markClass}`}>
                <AppMarkSvg glyph="peng" size={15} />
              </span>
              <span className="app-name">碰一碰</span>
              <span className="chev">
                <IconChevDown size={14} />
              </span>
            </Button>

            {appSwitchOpen ? (
              <div className="pn-app-switch" role="menu" aria-label="切换派诺生态应用">
                <div className="pn-app-switch-grid">
                  {ecoApps.length > 0
                    ? ecoApps.map((app) => {
                        const meta = matchEcoAppMeta(app.app_id, app.display_name) ?? pengMeta;
                        const isCurrent = app.state === "current";
                        const launchable =
                          canLaunchManually(app, canSwitchApp, bridge.resolveLaunchTarget) &&
                          Boolean(app.launch_target_id);
                        return (
                          <Button
                            key={app.app_id}
                            type="button"
                            variant="ghost"
                            role="menuitem"
                            data-testid={isCurrent ? "eco-current-app" : `eco-app-${app.app_id}`}
                            data-eco-app-state={app.state}
                            data-launch-target-id={app.launch_target_id ?? ""}
                            data-nav-intent="manual_switch"
                            data-creates-handoff="false"
                            aria-current={isCurrent ? "page" : undefined}
                            disabled={isCurrent ? false : !launchable || launchBusy}
                            className={`pn-app-switch-item h-auto justify-start${isCurrent ? " is-current" : ""}`}
                            onClick={() => {
                              if (isCurrent) {
                                setAppSwitchOpen(false);
                                return;
                              }
                              if (launchable && app.launch_target_id) {
                                setAppSwitchOpen(false);
                                void handleLaunch(app.app_id, app.launch_target_id);
                              }
                            }}
                          >
                            <span className={`pn-app-mark ${meta.markClass}`}>
                              <AppMarkSvg glyph={meta.glyph} size={14} />
                            </span>
                            <span className="pn-asw-text">
                              <span className="pn-asw-name">
                                {app.display_name}
                                {isCurrent ? <span className="pn-app-tag">当前</span> : null}
                              </span>
                              <span className="pn-asw-sub">
                                {isCurrent
                                  ? meta.desc
                                  : app.state === "entitlement_required"
                                    ? "需开通权益"
                                    : app.state === "temporarily_unavailable"
                                      ? "暂不可用"
                                      : meta.desc}
                              </span>
                            </span>
                          </Button>
                        );
                      })
                    : ECO_APP_REGISTRY.map((meta) => {
                        const isCurrent = meta.key === "touch";
                        return (
                          <Button
                            key={meta.key}
                            type="button"
                            variant="ghost"
                            role="menuitem"
                            disabled={!isCurrent}
                            className={`pn-app-switch-item h-auto justify-start${isCurrent ? " is-current" : ""}`}
                            onClick={() => isCurrent && setAppSwitchOpen(false)}
                          >
                            <span className={`pn-app-mark ${meta.markClass}`}>
                              <AppMarkSvg glyph={meta.glyph} size={14} />
                            </span>
                            <span className="pn-asw-text">
                              <span className="pn-asw-name">
                                {meta.name}
                                {isCurrent ? <span className="pn-app-tag">当前</span> : null}
                              </span>
                              <span className="pn-asw-sub">{isCurrent ? meta.desc : "未连接生态导航"}</span>
                            </span>
                            <span className="pn-asw-key">{meta.shortcut}</span>
                          </Button>
                        );
                      })}
                </div>
                {launchError ? (
                  <>
                    <div className="pn-app-switch-hr" />
                    <p className="pn-inline-err" role="alert" data-testid="eco-launch-error">
                      {launchError}
                    </p>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="pn-side-section-label">门店日常</div>
          <nav className="pn-side-nav" aria-label="商家主导航">
            {primaryItems.map((item) => {
              const current = isTouchNavCurrent(path, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  className={current ? "pn-nav-item is-active" : "pn-nav-item"}
                >
                  <NavIcon href={item.href} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="pn-side-foot">
            <Button
              type="button"
              variant="ghost"
              className="pn-account-btn h-auto justify-start"
              onClick={() => setDrawerOpen(true)}
            >
              <span className="pn-acc-avatar" aria-hidden="true">
                {initialChar}
              </span>
              <span className="pn-acc-info">
                <span className="pn-acc-name">{tenantName || "当前组织"}</span>
                <span className="pn-acc-sub">
                  {roleLabel ? `${roleLabel} · ` : ""}空间与账号
                </span>
              </span>
            </Button>
            <div className="pn-acc-usage" aria-hidden="true">
              <i className="pn-w-36" />
            </div>
          </div>
        </aside>

        <div className="pn-right-col">
          <header className="pn-topbar">
            <div className="pn-tb-left">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="pn-tb-menu"
                aria-label="打开菜单"
                onClick={() => setSideOpen((v) => !v)}
              >
                <IconMenu size={16} />
              </Button>
              <span className="pn-tb-title">{currentTitle}</span>
              <span className="pn-tb-sep" aria-hidden="true">
                /
              </span>
              <div className="pn-inline-select" data-section="work-context-bar">
                {tenantChoices.length > 1 && onSwitchTenant ? (
                  <label className="pn-inline-select" data-field="tenant-switcher">
                    <Select
                      value={tenantId}
                      onValueChange={(next) => {
                        if (next && next !== tenantId) onSwitchTenant(next);
                      }}
                    >
                      <SelectTrigger aria-label="切换当前组织" className="h-8 w-auto border-0 bg-transparent px-2 text-xs font-medium shadow-none">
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
                  </label>
                ) : (
                  <span className="pn-tb-sub">
                    {tenantName || "当前组织"}
                    {roleLabel ? ` · ${roleLabel}` : ""}
                  </span>
                )}
              </div>
            </div>

            <div className="pn-tb-right">
              <Button
                type="button"
                variant="outline"
                className="pn-search-pill"
                aria-label="快速跳转"
                onClick={() => setCmdOpen(true)}
              >
                <IconSearch size={14} />
                <span>搜索页面或能力</span>
                <kbd className="pn-kbd">⌘K</kbd>
              </Button>

              {onStoresRoute ? (
                <Button
                  type="button"
                  size="sm"
                  data-testid="topbar-publish-storefront"
                  onClick={() => window.dispatchEvent(new CustomEvent("pn:storefront-publish"))}
                >
                  发布到门店
                </Button>
              ) : onServiceRoute ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="topbar-print-cards"
                  onClick={() => window.dispatchEvent(new CustomEvent("pn:open-print-cards"))}
                >
                  <IconPrint size={14} />
                  <span>打印台卡</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  data-testid="topbar-new-activity"
                  onClick={() => setNewActOpen(true)}
                >
                  <IconPlus size={14} />
                  <span>新活动</span>
                </Button>
              )}
            </div>
          </header>

          <div className="pn-viewport">{children}</div>
        </div>
      </div>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        primaryNav={primaryItems}
        secondaryNav={secondaryItems}
        onNewActivity={() => setNewActOpen(true)}
        ecoApps={ecoApps}
        canSwitchApp={canSwitchApp}
        resolveLaunchTarget={bridge.resolveLaunchTarget}
        onLaunchApp={(appId, targetId) => void handleLaunch(appId, targetId)}
      />

      <WorkspaceAccountDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        nickname={bridge.nickname}
        tenantName={tenantName}
        role={role}
        tenantId={tenantId}
        tenantChoices={tenantChoices}
        onSwitchTenant={(next) => {
          if (navModel?.provenance) {
            const committed = commitTenantSwitch(navModel.provenance, next);
            if (committed && onSwitchTenant) {
              onSwitchTenant(committed);
              return;
            }
          }
          onSwitchTenant?.(next);
        }}
        onLogout={bridge.onLogout}
        navModel={navModel}
        secondaryNav={secondaryItems}
      />

      <NewActivityModal
        open={newActOpen}
        onClose={() => setNewActOpen(false)}
        stores={stores}
      />
    </div>
  );
}
