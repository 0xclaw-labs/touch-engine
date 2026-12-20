"use client";

import React from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { QrMatrixSVG } from "./PhonePreviewFrame";

export interface PrintableTouchpoint {
  id: string;
  label?: string;
  position?: string;
  code: string;
  url?: string;
  store_name?: string;
  today_hits?: number;
}

export function PrintCardsDialog({
  open,
  onOpenChange,
  storeName,
  items,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  storeName: string;
  items: PrintableTouchpoint[];
}) {
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>打印店内台卡</DialogTitle>
            <DialogDescription>
              A4 三列排版打印，每张台卡绑定后台签发的稳定短码与地址。
            </DialogDescription>
          </DialogHeader>
          {items.length === 0 ? (
            <p className="pn-state-text py-4" data-state="empty">
              暂无可打印的店内台卡。请先在「触点管理」为门店启用至少一张台卡。
            </p>
          ) : (
            <div className="pn-print-preview-grid">
              {items.map((tp) => {
                const qrSeed = tp.url || tp.code;
                return (
                  <div key={tp.id} className="pn-print-preview-tile">
                    <span className="pn-chip pn-chip-plain">{storeName || tp.store_name || "本店"}</span>
                    <strong className="text-sm">{tp.label || tp.position || "门店台卡"}</strong>
                    <div className="pn-print-qr-lg">
                      <QrMatrixSVG seed={qrSeed} />
                    </div>
                    <span className="pn-stand-code">{tp.code}</span>
                    {tp.url ? <span className="pn-stand-url-txt">{tp.url}</span> : null}
                  </div>
                );
              })}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              关闭
            </Button>
            <Button
              type="button"
              disabled={items.length === 0}
              onClick={() => window.print()}
            >
              确认打印 A4 台卡
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="pn-print-only" aria-hidden="true">
        <h1>{storeName || "门店"} · 碰一碰店内台卡打印页</h1>
        <div className="pn-print-cards">
          {items.map((tp) => (
            <div key={tp.id} className="pn-print-card">
              <div className="p-brand">{storeName || tp.store_name || "门店台卡"}</div>
              <h2>{tp.label || tp.position || "手机碰一碰"}</h2>
              <div className="pn-print-qr-lg">
                <QrMatrixSVG seed={tp.url || tp.code} />
              </div>
              <div className="p-code">{tp.url || tp.code}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
