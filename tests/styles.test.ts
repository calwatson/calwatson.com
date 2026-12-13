import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PHONE_MAX_WIDTH } from "../src/util.ts";

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.resolve(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsFiles(full));
    else if (entry.name.endsWith(".ts")) out.push(full);
  }
  return out.sort();
}

describe("stylesheet and breakpoint hygiene", () => {
  const stylesDir = path.resolve("src/styles");
  const cssFiles = readdirSync(stylesDir)
    .filter((name) => name.endsWith(".css"))
    .sort();

  it("does not repeat identical @media queries within the same stylesheet", () => {
    const duplicates: string[] = [];
    for (const file of cssFiles) {
      const source = readFileSync(path.join(stylesDir, file), "utf8");
      const seen = new Set<string>();
      for (const match of source.matchAll(/@media\s+([^{]+)\{/g)) {
        const query = (match[1] ?? "").replace(/\s+/g, " ").trim();
        if (seen.has(query)) duplicates.push(`${file}: @media ${query}`);
        seen.add(query);
      }
    }
    expect(duplicates, "Merge duplicate @media blocks in the same stylesheet").toEqual([]);
  });

  it("keeps mobile.css max-width breakpoint synced with PHONE_MAX_WIDTH", () => {
    const mobileCss = readFileSync(path.join(stylesDir, "mobile.css"), "utf8");
    const widths = [...mobileCss.matchAll(/@media\s*\(\s*max-width:\s*(\d+)px\s*\)/g)].map((m) =>
      Number(m[1]),
    );
    expect(widths).toEqual([PHONE_MAX_WIDTH]);
  });

  it("does not hardcode the 899px phone breakpoint in src/**/*.ts outside src/util.ts", () => {
    const srcDir = path.resolve("src");
    const utilPath = path.resolve("src/util.ts");
    const offenders = collectTsFiles(srcDir)
      .filter((file) => file !== utilPath)
      .filter((file) => /<=\s*899\b/.test(readFileSync(file, "utf8")))
      .map((file) => path.relative(srcDir, file));
    expect(
      offenders,
      "Use isPhoneViewport() or PHONE_MAX_WIDTH from src/util.ts instead of hardcoding 899",
    ).toEqual([]);
  });
});
