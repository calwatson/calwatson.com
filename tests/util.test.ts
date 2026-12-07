import { readdirSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  PHONE_MAX_WIDTH,
  clamp,
  escapeHtml,
  isPhoneViewport,
  mulberry32,
  requireElement,
  requireSelector,
} from "../src/util.ts";

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsFiles(full));
    else if (entry.name.endsWith(".ts")) out.push(full);
  }
  return out.sort();
}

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

  it("narrows required DOM elements by id or selector", () => {
    class FakeBase {}
    class FakeForm extends FakeBase {}
    const form = new FakeForm();

    const byIdRoot = {
      getElementById: (id: string) =>
        id === "contact-form" ? (form as unknown as HTMLElement) : null,
    };
    const bySelectorRoot = {
      querySelector: (selector: string) =>
        selector === "form" ? (form as unknown as Element) : null,
    };

    expect(
      requireElement("contact-form", FakeForm as unknown as abstract new () => Element, byIdRoot),
    ).toBe(form);
    expect(() =>
      requireElement("missing", FakeForm as unknown as abstract new () => Element, byIdRoot),
    ).toThrow("Missing required element: #missing");

    expect(
      requireSelector(bySelectorRoot, "form", FakeForm as unknown as abstract new () => Element),
    ).toBe(form);
    expect(() =>
      requireSelector(bySelectorRoot, "button", FakeForm as unknown as abstract new () => Element),
    ).toThrow("Missing required element: button");
  });
});

describe("no duplicated UI helpers", () => {
  const srcDir = resolve("src");
  const uiDir = resolve("src/ui");
  const uiFiles = readdirSync(uiDir)
    .filter((name) => name.endsWith(".ts"))
    .sort();
  const srcFiles = collectTsFiles(srcDir).filter((file) => file !== resolve("src/util.ts"));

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

  it("does not re-declare requireElement/requireSelector outside src/util.ts", () => {
    const localHelpers = srcFiles
      .filter((file) =>
        /\bfunction\s+require(?:Element|Selector)\b/.test(readFileSync(file, "utf8")),
      )
      .map((file) => relative(srcDir, file));
    expect(
      localHelpers,
      "Import requireElement/requireSelector from src/util.ts instead of re-declaring locally",
    ).toEqual([]);
  });

  it("uses requireElement/requireSelector instead of manual query + throw nullability guards", () => {
    const nullabilityWorkarounds = srcFiles
      .filter((file) => {
        const source = readFileSync(file, "utf8");
        return /const\s+(\w+)\s*=\s*[^;\n]+\.(?:querySelector|getElementById)\([^)]*\)[^;\n]*;[\s\S]{0,800}if\s*\(\s*!\1\b[^)]*\)\s*\{?\s*throw\b/.test(
          source,
        );
      })
      .map((file) => relative(srcDir, file));
    expect(
      nullabilityWorkarounds,
      "Use requireElement() or requireSelector() from src/util.ts instead of manual query + throw nullability guards",
    ).toEqual([]);
  });
});
