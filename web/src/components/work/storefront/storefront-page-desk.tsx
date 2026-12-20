"use client";

// HUI-1676 M3 门店首页设置台（/work/stores/{id}/page 页面本体）。
//
// 纪律：
//   - 草稿持久化在服务端（storefront-draft），刷新/重登可恢复；本地未保存
//     修改有显式提示，保存/放弃两个动作明确分开；
//   - 行业模板只是段落骨架：只归组本店已配置且启用的动作实例，绝不虚构入口；
//   - 手机预览用真实预览数据面（GET storefront-preview，会话约束、白名单
//     同形投影），叠加明显预览标识；不另造假壳、不产生真实参与/发布/费用；
//   - 发布三闸在服务端单点：预检可发布 + 用户确认变更摘要 + 指纹回带；
//     前端 disabled 只是第一道 UX，不是授权；
//   - 逐动作预检失败只影响相关动作：一个动作缺配置不拖垮其他动作的 ready；
//   - 回滚仍受实时撤权否决：被拒时逐项给原因，不静默删项、不改写历史；
//   - 4593 模板 applied 回调缝：商家对分发的模板执行「应用模板」后，发布
//     成功即回调 PATCH /api/v1/template-assignments/{id}（status=applied,
//     applied_revision=发布版本, reason 必填）；回调失败如实提示不吞掉。

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useStoreWorkspace } from "@/components/work/store-workspace-context";
import { workspaceHref } from "@/lib/work/store-workspace";
import { failureText, useSession } from "@/components/work/merchant-session";
import { surfaceLabel } from "@/lib/product-finish";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  PhonePreviewFrame,
  type HeroArtKind,
  type StoreTemplateKind,
} from "@/components/v2/PhonePreviewFrame";
import {
  TEMPLATE_PRESETS,
  applyTemplate,
  buildPublishBody,
  buildRollbackBody,
  canPublish,
  draftSectionProblem,
  previewRows,
  publishFailureText,
  summaryLineCopy,
  verdictCopy,
  type DealOfferItem,
  type PreflightResult,
  type PreviewPayload,
  type RevisionsDoc,
  type StorefrontDraftDoc,
  type StorefrontPresentation,
  type StorefrontSection,
} from "@/lib/storefront-page";

interface ChannelsDoc {
  store_id: string;
  store_name: string;
  store_code: string;
  config_revision: number;
  items: {
    action_id: string;
    catalog_code: string;
    catalog_label?: string;
    label: string;
    enabled: boolean;
    order: number;
  }[];
}

interface TemplateAssignmentRow {
  id: string;
  store_id?: string;
  template_ref?: string;
  source_version?: string;
  status?: string;
}

const DEFAULT_PRESENTATION: Required<Omit<StorefrontPresentation, "modules">> = {
  hero_title: "",
  hero_subtitle: "",
  hero_art: "tea",
  template: "paper",
};

const TEMPLATE_OPTIONS: { id: StoreTemplateKind; name: string; desc: string; swClass: string }[] = [
  { id: "paper", name: "素纸清雅", desc: "温暖宣纸底", swClass: "sw-paper" },
  { id: "dark", name: "松烟夜色", desc: "质感深墨底", swClass: "sw-dark" },
  { id: "sun", name: "暖阳茶寮", desc: "温润杏金底", swClass: "sw-sun" },
];

const ART_OPTIONS: { id: HeroArtKind; label: string }[] = [
  { id: "tea", label: "清茗" },
  { id: "cake", label: "手作" },
  { id: "coffee", label: "手冲" },
];

