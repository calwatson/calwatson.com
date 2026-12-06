import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { writeOgImage } from "../scripts/render-og.ts";

describe("render-og output handling", () => {
  it("writes public/og.png without creating dist/ when dist/ does not exist", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "og-test-"));
    try {
      const publicDir = path.join(root, "public");
      const distDir = path.join(root, "dist");
      const png = Buffer.from("fake-png-bytes");

      await writeOgImage(png, publicDir, distDir);

      expect(readFileSync(path.join(publicDir, "og.png"))).toEqual(png);
      expect(existsSync(distDir)).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("mirrors og.png into dist/ when dist/ already exists", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "og-test-"));
    try {
      const publicDir = path.join(root, "public");
      const distDir = path.join(root, "dist");
      mkdirSync(distDir);
      const png = Buffer.from("fake-png-bytes");

      await writeOgImage(png, publicDir, distDir);

      expect(readFileSync(path.join(publicDir, "og.png"))).toEqual(png);
      expect(readFileSync(path.join(distDir, "og.png"))).toEqual(png);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("does not dynamically re-import a module already statically imported in scripts/", () => {
    const scriptsDir = path.resolve("scripts");
    const offenders: string[] = [];
    for (const file of readdirSync(scriptsDir).filter((name) => name.endsWith(".ts"))) {
      const source = readFileSync(path.join(scriptsDir, file), "utf8");
      const staticImports = new Set(
        [...source.matchAll(/^import\s+[^\n]*?\s+from\s+["']([^"']+)["']/gm)].map((m) => m[1]),
      );
      for (const match of source.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) {
        const spec = match[1];
        if (spec && staticImports.has(spec)) offenders.push(`${file}: ${spec}`);
      }
    }
    expect(offenders, "Import symbols statically instead of duplicating via import()").toEqual([]);
  });
});
