"use client";

import React, { useEffect, useState } from "react";
import { failureText, useSession } from "@/components/work/merchant-session";
import type { StoreRef } from "@/lib/work/workbench-shell";
import { Button } from "@/components/ui/button";
import { IconX } from "./PnIcons";

export function NewActivityModal({
  open,
  onClose,
  stores,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  stores: StoreRef[];
  onCreated?: (campaignId: string) => void;
}) {
  const session = useSession();
  const [title, setTitle] = useState("");
  const [storeId, setStoreId] = useState(stores[0]?.id ?? "");
  const [publicContent, setPublicContent] = useState("");
  const [publishNow, setPublishNow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!open) return;
    setErr("");
    if (!storeId && stores[0]?.id) {
      setStoreId(stores[0].id);
    }
  }, [open, storeId, stores]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErr("请填写活动名称。");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const res = await session.api("POST", "campaigns", {
        title: cleanTitle,
        store_id: storeId || undefined,
        public_content: publicContent.trim() || undefined,
      });
      if (!res.ok || typeof res.data.id !== "string") {
        setErr(failureText(res.status, res.data));
        return;
      }
      const createdId = res.data.id;
      if (publishNow) {
        await session.api("POST", `campaigns/${encodeURIComponent(createdId)}/status`, {
          status: "active",
        });
      }
      setTitle("");
      setPublicContent("");
      window.dispatchEvent(new CustomEvent("pn:campaign-created", { detail: { id: createdId } }));
      onCreated?.(createdId);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="pn-modal-scrim"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="pn-modal" role="dialog" aria-modal="true" aria-label="创建碰一碰活动">
        <div className="pn-modal-head">
          <h2>新活动</h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="关闭弹窗"
            disabled={busy}
            onClick={onClose}
          >
            <IconX size={16} />
          </Button>
        </div>
        <form onSubmit={(e) => void submit(e)}>
          <div className="pn-modal-body">
            <label className="pn-field-group">
              <span className="pn-field-label">活动标题 *</span>
              <input
                className="pn-field"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：工作日手冲买一送一"
                maxLength={80}
                autoFocus
              />
            </label>
            {stores.length > 0 ? (
              <label className="pn-field-group">
                <span className="pn-field-label">适用门店</span>
                <select
                  className="pn-field"
                  value={storeId}
                  onChange={(e) => setStoreId(e.target.value)}
                >
                  {stores.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
                  <option value="">组织通用活动</option>
                </select>
              </label>
            ) : null}
            <label className="pn-field-group">
              <span className="pn-field-label">顾客页展示说明</span>
              <textarea
                className="pn-field pn-field-area"
                value={publicContent}
                onChange={(e) => setPublicContent(e.target.value)}
                placeholder="写清领券条件、有效期或使用方式"
                rows={3}
                maxLength={500}
              />
            </label>
            <label className="pn-inline-select">
              <input
                type="checkbox"
                checked={publishNow}
                onChange={(e) => setPublishNow(e.target.checked)}
              />
              <span className="pn-field-label">创建后立即设为进行中</span>
            </label>
            {err ? (
              <p className="pn-inline-err" role="alert">
                {err}
              </p>
            ) : null}
          </div>
          <div className="pn-modal-foot">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              取消
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "创建中" : "创建"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