export default function StorefrontPageDesk({ storeId: storeIdProp }: { storeId?: string } = {}) {
  const params = useParams<{ id: string }>();
  const storeId = storeIdProp ?? params?.id ?? "";
  const session = useSession();
  const workspace = useStoreWorkspace();
  const canEdit = session.role === "org_owner" || session.role === "staff" || session.role === "store_manager";
  const publishRegionRef = useRef<HTMLDivElement | null>(null);

  const [phase, setPhase] = useState<"loading" | "error" | "ready">("loading");
  const [loadError, setLoadError] = useState("");
  const [storeName, setStoreName] = useState("");
  const [storeCode, setStoreCode] = useState("");
  const [draft, setDraft] = useState<StorefrontDraftDoc | null>(null);
  const [sections, setSections] = useState<StorefrontSection[]>([]);
  const [presentation, setPresentation] = useState<StorefrontPresentation>(DEFAULT_PRESENTATION);
  const [channelItems, setChannelItems] = useState<ChannelsDoc["items"]>([]);
  const [offers, setOffers] = useState<DealOfferItem[]>([]);
  const [offersState, setOffersState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState("");
  const [saveError, setSaveError] = useState("");
  const [conflictSections, setConflictSections] = useState<StorefrontSection[] | null>(null);

  const [pre, setPre] = useState<PreflightResult | null>(null);
  const [preflighting, setPreflighting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [pendingApplied, setPendingApplied] = useState("");
  const [assignments, setAssignments] = useState<TemplateAssignmentRow[]>([]);
  const [assignmentsState, setAssignmentsState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [rollingBack, setRollingBack] = useState<number>(0);
  const [revisions, setRevisions] = useState<RevisionsDoc | null>(null);
  const [preview, setPreview] = useState<PreviewPayload | null>(null);
  const [previewSource, setPreviewSource] = useState<"draft" | "live">("draft");
  const [previewLoading, setPreviewLoading] = useState(false);

  const publishedRevision = draft?.published_revision ?? revisions?.published_revision ?? 0;
  const draftRevision = draft?.revision ?? 0;

  const loadDraft = useCallback(async () => {
    const res = await session.api("GET", `stores/${storeId}/storefront-draft`);
    if (!res.ok) {
      setLoadError(failureText(res.status, res.data));
      setPhase("error");
      return;
    }
    const data = res.data as unknown as StorefrontDraftDoc;
    setDraft(data);
    setSections(data.sections ?? []);
    setPresentation({
      hero_title: data.presentation?.hero_title ?? "",
      hero_subtitle: data.presentation?.hero_subtitle ?? "",
      hero_art: data.presentation?.hero_art ?? "tea",
      template: data.presentation?.template ?? "paper",
      modules: data.presentation?.modules,
    });
    setStoreCode(data.store_code ?? "");
    if (data.store_name) setStoreName(data.store_name);
    setDirty(false);
    setConfirmed(false);
    setPre(null);
    setPhase("ready");
    const services = await session.api("GET", `stores/${storeId}/services`);
    if (services.ok && typeof services.data.config_revision === "number" && services.data.config_revision !== (data.services_revision ?? 0)) {
      setDirty(true);
      setNotice("本店服务配置有更新。保存草稿会将这些服务一起纳入预览与发布，线上版本保持不变。");
    }
  }, [session, storeId]);

  const loadChannels = useCallback(async () => {
    const res = await session.api("GET", `stores/${storeId}/actions`);
    if (!res.ok) return;
    const data = res.data as unknown as ChannelsDoc;
    setChannelItems(Array.isArray(data.items) ? data.items : []);
    if (data.store_name) setStoreName(data.store_name);
  }, [session, storeId]);

  const loadOffers = useCallback(async () => {
    setOffersState("loading");
    const res = await session.api("GET", `stores/${storeId}/storefront/deal-offers`);
    if (res.ok) {
      const items = (res.data as unknown as { items?: DealOfferItem[] }).items ?? [];
      setOffers(items);
      setOffersState("ready");
      return;
    }
    setOffers([]);
    setOffersState("unavailable");
  }, [session, storeId]);

  const loadAssignments = useCallback(async () => {
    setAssignmentsState("loading");
    const res = await session.api("GET", `template-assignments?store_id=${encodeURIComponent(storeId)}`);
    if (res.ok) {
      const items = (res.data as unknown as { items?: TemplateAssignmentRow[] }).items ?? [];
      setAssignments(items.filter((row) => row.status === "distributed" || row.status === ""));
      setAssignmentsState("ready");
      return;
    }
    setAssignments([]);
    setAssignmentsState("unavailable");
  }, [session, storeId]);

  const loadRevisions = useCallback(async () => {
    const res = await session.api("GET", `stores/${storeId}/storefront/revisions`);
    if (res.ok) setRevisions(res.data as unknown as RevisionsDoc);
  }, [session, storeId]);

  const loadPreview = useCallback(async (forceHasRevision?: boolean) => {
    const targetHasVersion =
      Boolean(forceHasRevision) ||
      (previewSource === "live" ? publishedRevision > 0 : draftRevision > 0 || publishedRevision > 0);
    if (!targetHasVersion) {
      setPreview(null);
      setPreviewLoading(false);
      return;
    }
    setPreviewLoading(true);
    const suffix = previewSource === "live" && publishedRevision > 0 ? `?revision=${publishedRevision}` : "";
    const res = await session.api("GET", `stores/${storeId}/storefront-preview${suffix}`);
    setPreviewLoading(false);
    setPreview(res.ok ? (res.data as unknown as PreviewPayload) : null);
  }, [session, storeId, previewSource, draftRevision, publishedRevision]);

  useEffect(() => {
    if (!storeId) return;
    setPhase("loading");
    void (async () => {
      await loadDraft();
      await loadChannels();
      await loadOffers();
      await loadRevisions();
      await loadAssignments();
    })().catch(() => {
      setLoadError("没有读到，请重试");
      setPhase("error");
    });
  }, [storeId, loadDraft, loadChannels, loadOffers, loadRevisions, loadAssignments]);

  useEffect(() => {
    if (!storeId) return;
    void loadPreview().catch(() => setPreview(null));
  }, [storeId, loadPreview]);

  useEffect(() => {
    if (!workspace?.refresh) return;
    void loadChannels();
    void loadOffers();
    setDirty(true);
    setPre(null);
    setConfirmed(false);
  }, [workspace?.refresh, loadChannels, loadOffers]);

  function patchSections(next: StorefrontSection[]) {
    setSections(next);
    setDirty(true);
    setConfirmed(false);
    setPre(null);
  }

  function patchPresentation(patch: Partial<StorefrontPresentation>) {
    setPresentation((prev) => ({ ...prev, ...patch }));
    setDirty(true);
    setConfirmed(false);
    setPre(null);
  }

  const runPreflight = useCallback(async () => {
    setPreflighting(true);
    const res = await session.api("POST", `stores/${storeId}/storefront/preflight`, {});
    setPreflighting(false);
    if (!res.ok) {
      setSaveError(failureText(res.status, res.data));
      return;
    }
    const data = res.data as unknown as PreflightResult;
    setPre(data);
    setConfirmed(false);
    setNotice("");
  }, [session, storeId]);

  const saveDraft = useCallback(async () => {
    const problem = draftSectionProblem(sections);
    if (problem) {
      setSaveError(problem);
      return;
    }
    const body = {
      expected_revision: draftRevision,
      sections,
      offer_refs: collectOfferRefs(sections),
      campaign_refs: draft?.campaign_refs ?? [],
      brand_ref: draft?.brand_ref ?? "",
      presentation,
    };
    const res = await session.api("PUT", `stores/${storeId}/storefront-draft`, body);
    if (!res.ok) {
      if (res.status === 409) {
        setConflictSections(sections);
        setSaveError("草稿刚被别人保存过。你刚才的修改已保留，先重新读取最新草稿，再恢复核对。");
        return;
      }
      setSaveError(failureText(res.status, res.data));
      return;
    }
    const data = res.data as unknown as StorefrontDraftDoc;
    setDraft(data);
    setSections(data.sections ?? []);
    if (data.presentation) setPresentation(data.presentation);
    setDirty(false);
    setSaveError("");
    setNotice(`草稿已保存(第 ${data.revision} 版)。线上还是第 ${data.published_revision} 版,发布前顾客看不到修改。`);
    await loadPreview(data.revision > 0 || data.published_revision > 0);
    await runPreflight();
  }, [sections, draftRevision, draft, presentation, session, storeId, loadPreview, runPreflight]);

  // 4593 接线缝:模板应用闭环——发布成功后回调 PATCH applied。失败如实提示不阻塞发布本身的结果。
  const notifyTemplateApplied = useCallback(
    async (assignmentId: string, revision: number) => {
      const res = await session.api("PATCH", `template-assignments/${assignmentId}`, {
        status: "applied",
        applied_revision: String(revision),
        reason: "门店首页应用模板并发布",
      });
      if (!res.ok) {
        setNotice((prev) => `${prev}(模板分发状态回写没有完成:该分发可能已被取消或已处理,可到「设置→模板下发」查看。)`);
      }
    },
    [session],
  );

  const publish = useCallback(async () => {
    if (!pre || !canPublish(pre, confirmed, pre.summary_fingerprint)) return;
    setPublishing(true);
    const res = await session.api(
      "POST",
      `stores/${storeId}/storefront/publish`,
      buildPublishBody(pre.draft_revision, pre.published_revision, pre.summary_fingerprint),
    );
    setPublishing(false);
    if (!res.ok) {
      setSaveError(publishFailureText(res.status, res.data));
      return;
    }
    const data = res.data as unknown as { published_revision?: number; result?: { revision?: number } };
    setConfirmed(false);
    setPre(null);
    setSaveError("");
    const rev = data.result?.revision ?? data.published_revision ?? 0;
    setNotice(`发布完成,门店首页线上版本是第 ${rev} 版。顾客现在看到的就是这一版。`);
    if (pendingApplied !== "") {
      await notifyTemplateApplied(pendingApplied, rev);
      setPendingApplied("");
    }
    await loadDraft();
    await loadRevisions();
    await loadPreview(rev > 0);
  }, [pre, confirmed, session, storeId, pendingApplied, notifyTemplateApplied, loadDraft, loadRevisions, loadPreview]);

  const publishedRows = useMemo(
    () => (revisions?.items ?? []).filter((item) => item.status === "published"),
    [revisions],
  );
  const readyCount = (pre?.actions ?? []).filter((v) => v.state === "ready").length;
  const blockedCount = (pre?.actions ?? []).filter((v) => v.state !== "ready").length;
  const publishAllowed = canPublish(pre, confirmed, pre?.summary_fingerprint ?? "");

  useEffect(() => {
    const onTopPublish = () => {
      if (publishAllowed) {
        void publish();
        return;
      }
      if (dirty) {
        void saveDraft();
      } else if (!pre) {
        void runPreflight();
      }
      publishRegionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    window.addEventListener("pn:storefront-publish", onTopPublish);
    return () => window.removeEventListener("pn:storefront-publish", onTopPublish);
  }, [publishAllowed, publish, dirty, saveDraft, pre, runPreflight]);

  async function rollback(target: number) {
    setRollingBack(target);
    const res = await session.api(
      "POST",
      `stores/${storeId}/storefront/rollback`,
      buildRollbackBody(target, publishedRevision),
    );
    setRollingBack(0);
    if (!res.ok) {
      setSaveError(publishFailureText(res.status, res.data));
      return;
    }
    setSaveError("");
    setNotice(`已回滚到第 ${target} 版。已撤销的动作不会被恢复,顾客页面现在显示这一版。`);
    await loadDraft();
    await loadRevisions();
    if (previewSource === "live") await loadPreview();
  }

  function applyPreset(presetId: string) {
    const preset = TEMPLATE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const { sections: next, skipped } = applyTemplate(preset, channelItems, offersState === "ready" ? offers : []);
    patchSections(next);
    setNotice(
      skipped.length > 0
        ? `已按「${preset.title}」整理已有服务；${skipped.join("、")}暂未加入（尚无对应服务或套餐）。请核对后保存草稿。`
        : `已按「${preset.title}」生成段落。保存草稿后可继续调整。`,
    );
  }

  if (phase === "loading") {
    return (
      <main>
        <p className="pn-state-text" data-state="loading">
          {surfaceLabel("loading")}
        </p>
      </main>
    );
  }
  if (phase === "error") {
    return (
      <main>
        <div className="pn-scroll-inner">
          <h1 className="pn-page-title">门店首页</h1>
          <div className="pn-card-subtle flex items-center gap-3" data-state="error">
            <span className="pn-inline-err">{loadError || surfaceLabel("error")}</span>
            <Button type="button" variant="outline" size="sm" data-action="retry" onClick={() => void loadDraft()}>
              重试
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const effectivePres =
    previewSource === "live" && preview?.presentation ? preview.presentation : presentation;
  const effectiveArt: HeroArtKind =
    effectivePres?.hero_art === "cake" || effectivePres?.hero_art === "coffee"
      ? effectivePres.hero_art
      : "tea";
  const effectiveTpl: StoreTemplateKind =
    effectivePres?.template === "dark" || effectivePres?.template === "sun"
      ? effectivePres.template
      : "paper";

  const phoneModules = preview
    ? previewRows(preview).flatMap((group) =>
        group.lines.map((line) => ({ title: line, subtitle: group.title })),
      )
    : [];

  return (
    <main>
      <div className="pn-scroll-inner">
        <div className="pn-page-hdr">
          <div>
            {!workspace && !storeIdProp ? (
              <Link className="text-xs text-[var(--ink-3)] hover:underline" href={workspaceHref(storeId)}>
                ← 返回本店工作区
              </Link>
            ) : null}
            <h1 className="pn-page-title">门店首页 · {storeName || "当前门店"}</h1>
            <p className="pn-page-sub" data-field="store-code">
              {publishedRevision > 0 && storeCode ? (
                <>
                  线上第 {publishedRevision} 版 ·{" "}
                  <a className="font-medium text-[var(--v2-accent)] underline" href={`/s/${encodeURIComponent(storeCode)}`} target="_blank" rel="noreferrer">
                    查看顾客页
                  </a>
                </>
              ) : (
                "尚未发布顾客页。先在左侧编辑栏目与样式，保存草稿并预检后发布。"
              )}
              {draftRevision > 0 ? ` · 草稿第 ${draftRevision} 版` : ""}
              {dirty ? "（有未保存修改）" : ""}
            </p>
          </div>
          {canEdit ? (
            <div className="pn-row-actions">
              <Button type="button" variant="outline" size="sm" data-action="reload-draft" disabled={!dirty} onClick={() => { void loadDraft(); setNotice(""); }}>
                放弃修改(重新读取)
              </Button>
              <Button type="button" size="sm" data-action="save-draft" disabled={publishing || preflighting} onClick={() => void saveDraft()}>
                保存草稿并预检
              </Button>
            </div>
          ) : null}
        </div>

        {notice ? <p className="pn-card-subtle text-sm text-[var(--ok)]" data-state="notice">{notice}</p> : null}
        {saveError ? <p className="pn-card-subtle pn-inline-err" data-state="save-error">{saveError}</p> : null}
        {conflictSections ? (
          <div className="pn-card-subtle flex flex-wrap items-center gap-3">
            <span className="pn-inline-err">你的修改已暂存，线上版本未改变。</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void loadDraft()}>
              重新读取最新草稿
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => { patchSections(conflictSections); setConflictSections(null); }}>
              恢复我的栏目修改，再核对保存
            </Button>
          </div>
        ) : null}

        <div className="pn-editor-split">
          <div className="pn-editor-panel">
            <section className="pn-card" data-region="appearance">
              <div className="pn-section-head">
                <h2>页面风格与头图</h2>
              </div>
              <div className="pn-field-group mb-3">
                <span className="pn-field-label">主题风格</span>
                <div className="pn-tpl-grid">
                  {TEMPLATE_OPTIONS.map((opt) => (
                    <Button
                      key={opt.id}
                      type="button"
                      variant="ghost"
                      className={`pn-tpl-btn h-auto flex-col items-start ${presentation.template === opt.id ? "is-on" : ""}`}
                      disabled={!canEdit}
                      onClick={() => patchPresentation({ template: opt.id })}
                    >
                      <span className={`pn-tpl-swatch ${opt.swClass}`} />
                      <strong className="text-xs">{opt.name}</strong>
                      <span className="text-[11px] text-[var(--ink-3)]">{opt.desc}</span>
                    </Button>
                  ))}
                </div>
              </div>
              <div className="pn-field-group mb-3">
                <span className="pn-field-label">头图氛围插画</span>
                <div className="pn-row-actions">
                  {ART_OPTIONS.map((opt) => (
                    <Button
                      key={opt.id}
                      type="button"
                      variant={presentation.hero_art === opt.id ? "default" : "outline"}
                      size="sm"
                      disabled={!canEdit}
                      onClick={() => patchPresentation({ hero_art: opt.id })}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="pn-field-group mb-2">
                <label className="pn-field-label" htmlFor="sf-hero-title">主标题</label>
                <Input
                  id="sf-hero-title"
                  className="pn-field"
                  value={presentation.hero_title ?? ""}
                  disabled={!canEdit}
                  placeholder={`${storeName || "本店"} · 到店碰一碰有礼`}
                  onChange={(e) => patchPresentation({ hero_title: e.target.value })}
                />
              </div>
              <div className="pn-field-group">
                <label className="pn-field-label" htmlFor="sf-hero-sub">副标题说明</label>
                <Input
                  id="sf-hero-sub"
                  className="pn-field"
                  value={presentation.hero_subtitle ?? ""}
                  disabled={!canEdit}
                  placeholder="到店碰一碰，立享门店服务与福利"
                  onChange={(e) => patchPresentation({ hero_subtitle: e.target.value })}
                />
              </div>
            </section>

            {canEdit ? (
              <section className="pn-card" data-region="template">
                <div className="pn-section-head">
                  <h2>行业模板</h2>
                </div>
                <p className="pn-state-text mb-3">模板只做段落骨架,按这家店已配置且启用的动作归组;没有对应动作的段落先省略。</p>
                <div className="pn-row-actions">
                  {TEMPLATE_PRESETS.map((preset) => (
                    <Button
                      key={preset.id}
                      variant="outline"
                      size="sm"
                      type="button"
                      data-action={`apply-template-${preset.id}`}
                      title={preset.description}
                      onClick={() => applyPreset(preset.id)}
                    >
                      {preset.title}
                    </Button>
                  ))}
                </div>
                {assignmentsState === "ready" && assignments.length > 0 ? (
                  <div className="mt-3 border-t border-[var(--line)] pt-3">
                    <h3 className="text-xs font-semibold text-[var(--ink-2)] mb-2">总部下发的模板</h3>
                    <ul className="pn-mod-list" data-field="template-assignments">
                      {assignments.map((row) => (
                        <li key={row.id} className="pn-mod-row">
                          <span className="text-xs text-[var(--ink-2)]">
                            模板 {row.template_ref ?? row.id} · 版本 {row.source_version ?? "-"}
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            type="button"
                            data-action="apply-assignment"
                            onClick={() => {
                              const preset = TEMPLATE_PRESETS[0];
                              const { sections: next } = applyTemplate(preset, channelItems, offersState === "ready" ? offers : []);
                              patchSections(next);
                              setPendingApplied(row.id);
                              setNotice("已按基础模板生成段落。保存草稿并发布后,会自动回写这条模板分发的应用状态。");
                            }}
                          >
                            应用(基础模板)
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>
            ) : null}

            <section className="pn-card" data-region="sections">
              <div className="pn-section-head">
                <h2>栏目分组与排序</h2>
                <span className="text-xs text-[var(--ink-3)]">{sections.length} 个栏目</span>
              </div>
              {sections.length === 0 ? (
                <p className="pn-state-text" data-state="empty">
                  还没有任何栏目。先在上面挑一个行业模板,或自己在下面新增段落。
                </p>
              ) : (
                <ul className="pn-mod-list" data-field="sections">
                  {sections.map((sec, index) => (
                    <li key={sec.id} className="pn-mod-row flex-col items-stretch gap-2">
                      <div className="flex items-center gap-2">
                        <Input
                          className="pn-field flex-1"
                          value={sec.title}
                          placeholder="段落名称"
                          disabled={!canEdit}
                          onChange={(e) => patchSections(sections.map((s, i) => (i === index ? { ...s, title: e.target.value } : s)))}
                        />
                        <span className="pn-chip pn-chip-plain">
                          {sec.type === "offers" ? "套餐段" : `${(sec.action_ids ?? []).length} 入口`}
                        </span>
                      </div>
                      {sec.type === "offers" && (sec.offer_refs ?? []).length > 0 ? (
                        <p className="text-xs text-[var(--ink-3)]">已选套餐 {(sec.offer_refs ?? []).length} 个(失效套餐发布时会自动隐藏)。</p>
                      ) : null}
                      {sec.type === "actions" ? (
                        <p className="text-xs text-[var(--ink-3)]">
                          入口：{(sec.action_ids ?? []).map((id) => channelLabel(id, channelItems)).join("、") || "(空段落)"}
                        </p>
                      ) : null}
                      {canEdit ? (
                        <div className="pn-row-actions">
                          <Button variant="ghost" size="sm" type="button" onClick={() => moveSection(index, -1)}>上移</Button>
                          <Button variant="ghost" size="sm" type="button" onClick={() => moveSection(index, 1)}>下移</Button>
                          <Button variant="ghost" size="sm" type="button" onClick={() => removeSection(index)}>移除</Button>
                          {sec.type === "offers" ? (
                            <select className="pn-field flex-1" value="" disabled={offersState !== "ready"} onChange={(e) => addOffer(index, e.target.value)}>
                              <option value="">添加套餐…</option>
                              {offers.map((offer) => (
                                <option key={offer.id} value={offer.id}>{offer.title}</option>
                              ))}
                            </select>
                          ) : (
                            <select className="pn-field flex-1" value="" onChange={(e) => addAction(index, e.target.value)}>
                              <option value="">添加动作入口…</option>
                              {channelItems.filter((item) => item.enabled).map((item) => (
                                <option key={item.action_id} value={item.action_id}>
                                  {item.label || item.catalog_label || item.catalog_code}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {canEdit ? (
                <div className="pn-row-actions mt-3">
                  <Button variant="outline" size="sm" type="button" data-action="add-actions-section"
                    onClick={() => patchSections([...sections, { id: `s${Date.now()}`, type: "actions", title: "新栏目", action_ids: [] }])}>
                    + 新增动作段
                  </Button>
                  <Button variant="outline" size="sm" type="button" data-action="add-offers-section"
                    onClick={() => patchSections([...sections, { id: `s${Date.now() + 1}`, type: "offers", title: "到店优惠", offer_refs: [] }])}>
                    + 新增套餐段
                  </Button>
                </div>
              ) : null}
              {offersState === "unavailable" ? (
                <p className="pn-state-text mt-2">套餐列表当前不可用。已有选择保持不变；新空栏目请先移除，待列表恢复后再添加套餐。</p>
              ) : null}
              {dirty ? <p className="text-xs text-[var(--amber)] mt-2">保存草稿不影响线上页面。</p> : null}
            </section>

            <section className="pn-card" data-region="preflight" ref={publishRegionRef}>
              <div className="pn-section-head">
                <h2>发布前预检与确认发布</h2>
              </div>
              <p className="pn-state-text mb-3">
                预检逐动作检查目标、内容与授权;一个动作的问题只影响它自己,其他动作照常可以发布。
              </p>
              {canEdit ? (
                <Button variant="outline" size="sm" type="button" data-action="preflight" disabled={preflighting || dirty} onClick={() => void runPreflight()}>
                  {preflighting ? "预检中…" : "运行预检"}
                </Button>
              ) : null}
              {dirty ? <p className="text-xs text-[var(--ink-3)] mt-2">先保存草稿,再运行预检。</p> : null}
              {pre ? (
                <div className="mt-3 space-y-3 border-t border-[var(--line)] pt-3">
                  {pre.fatal.length > 0 ? (
                    <p className="pn-inline-err" data-state="fatal">
                      页面本身有问题,先修正：{pre.fatal.map((code) => fatalCopy(code)).join(";")}
                    </p>
                  ) : null}
                  {(pre.actions ?? []).length > 0 ? (
                    <ul className="pn-mod-list" data-field="preflight-actions">
                      {pre.actions.map((v) => {
                        const copy = verdictCopy(v);
                        return (
                          <li key={v.action_id} className="pn-mod-row flex-col items-start gap-1" data-state={v.state}>
                            <div className="flex items-center gap-2">
                              <strong className="text-xs">{channelLabel(v.action_id, channelItems)}</strong>
                              <span className={v.state === "ready" ? "pn-chip pn-chip-ok" : "pn-chip pn-chip-amber"}>{copy.stateText}</span>
                            </div>
                            {copy.lines.map((line, i) => (
                              <p key={i} className={v.state === "ready" ? "pn-state-text" : "pn-inline-err"}>{line}</p>
                            ))}
                            {copy.fixEntry && v.state !== "ready" ? (
                              <p className="text-xs text-[var(--ink-3)]">
                                {copy.fixEntry}{" "}
                                {workspace ? (
                                  <Button variant="ghost" size="sm" type="button" onClick={() => workspace.open("channels")}>
                                    修复这项服务
                                  </Button>
                                ) : (
                                  <Link className="underline" href={`/work/stores/${storeId}/channels`}>
                                    打开渠道动作
                                  </Link>
                                )}
                              </p>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                  <p className="text-xs text-[var(--ink-2)]">
                    可以发布 {readyCount} 项{blockedCount > 0 ? `;暂不能发布 ${blockedCount} 项(发布前先在段落里移除它们)` : ""}。
                  </p>
                  <div data-region="change-summary" className="space-y-2">
                    <h3 className="text-xs font-semibold text-[var(--ink-1)]">这次发布改了什么</h3>
                    {pre.change_summary.length === 0 ? (
                      <p className="pn-state-text">与线上版本相同,发布不会改变顾客看到的页面。</p>
                    ) : (
                      <ul className="list-disc pl-4 text-xs text-[var(--ink-2)]" data-field="change-summary">
                        {pre.change_summary.map((line) => (
                          <li key={line}>{summaryLineCopy(line.startsWith("action_") ? `${line.split(":")[0]}:${channelLabel(line.split(":")[1] ?? "", channelItems)}` : line)}</li>
                        ))}
                      </ul>
                    )}
                    <label className="flex items-center gap-2 text-xs font-medium text-[var(--ink-1)]" data-field="confirm-changes">
                      <input type="checkbox" checked={confirmed} disabled={!canEdit || pre.fatal.length > 0} onChange={(e) => setConfirmed(e.target.checked)} />
                      我已确认以上变更(发布以服务端校验为准)
                    </label>
                    <Button type="button" data-action="publish" disabled={!publishAllowed || publishing} onClick={() => void publish()}>
                      {publishing ? "发布中…" : "发布到线上"}
                    </Button>
                    {!publishAllowed && pre.publishable && !confirmed ? (
                      <p className="text-xs text-[var(--ink-3)]">勾选确认后才能发布。</p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </section>
          </div>

          <div className="pn-phone-stage" data-region="preview" data-preview-source={previewSource}>
            <div className="pn-seg seg-sm" role="tablist" aria-label="预览来源">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={previewSource === "draft" ? "is-active" : ""}
                onClick={() => setPreviewSource("draft")}
              >
                草稿预览
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={previewSource === "live" ? "is-active" : ""}
                onClick={() => setPreviewSource("live")}
              >
                线上版本
              </Button>
            </div>
            {previewLoading ? <span className="text-xs text-[var(--ink-3)]">预览读取中…</span> : null}
            <p className="pn-chip pn-chip-plain" data-state="preview-badge">
              {previewSource === "draft" ? "预览(草稿,未发布)" : "预览(线上版本)"}
            </p>

            <PhonePreviewFrame
              art={effectiveArt}
              template={effectiveTpl}
              storeName={storeName || preview?.store?.name || "当前门店"}
              heroTitle={effectivePres?.hero_title || `${storeName || "本店"} · 到店碰一碰`}
              heroSubtitle={effectivePres?.hero_subtitle || "扫码或贴近店内台卡，直接查看服务与福利"}
              badgeText={previewSource === "draft" ? "预览(草稿,未发布)" : "预览(线上版本)"}
              disabledNotice={preview?.store?.state === "disabled" ? "门店已停用,顾客现在看到「门店暂不可用」。" : undefined}
              modules={phoneModules}
              ctaLabel={(preview?.activity_cards ?? []).length > 0 ? `活动卡片 ${(preview?.activity_cards ?? []).length} 张` : "立即碰一碰办理"}
              emptyHint={
                previewSource === "live" && publishedRevision === 0
                  ? "还没有发布过版本。先发布,或切到「草稿预览」。"
                  : "这个版本还没有可显示的栏目。"
              }
            />

            <p className="text-center text-xs text-[var(--ink-3)] max-w-xs">
              预览是真实数据面的投影,不产生参与、发布或费用。
              {publishedRevision > 0 && storeCode ? (
                <>
                  {" "}
                  <a className="underline text-[var(--v2-accent)]" href={`/s/${encodeURIComponent(storeCode)}`} target="_blank" rel="noreferrer">
                    查看已发布顾客页
                  </a>
                </>
              ) : (
                "顾客页尚未发布，确认本页内容后再发布到线上。"
              )}
            </p>
          </div>
        </div>

        <section className="pn-card" data-region="rollback">
          <div className="pn-section-head">
            <h2>已发布版本与回滚</h2>
          </div>
          {(publishedRows ?? []).length === 0 ? (
            <p className="pn-state-text" data-state="empty">还没有发布过版本。</p>
          ) : (
            <ul className="pn-mod-list" data-field="published-versions">
              {publishedRows.map((item) => (
                <li key={item.id} className="pn-mod-row">
                  <div>
                    <strong className="text-xs">第 {item.revision} 版</strong>
                    {item.revision === publishedRevision ? <span className="pn-chip pn-chip-ok ml-2">当前线上</span> : null}
                    {item.published_at ? <span className="ml-2 text-xs text-[var(--ink-3)]">{item.published_at}</span> : null}
                  </div>
                  {canEdit && item.revision !== publishedRevision ? (
                    <Button variant="outline" size="sm" type="button" data-action="rollback" disabled={rollingBack === item.revision} onClick={() => void rollback(item.revision)}>
                      {rollingBack === item.revision ? "回滚中…" : "回滚到这一版"}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {revisions && revisions.events.length > 0 ? (
            <div className="mt-3">
              <h3 className="text-xs font-semibold text-[var(--ink-2)] mb-1">发布记录</h3>
              <ul className="space-y-1 text-xs text-[var(--ink-3)]" data-field="publish-events">
                {revisions.events.slice(0, 5).map((ev) => (
                  <li key={ev.id}>
                    {ev.action === "rollback" ? "回滚" : "发布"}到第 {ev.revision} 版 · {ev.created_at}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="text-xs text-[var(--ink-3)] mt-2">回滚后已撤销的平台授权不会被恢复;被拒时会逐项说明原因。</p>
        </section>

        {!workspace && !storeIdProp ? (
          <div className="pn-row-actions">
            <Link href={`/work/stores/${storeId}/channels`} className="pn-btn pn-btn-outline pn-btn-sm">
              去配置渠道动作
            </Link>
            <Link href="/work/stores" className="pn-btn pn-btn-ghost pn-btn-sm">
              返回门店列表
            </Link>
          </div>
        ) : null}
      </div>
    </main>
  );

  function moveSection(index: number, delta: number) {
    const next = [...sections];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    patchSections(next);
  }

  function removeSection(index: number) {
    patchSections(sections.filter((_, i) => i !== index));
  }

  function addAction(sectionIndex: number, actionId: string) {
    if (!actionId) return;
    patchSections(
      sections.map((sec, i) => {
        if (i !== sectionIndex || sec.type !== "actions") return sec;
        const ids = sec.action_ids ?? [];
        if (ids.includes(actionId)) return sec;
        return { ...sec, action_ids: [...ids, actionId] };
      }),
    );
  }

  function addOffer(sectionIndex: number, offerId: string) {
    if (!offerId) return;
    patchSections(
      sections.map((sec, i) => {
        if (i !== sectionIndex || sec.type !== "offers") return sec;
        const refs = sec.offer_refs ?? [];
        if (refs.includes(offerId)) return sec;
        return { ...sec, offer_refs: [...refs, offerId] };
      }),
    );
  }
}

function collectOfferRefs(sections: StorefrontSection[]): string[] {
  const out: string[] = [];
  for (const sec of sections) {
    for (const ref of sec.offer_refs ?? []) {
      if (!out.includes(ref)) out.push(ref);
    }
  }
  return out;
}

function channelLabel(actionId: string, items: ChannelsDoc["items"]): string {
  const item = items.find((row) => row.action_id === actionId);
  return item ? item.label || item.catalog_label || item.catalog_code : actionId;
}

function fatalCopy(code: string): string {
  const byCode: Record<string, string> = {
    sections_empty: "首页还没有任何栏目。",
    section_id_duplicate: "有段落的编号重复了,请重新保存。",
    action_id_duplicate: "同一个动作出现在多个段落里,一个动作只放一处。",
    section_type_unknown: "有段落类型不认识,请移除后重新添加。",
    actions_too_many: "动作入口太多,请精简到 100 个以内。",
  };
  return byCode[code] ?? "页面结构有问题,请重新调整栏目。";
}
