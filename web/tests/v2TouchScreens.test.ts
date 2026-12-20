import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PhonePreviewFrame } from "@/components/v2/PhonePreviewFrame";
import { PrintCardsDialog } from "@/components/v2/PrintCardsDialog";
import { parseStorefront } from "@/lib/storefront-view";
import { summaryLineCopy } from "@/lib/storefront-page";

describe("touch-engine v2 三屏与公共端对齐守卫", () => {
  it("PhonePreviewFrame 支持素纸/松烟黑/暖阳主题与三套插画且无内联 style", () => {
    for (const template of ["paper", "dark", "sun"] as const) {
      const html = renderToStaticMarkup(
        createElement(PhonePreviewFrame, {
          art: template === "dark" ? "cake" : template === "sun" ? "coffee" : "tea",
          template,
          storeName: "松烟茶舍",
          heroTitle: "碰一碰领手冲优惠",
          heroSubtitle: "到店即享",
          badgeText: "预览(草稿,未发布)",
          modules: [{ title: "连本店 Wi-Fi", subtitle: "扫码直连" }],
        }),
      );
      expect(html).toContain("松烟茶舍");
      expect(html).toContain('data-state="preview-badge"');
      expect(html).not.toMatch(/style="/);
      if (template === "dark") expect(html).toContain("tpl-dark");
      if (template === "sun") expect(html).toContain("tpl-sun");
    }
  });

  it("PrintCardsDialog 渲染打印台卡栅格且使用后台签发 URL", () => {
    const html = renderToStaticMarkup(
      createElement(PrintCardsDialog, {
        open: false,
        onOpenChange: () => {},
        storeName: "松烟茶舍",
        items: [{ id: "tp_1", label: "收银台立牌", code: "ab12", url: "https://t.example/t/ab12" }],
      }),
    );
    expect(html).toContain("pn-print-card");
    expect(html).toContain("收银台立牌");
    expect(html).toContain("https://t.example/t/ab12");
  });

  it("工作台与公共页均切换至 v2 布局原语且不违背旧红线", () => {
    const today = readFileSync("src/components/work/today-desk.tsx", "utf8");
    const storefront = readFileSync("src/components/work/storefront/storefront-page-desk.tsx", "utf8");
    const desk = readFileSync("src/components/work/service-desk/service-desk.tsx", "utf8");
    const pubHome = readFileSync("src/app/s/[storeCode]/storefront-home.tsx", "utf8");

    expect(today).toContain("pn-metric-strip");
    expect(today).toContain("pn-stand-grid");
    expect(today).toContain("today-overview");
    expect(storefront).toContain("pn-editor-split");
    expect(storefront).toContain("pn-phone-stage");
    expect(storefront).toContain("PhonePreviewFrame");
    expect(desk).toContain("pn-verify-split");
    expect(desk).toContain("PrintCardsDialog");
    expect(pubHome).toContain("pn-public-wrap");
    expect(pubHome).toContain("pn-public-sheet");
    expect(today).not.toMatch(/\/t\/\$\{/);
    expect(desk).not.toMatch(/\/t\/\$\{/);
  });

  it("parseStorefront 与 summaryLineCopy 正确解析 presentation 与差异摘要", () => {
    const view = parseStorefront({
      schema_version: "storefront.v1",
      store_code: "sc_1",
      storefront_revision: 3,
      store: { name: "茶寮", address: "", opening_hours: "", state: "active" },
      sections: [],
      actions: [],
      presentation: {
        hero_title: "欢迎",
        hero_subtitle: "到店送好礼",
        hero_art: "coffee",
        template: "sun",
      },
    });
    expect(view?.presentation).toEqual({
      heroTitle: "欢迎",
      heroSubtitle: "到店送好礼",
      heroArt: "coffee",
      template: "sun",
    });
    expect(summaryLineCopy("presentation_changed:abc")).toContain("门店首页模板");
  });
});
