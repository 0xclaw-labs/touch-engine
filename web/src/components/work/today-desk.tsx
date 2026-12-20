"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MerchantGate, useSession } from "@/components/work/merchant-session";
import { WorkFrame } from "@/components/work/work-frame";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { HeroArtworkSVG, QrMatrixSVG, type HeroArtKind } from "@/components/v2/PhonePreviewFrame";
import { PrintCardsDialog, type PrintableTouchpoint } from "@/components/v2/PrintCardsDialog";
import { serviceDeskEntryVisible, SERVICE_DESK_HREF, SERVICE_DESK_LABEL } from "@/lib/work/service-desk";
import {
  buildTodaySummaryView,
  todayObligations,
  type OperationsSummary,
} from "@/lib/work/today-obligations";
import {
  canViewDiagnostics,
  isCurrentTenantPayload,
  resolveStoreEntry,
  roleDisplayLabel,
  storeWorkspaceEntryHref,
  type StoreRef,
} from "@/lib/work/workbench-shell";
import { surfaceLabel, type TodayItem } from "@/lib/product-finish";

export function TodayDesk() {
  return (
    <MerchantGate>
      <TodayHost />
    </MerchantGate>
  );
}

function TodayHost() {
  const session = useSession();
  return <TodayBody key={session.tenantId} />;
}

interface OpsFetchState {
  loading: boolean;
  ok: boolean;
  status: number | null;
  data: OperationsSummary | null;
  errorCode: string;
}

interface StoresFetchState {
  loading: boolean;
  ok: boolean;
  status: number | null;
  items: StoreRef[];
}

interface TodayCampaignRow {
  campaign: {
    id: string;
    title: string;
    public_content?: string;
    status: "draft" | "active" | "paused" | "ended";
    starts_at?: string;
    ends_at?: string;
    store_id?: string;
  };
  participations_total: number;
  issued_total: number;
  redeemed_total: number;
  today_issued: number;
  today_redeemed: number;
}

interface TodayTouchpointRow extends PrintableTouchpoint {
  status: string;
  target_type?: string;
  store_code?: string;
  today_hits: number;
  bars_7d: number[];
}

interface StoreOverviewDoc {
  storefront_revision?: number;
  metrics?: {
    touches_today: number;
    touch_hits_today: number;
    participations_today: number;
    coupons_issued_today: number;
    coupons_redeemed_today: number;
    pending_confirm: number;
  };
  campaigns?: TodayCampaignRow[];
  touchpoints?: TodayTouchpointRow[];
}

function progressWidthClass(issued: number, participated: number): string {
  if (participated <= 0) return "pn-w-10";
  const pct = Math.min(100, Math.max(10, Math.round((issued / participated) * 10) * 10));
  return `pn-w-${pct}`;
}

function barHeightClass(val: number, maxVal: number): string {
  if (val <= 0 || maxVal <= 0) return "h-1";
  const step = Math.min(7, Math.max(1, Math.round((val / maxVal) * 7)));
  return `h-${step}`;
}

function campaignArtKind(index: number): HeroArtKind {
  return index % 3 === 1 ? "cake" : index % 3 === 2 ? "coffee" : "tea";
}

function campaignStatusFace(status: string): { text: string; chipClass: string } {
  if (status === "active") return { text: "进行中", chipClass: "pn-chip pn-chip-ok" };
  if (status === "paused") return { text: "已暂停", chipClass: "pn-chip pn-chip-amber" };
  if (status === "ended") return { text: "已结束", chipClass: "pn-chip pn-chip-plain" };
  return { text: "草稿", chipClass: "pn-chip pn-chip-slate" };
}

