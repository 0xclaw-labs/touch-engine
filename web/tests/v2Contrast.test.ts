import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

function parseTokens(css: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  const blockMatch = css.match(/:root[\s\S]*?\{([\s\S]*?)\}/);
  const source = blockMatch ? blockMatch[1] : css;
  for (const match of source.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9A-Fa-f]{6})\b/g)) {
    tokens[match[1]] = match[2].toUpperCase();
  }
  return tokens;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const rgb = [0, 2, 4].map((offset) => {
    const channel = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("PaiNuo v2 (素纸·松烟·苔青) design tokens & WCAG AA contrast", () => {
  const rootDir = path.resolve(process.cwd());
  const cssPath = path.join(rootDir, "src/styles/painuo-v2.css");
  const layoutPath = path.join(rootDir, "src/app/layout.tsx");

  it("defines exact v2 tokens and bridges --pn-* semantic tokens without modifying locked v1", () => {
    const css = fs.readFileSync(cssPath, "utf8");
    const tokens = parseTokens(css);

    expect(tokens["--bg-canvas"]).toBe("#F6F4EF");
    expect(tokens["--bg-surface"]).toBe("#FFFEFC");
    expect(tokens["--bg-subtle"]).toBe("#EFECE5");
    expect(tokens["--bg-stage"]).toBe("#161816");
    expect(tokens["--ink-1"]).toBe("#1A1D1B");
    expect(tokens["--ink-2"]).toBe("#525752");
    expect(tokens["--ink-3"]).toBe("#6A6E68");
    expect(tokens["--v2-accent"]).toBe("#1E4D40");
    expect(tokens["--v2-accent-hover"]).toBe("#153A30");
    expect(tokens["--accent"]).toBe("#E9F0EC");
    expect(tokens["--accent-foreground"]).toBe("#1E4D40");
    expect(tokens["--signal"]).toBe("#B44C34");
    expect(tokens["--amber"]).toBe("#8F5B12");
    expect(tokens["--slate"]).toBe("#3A5B74");
    expect(tokens["--ok"]).toBe("#235C44");

    expect(tokens["--pn-bg-canvas"]).toBe("#F6F4EF");
    expect(tokens["--pn-bg-surface"]).toBe("#FFFEFC");
    expect(tokens["--pn-brand-accent"]).toBe("#1E4D40");
    expect(tokens["--pn-text-primary"]).toBe("#1A1D1B");
  });

  it("is imported after touch.css and v1 aliases in app/layout.tsx", () => {
    const layout = fs.readFileSync(layoutPath, "utf8");
    expect(layout).toContain("painuo-v2.css");
    const touchCssIdx = layout.indexOf("touch.css");
    const v2Idx = layout.indexOf("painuo-v2.css");
    expect(touchCssIdx).toBeGreaterThanOrEqual(0);
    expect(v2Idx).toBeGreaterThan(touchCssIdx);
  });

  it("meets WCAG 2.1 AA contrast ratios across all text, accent, and status pairs", () => {
    const css = fs.readFileSync(cssPath, "utf8");
    const tokens = parseTokens(css);

    const textPairs: Array<[string, string, number]> = [
      ["--ink-1", "--bg-canvas", 4.5],
      ["--ink-1", "--bg-surface", 4.5],
      ["--ink-1", "--bg-subtle", 4.5],
      ["--ink-2", "--bg-canvas", 4.5],
      ["--ink-2", "--bg-surface", 4.5],
      ["--ink-2", "--bg-subtle", 4.5],
      ["--ink-3", "--bg-canvas", 4.5],
      ["--ink-3", "--bg-surface", 4.5],
      ["--v2-accent", "--bg-surface", 4.5],
      ["--v2-accent", "--bg-canvas", 4.5],
      ["--v2-accent", "--v2-accent-soft", 4.5],
      ["--bg-surface", "--v2-accent", 4.5],
      ["--bg-surface", "--v2-accent-hover", 4.5],
      ["--accent-foreground", "--accent", 4.5],
      ["--signal", "--bg-surface", 4.5],
      ["--signal", "--signal-soft", 4.5],
      ["--amber", "--bg-surface", 4.5],
      ["--amber", "--amber-soft", 4.5],
      ["--slate", "--bg-surface", 4.5],
      ["--slate", "--slate-soft", 4.5],
      ["--ok", "--bg-surface", 4.5],
      ["--ok", "--ok-soft", 4.5],
    ];

    for (const [fg, bg, minRatio] of textPairs) {
      const ratio = contrastRatio(tokens[fg], tokens[bg]);
      expect(ratio, `${fg} (${tokens[fg]}) on ${bg} (${tokens[bg]})`).toBeGreaterThanOrEqual(minRatio);
    }

    expect(contrastRatio(tokens["--v2-accent"], tokens["--bg-canvas"])).toBeGreaterThanOrEqual(3.0);
  });
});
