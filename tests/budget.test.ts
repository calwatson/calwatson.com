import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CSS_BUDGET_BYTES,
  JS_BUDGET_BYTES,
  checkAssetBudgets,
  measureDistAssets,
} from "../scripts/check-budget.ts";

describe("bundle size budgets", () => {
  it("passes when JS and CSS gzip sizes stay within budget", () => {
    const report = checkAssetBudgets([
      { file: "index.js", gzipBytes: 35 * 1024 },
      { file: "style.css", gzipBytes: 4 * 1024 },
    ]);
    expect(report.violations).toEqual([]);
  });

  it("fails when JS exceeds 60 KB gzip", () => {
    const report = checkAssetBudgets([
      { file: "index.js", gzipBytes: JS_BUDGET_BYTES + 512 },
      { file: "style.css", gzipBytes: 4 * 1024 },
    ]);
    expect(report.violations).toHaveLength(1);
    expect(report.violations[0]).toContain("JS gzip budget exceeded");
    expect(report.violations[0]).toContain("index.js");
  });

  it("fails when CSS exceeds 10 KB gzip", () => {
    const report = checkAssetBudgets([
      { file: "index.js", gzipBytes: 35 * 1024 },
      { file: "style.css", gzipBytes: CSS_BUDGET_BYTES + 256 },
    ]);
    expect(report.violations).toHaveLength(1);
    expect(report.violations[0]).toContain("CSS gzip budget exceeded");
    expect(report.violations[0]).toContain("style.css");
  });

  it("fails when built JS or CSS assets are missing", () => {
    const report = checkAssetBudgets([]);
    expect(report.violations).toHaveLength(2);
    expect(report.violations[0]).toContain("No built JS assets");
    expect(report.violations[1]).toContain("No built CSS assets");
  });

  it("measures real gzipped JS and CSS files from a directory", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "budget-test-"));
    try {
      writeFileSync(path.join(dir, "app.js"), "console.log('hello');\n");
      writeFileSync(path.join(dir, "app.css"), "body { color: #e8f3ec; }\n");
      writeFileSync(path.join(dir, "font.woff2"), "ignored");
      const assets = measureDistAssets(dir);
      expect(assets.map((a) => a.file)).toEqual(["app.css", "app.js"]);
      expect(assets.every((a) => a.gzipBytes > 0)).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