function TodayBody() {
  const session = useSession();
  const desk = serviceDeskEntryVisible(session.features, session.role);
  const diagnosticsAllowed = canViewDiagnostics(session.role);
  const [opsState, setOpsState] = useState<OpsFetchState>({
    loading: true,
    ok: false,
    status: null,
    data: null,
    errorCode: "",
  });
  const [storesState, setStoresState] = useState<StoresFetchState>({
    loading: true,
    ok: false,
    status: null,
    items: [],
  });
  const [pickedStoreId, setPickedStoreId] = useState("");
  const [overview, setOverview] = useState<StoreOverviewDoc | null>(null);
  const [overviewError, setOverviewError] = useState("");
  const [togglingCampId, setTogglingCampId] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [printOpen, setPrintOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const onCampaignCreated = () => setAttempt((x) => x + 1);
    window.addEventListener("pn:campaign-created", onCampaignCreated);
    return () => window.removeEventListener("pn:campaign-created", onCampaignCreated);
  }, []);

  useEffect(() => {
    const requestTenant = session.tenantId;
    let alive = true;
    setOpsState({ loading: true, ok: false, status: null, data: null, errorCode: "" });
    setStoresState({ loading: true, ok: false, status: null, items: [] });

    void Promise.allSettled([
      session.api("GET", "dashboard/operations-summary"),
      session.api("GET", "stores"),
    ]).then(([ops, stores]) => {
      if (!alive || !isCurrentTenantPayload(requestTenant, session.tenantId)) return;

      if (stores.status === "fulfilled" && stores.value.ok && Array.isArray(stores.value.data.items)) {
        const validStores = (stores.value.data.items as unknown[]).filter(
          (row): row is StoreRef =>
            typeof row === "object" &&
            row !== null &&
            typeof (row as StoreRef).id === "string" &&
            (row as StoreRef).id !== "",
        );
        setStoresState({ loading: false, ok: true, status: stores.value.status, items: validStores });
        setPickedStoreId((prev) =>
          prev && validStores.some((s) => s.id === prev) ? prev : validStores[0]?.id ?? "",
        );
      } else {
        const status = stores.status === "fulfilled" ? stores.value.status : null;
        setStoresState({ loading: false, ok: false, status, items: [] });
        setPickedStoreId("");
      }

      if (ops.status === "fulfilled" && ops.value.ok) {
        setOpsState({
          loading: false,
          ok: true,
          status: ops.value.status,
          data: ops.value.data as OperationsSummary,
          errorCode: "",
        });
      } else {
        const status = ops.status === "fulfilled" ? ops.value.status : null;
        const errorCode =
          ops.status === "fulfilled" && typeof ops.value.data.error === "string" ? ops.value.data.error : "";
        setOpsState({ loading: false, ok: false, status, data: null, errorCode });
      }
    });

    return () => {
      alive = false;
    };
  }, [session, attempt]);

  const loadStoreOverview = useCallback(async (storeId: string, tenantId: string) => {
    if (!storeId) {
      setOverview(null);
      return;
    }
    const res = await session.api("GET", `stores/${encodeURIComponent(storeId)}/today-overview`).catch(() => null);
    if (!isCurrentTenantPayload(tenantId, session.tenantId)) return;
    if (res && res.ok) {
      setOverview(res.data as unknown as StoreOverviewDoc);
      setOverviewError("");
    } else {
      setOverview(null);
      setOverviewError("今日门店活动与台卡数据暂未读到。");
    }
  }, [session]);

  useEffect(() => {
    if (!pickedStoreId) {
      setOverview(null);
      return;
    }
    void loadStoreOverview(pickedStoreId, session.tenantId);
  }, [pickedStoreId, attempt, session.tenantId, loadStoreOverview]);

  const toggleCampaignStatus = async (row: TodayCampaignRow) => {
    const cur = row.campaign.status;
    if (cur !== "active" && cur !== "paused") return;
    const next = cur === "active" ? "paused" : "active";
    setTogglingCampId(row.campaign.id);
    try {
      const res = await session.api("POST", `campaigns/${encodeURIComponent(row.campaign.id)}/status`, {
        status: next,
      });
      if (res.ok && pickedStoreId) {
        await loadStoreOverview(pickedStoreId, session.tenantId);
      }
    } finally {
      setTogglingCampId("");
    }
  };

  const copyTouchpointUrl = async (tp: TodayTouchpointRow) => {
    const text = tp.url || tp.code;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(tp.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === tp.id ? "" : prev)), 2000);
    } catch {
      setCopiedId("");
    }
  };

  const summaryView = buildTodaySummaryView({
    loading: opsState.loading,
    ok: opsState.ok,
    status: opsState.status,
    data: opsState.data,
    errorCode: opsState.errorCode,
    storeLoadFailed: !storesState.loading && !storesState.ok,
  });

  const items = todayObligations(opsState.ok ? opsState.data : null, {
    serviceDesk: desk,
    owner: session.role === "org_owner",
  });

  const storeEntry = storesState.ok ? resolveStoreEntry(storesState.items, { returnOrigin: "/" }) : null;
  const activeStore = useMemo(
    () => storesState.items.find((s) => s.id === pickedStoreId) ?? storesState.items[0] ?? null,
    [storesState.items, pickedStoreId],
  );
  const campaigns = overview?.campaigns ?? [];
  const touchpoints = overview?.touchpoints ?? [];

  const metricTouches =
    overview?.metrics ? `${overview.metrics.touches_today}` : opsState.loading ? "…" : "暂未读到";
  const metricIssued =
    overview?.metrics
      ? `${overview.metrics.coupons_issued_today}`
      : summaryView.state === "ready" && summaryView.metrics[1]?.value !== null
        ? `${summaryView.metrics[1].value}`
        : opsState.loading
          ? "…"
          : "暂未读到";
  const metricRedeemed =
    overview?.metrics
      ? `${overview.metrics.coupons_redeemed_today}`
      : summaryView.state === "ready" && summaryView.metrics[2]?.value !== null
        ? `${summaryView.metrics[2].value}`
        : opsState.loading
          ? "…"
          : "暂未读到";

  return (
    <WorkFrame
      tenantName={session.tenantName || "当前组织"}
      role={session.role}
      tenantId={session.tenantId}
      options={session.options}
      onSwitchTenant={session.switchTenant}
      serviceDesk={desk}
    >
      <main>
        <div className="pn-scroll-inner">
          <div className="pn-page-hdr">
            <div>
              <h1 className="pn-page-title">今天 · {activeStore?.name || session.tenantName || "当前组织"}</h1>
              <p className="pn-page-sub">
                一眼看完门店今日碰触、进行中的活动与店内台卡状态；有待办会在这里直接提醒你办理。
              </p>
            </div>
            <div className="pn-row-actions">
              {storesState.items.length > 1 ? (
                <select
                  className="pn-field w-44"
                  aria-label="切换门店"
                  value={pickedStoreId}
                  onChange={(e) => setPickedStoreId(e.target.value)}
                >
                  {storesState.items.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name || "未命名门店"}
                    </option>
                  ))}
                </select>
              ) : null}
              <Button type="button" variant="outline" size="sm" onClick={() => setPrintOpen(true)}>
                打印台卡
              </Button>
              {desk ? (
                <Link className="pn-btn pn-btn-soft pn-btn-sm" href={`${SERVICE_DESK_HREF}?return=/`}>
                  打开{SERVICE_DESK_LABEL}
                </Link>
              ) : null}
            </div>
          </div>

          <section className="pn-metric-strip" aria-label="今日门店核心指标" data-section="today-kpis">
            <div className="pn-metric-cell">
              <span className="pn-metric-lbl">今日碰触</span>
              <span className="pn-metric-val num">{metricTouches}</span>
              <span className="pn-metric-delta num">
                {overview?.metrics ? `台卡扫码 ${overview.metrics.touch_hits_today} · 参与 ${overview.metrics.participations_today}` : summaryView.headline}
              </span>
            </div>
            <div className="pn-metric-cell">
              <span className="pn-metric-lbl">今日领券与发奖</span>
              <span className="pn-metric-val num">{metricIssued}</span>
              <span className="pn-metric-delta num">
                {overview?.metrics ? `待确认自报 ${overview.metrics.pending_confirm} 条` : "实发奖励事实（不含预留）"}
              </span>
            </div>
            <div className="pn-metric-cell">
              <span className="pn-metric-lbl">今日到店核销</span>
              <span className="pn-metric-val num">{metricRedeemed}</span>
              <span className="pn-metric-delta num">店员现场核对并核销完成</span>
            </div>
          </section>

          <section data-section="store-entry" aria-label="门店任务入口">
            {storesState.loading ? (
              <p className="pn-state-text" data-state="loading" data-store-entry-state="loading">
                {surfaceLabel("loading")}
              </p>
            ) : !storesState.ok ? (
              <div className="pn-card-subtle" data-state="error" data-store-entry-state="error" role="alert">
                <span>门店列表暂时没有读到。</span>
                <Button type="button" variant="outline" size="sm" data-action="retry" onClick={() => setAttempt((x) => x + 1)}>
                  重试门店列表
                </Button>{" "}
                仍可<Link href="/work/stores">打开门店管理</Link>。
              </div>
            ) : storeEntry?.mode === "empty" ? (
              <Card data-store-entry-state="empty">
                <CardContent className="tk-gap pt-5">
                  <p className="pn-state-text" data-state="empty">还没有门店。先登记第一家门店即可配置顾客页与店内台卡。</p>
                  <Link className="pn-btn pn-btn-primary pn-btn-sm w-fit" href="/work/stores">
                    登记第一家门店
                  </Link>
                </CardContent>
              </Card>
            ) : storeEntry?.mode === "auto_single" ? (
              <div className="pn-card-subtle flex flex-wrap items-center justify-between gap-3" data-store-entry-state="auto_single">
                <span className="text-sm text-[var(--ink-2)]">
                  当前门店：<strong>{storeEntry.store.name}</strong>
                </span>
                <div className="pn-row-actions">
                  <Link className="pn-btn pn-btn-outline pn-btn-sm" href={storeEntry.href}>
                    {storeEntry.label}
                  </Link>
                  <Link className="pn-btn pn-btn-ghost pn-btn-sm" href={storeEntry.channelsHref}>
                    配置门店服务
                  </Link>
                  <Link className="pn-btn pn-btn-ghost pn-btn-sm" href={storeEntry.entrancesHref}>
                    管理桌卡与二维码
                  </Link>
                </div>
              </div>
            ) : storeEntry?.mode === "multi_store" && activeStore ? (
              <div className="pn-card-subtle flex flex-wrap items-center justify-between gap-3" data-store-entry-state="multi_store">
                <span className="text-sm text-[var(--ink-2)]">
                  正在查看：<strong>{activeStore.name}</strong>
                </span>
                <div className="pn-row-actions">
                  <Link className="pn-btn pn-btn-outline pn-btn-sm" href={storeWorkspaceEntryHref(activeStore.id, { panel: "page", returnOrigin: "/" })}>
                    进入「{activeStore.name}」工作区
                  </Link>
                  <Link className="pn-btn pn-btn-ghost pn-btn-sm" href="/work/stores">
                    管理全部门店
                  </Link>
                </div>
              </div>
            ) : null}
          </section>

          <section aria-label="进行中活动" data-section="today-campaigns">
            <div className="pn-section-head">
              <h2>进行中活动</h2>
              <Link className="text-xs font-medium text-[var(--v2-accent)]" href="/work/campaigns">
                管理全部活动 →
              </Link>
            </div>
            {overviewError ? (
              <div className="pn-card-subtle flex items-center justify-between gap-3" data-state="error">
                <span className="text-sm text-[var(--signal)]">{overviewError}</span>
                <Button type="button" variant="outline" size="sm" data-action="retry" onClick={() => setAttempt((x) => x + 1)}>
                  重试
                </Button>
              </div>
            ) : campaigns.length === 0 ? (
              <div className="pn-card" data-state="empty">
                <p className="pn-state-text">当前门店暂无活动。点击右上角「+ 新活动」可快速发起门店抽奖或打卡礼。</p>
              </div>
            ) : (
              <div className="pn-act-list">
                {campaigns.map((row, idx) => {
                  const face = campaignStatusFace(row.campaign.status);
                  const canToggle = row.campaign.status === "active" || row.campaign.status === "paused";
                  return (
                    <div key={row.campaign.id} className="pn-act-row">
                      <div className="pn-act-thumb">
                        <HeroArtworkSVG art={campaignArtKind(idx)} />
                      </div>
                      <div className="pn-act-info">
                        <div className="pn-act-title-row">
                          <Link className="pn-act-title hover:underline" href={`/work/campaigns/${encodeURIComponent(row.campaign.id)}`}>
                            {row.campaign.title}
                          </Link>
                          <span className={face.chipClass}>{face.text}</span>
                        </div>
                        <div className="pn-act-sub num">
                          累计参与 {row.participations_total} · 发券 {row.issued_total} · 核销 {row.redeemed_total}
                          {row.today_issued > 0 ? ` · 今日发券 ${row.today_issued}` : ""}
                        </div>
                        <div className="pn-progress-track">
                          <i className={progressWidthClass(row.issued_total, row.participations_total)} />
                        </div>
                      </div>
                      <div className="pn-act-ops">
                        {canToggle ? (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={row.campaign.status === "active"}
                            aria-label={`切换活动「${row.campaign.title}」状态`}
                            className="pn-toggle"
                            disabled={togglingCampId === row.campaign.id}
                            onClick={() => void toggleCampaignStatus(row)}
                          />
                        ) : null}
                        <Link className="pn-btn pn-btn-outline pn-btn-xs" href={`/work/campaigns/${encodeURIComponent(row.campaign.id)}`}>
                          详情
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section aria-label="店内台卡" data-section="today-touchpoints">
            <div className="pn-section-head">
              <h2>店内台卡</h2>
              <Link className="text-xs font-medium text-[var(--v2-accent)]" href="/work/touchpoints">
                查看全部台卡与入库 →
              </Link>
            </div>
            {touchpoints.length === 0 ? (
              <div className="pn-card" data-state="empty">
                <p className="pn-state-text">这家门店还没有启用台卡。在「触点管理」启用后，桌面扫码热度会自动汇总到这里。</p>
              </div>
            ) : (
              <div className="pn-stand-grid">
                {touchpoints.map((tp) => {
                  const bars = Array.isArray(tp.bars_7d) && tp.bars_7d.length === 7 ? tp.bars_7d : [0, 0, 0, 0, 0, 0, 0];
                  const maxBar = Math.max(1, ...bars);
                  return (
                    <article key={tp.id} className="pn-stand-card" data-touchpoint-id={tp.id}>
                      <div className="pn-stand-top">
                        <div className="pn-stand-qr">
                          <QrMatrixSVG seed={tp.url || tp.code} />
                        </div>
                        <div className="pn-stand-meta">
                          <span className="pn-stand-name">{tp.label || tp.position || "门店台卡"}</span>
                          <span className="pn-stand-code">{tp.code}</span>
                        </div>
                        <span className={tp.status === "active" ? "pn-chip pn-chip-ok" : "pn-chip pn-chip-plain"}>
                          {tp.status === "active" ? "启用中" : "已停用"}
                        </span>
                      </div>
                      <div className="pn-stand-bars">
                        <span>近 7 天热度 · 今日 <strong className="num">{tp.today_hits}</strong></span>
                        <span className="pn-heat-bars" aria-hidden="true">
                          {bars.map((val, idx) => (
                            <i key={idx} className={`${barHeightClass(val, maxBar)}${idx === 6 ? " is-now" : ""}`} />
                          ))}
                        </span>
                      </div>
                      <details className="pn-stand-acc">
                        <summary>查看台卡入店链接</summary>
                        <div className="pn-stand-url-box">
                          <span className="pn-stand-url-txt">{tp.url || "服务端未配置公开域名，展示短码：" + tp.code}</span>
                          {tp.url ? (
                            <Button type="button" variant="outline" size="sm" onClick={() => void copyTouchpointUrl(tp)}>
                              {copiedId === tp.id ? "已复制链接" : "复制链接"}
                            </Button>
                          ) : null}
                        </div>
                      </details>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="pn-card" data-section="today-obligations" aria-label="需要办理">
            <div className="pn-section-head">
              <h2>需要办理</h2>
              <span className="text-xs text-[var(--ink-3)]">待确认与授权提醒</span>
            </div>
            {summaryView.state === "loading" ? (
              <p className="pn-state-text" data-state="loading" data-summary-state="loading">
                {surfaceLabel("loading")}
              </p>
            ) : null}

            {summaryView.state === "not_connected" ? (
              <p className="pn-state-text" data-summary-state="not_connected">
                {summaryView.headline}。{summaryView.detail} 仍可<Link href="/work/stores">进入门店工作区</Link>
                {desk ? (
                  <>
                    或<Link href={`${SERVICE_DESK_HREF}?return=/`}>{SERVICE_DESK_LABEL}</Link>
                  </>
                ) : null}
                。
              </p>
            ) : null}

            {summaryView.state === "partial_failure" && !opsState.ok ? (
              <p className="pn-inline-err" data-state="error" data-summary-state="partial_failure" role="alert">
                {summaryView.headline}，待处理数量和今日结果保持未知（不显示 0）。
                <Button type="button" variant="outline" size="sm" data-action="retry" onClick={() => setAttempt((x) => x + 1)}>
                  重试摘要
                </Button>{" "}
                仍可<Link href="/work/stores">进入门店工作区</Link>
                {desk ? (
                  <>
                    或<Link href={`${SERVICE_DESK_HREF}?return=/`}>{SERVICE_DESK_LABEL}</Link>
                  </>
                ) : null}
                。
              </p>
            ) : null}

            {opsState.ok ? (
              <>
                {summaryView.state === "partial_failure" ? (
                  <p className="pn-inline-err" data-summary-state="partial_failure" role="alert">
                    {summaryView.headline}。{summaryView.detail}
                    <Button type="button" variant="outline" size="sm" data-action="retry" onClick={() => setAttempt((x) => x + 1)}>
                      重试摘要
                    </Button>
                  </p>
                ) : null}
                {items.length === 0 ? (
                  <p className="pn-state-text" data-state="empty">
                    当前没有已知的待处理事项。正常暂停、结束或过期的活动，以及未选择的服务，都不会列为异常待办。
                  </p>
                ) : (
                  <div className="tk-stack">
                    {items.map((item: TodayItem) => (
                      <Card key={item.id} data-obligation-id={item.id}>
                        <CardContent className="tk-gap pt-4">
                          {item.object ? <p className="tk-kicker">{item.object}</p> : null}
                          <strong>{item.title}</strong>
                          <p className="tk-note">
                            {item.status} · {item.impact}
                          </p>
                          <Link className="pn-btn pn-btn-primary pn-btn-sm w-fit" href={item.href}>
                            {item.action}
                          </Link>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </>
            ) : null}
          </section>

          <Card className="pn-card" data-section="today-summary" data-summary-state={summaryView.state}>
            <CardContent className="tk-gap pt-4">
              <h2 className="text-sm font-semibold text-[var(--ink-1)]">今天的实际结果与口径说明</h2>
              {summaryView.state === "loading" || summaryView.state === "not_connected" || !opsState.ok ? (
                <p className="pn-state-text">{summaryView.detail}</p>
              ) : (
                <>
                  <p className="pn-state-text num">
                    {summaryView.metrics
                      .map((metric) =>
                        metric.state === "known" && metric.value !== null
                          ? `${metric.label} ${metric.value} ${metric.unit}`
                          : `${metric.label}暂未读到（不显示 0）`,
                      )
                      .join(" · ")}
                  </p>
                  <p className="pn-state-text">{summaryView.detail}</p>
                </>
              )}
              <Link className="text-xs font-medium text-[var(--v2-accent)]" href="/work/analytics">
                查看经营结果与统计方式 →
              </Link>
            </CardContent>
          </Card>

          {diagnosticsAllowed ? (
            <details className="pn-card-subtle" data-testid="authorized-diagnostics" data-section="authorized-diagnostics">
              <summary className="cursor-pointer text-xs font-medium text-[var(--ink-2)]">受权诊断（排障用）</summary>
              <p className="pn-state-text mt-2">
                当前身份：{roleDisplayLabel(session.role) || "未确认"} · 经营摘要状态：{summaryView.state}
                {summaryView.httpStatus !== null ? `（接口状态 ${summaryView.httpStatus}）` : ""}
                {summaryView.asOf ? ` · 统计截止 ${summaryView.asOf}` : ""}
              </p>
              {summaryView.missingFields.length > 0 ? (
                <p className="pn-state-text">未返回项：{summaryView.missingFields.join("、")}</p>
              ) : null}
            </details>
          ) : null}
        </div>
      </main>
      <PrintCardsDialog
        open={printOpen}
        onOpenChange={setPrintOpen}
        storeName={activeStore?.name || session.tenantName || "当前组织"}
        items={touchpoints}
      />
    </WorkFrame>
  );
}
