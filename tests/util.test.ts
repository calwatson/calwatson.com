import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PHONE_MAX_WIDTH, clamp, escapeHtml, isPhoneViewport, mulberry32 } from "../src/util.ts";

describe("shared utilities", () => {
  it("escapes HTML text and attribute characters", () => {
    expect(escapeHtml(`<a href="x" title='y'>a & b</a>`)).toBe(
      "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;a &amp; b&lt;/a&gt;",
    );
  });

  it("classifies phone viewports using PHONE_MAX_WIDTH", () => {
    expect(isPhoneViewport(PHONE_MAX_WIDTH)).toBe(true);
    expect(isPhoneViewport(PHONE_MAX_WIDTH + 1)).toBe(false);
  });

  it("clamps numbers to [min, max]", () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(25, 0, 10)).toBe(10);
  });

  it("produces deterministic pseudo-random sequences", () => {
    const a = mulberry32(1);
    const b = mulberry32(1);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe("no duplicated UI helpers", () => {
  const uiDir = resolve("src/ui");
  const uiFiles = readdirSync(uiDir)
    .filter((name) => name.endsWith(".ts"))
    .sort();

  it("does not re-declare HTML escaping helpers in src/ui (use escapeHtml from src/util.ts)", () => {
    const offenders = uiFiles.filter((name) => {
      const source = readFileSync(resolve(uiDir, name), "utf8");
      return /\bfunction\s+escape(?:Html|Attr|Text)\b/.test(source);
    });
    expect(offenders, "Import escapeHtml from src/util.ts instead of duplicating it").toEqual([]);
  });

  it("does not hardcode the 899px phone breakpoint in src/ui (use isPhoneViewport from src/util.ts)", () => {
    const offenders = uiFiles.filter((name) => {
      const source = readFileSync(resolve(uiDir, name), "utf8");
      return /innerWidth\s*<=\s*899/.test(source);
    });
    expect(offenders, "Import isPhoneViewport from src/util.ts instead of comparing 899").toEqual(
      [],
    );
  });
});
