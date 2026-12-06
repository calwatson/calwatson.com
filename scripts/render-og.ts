import { chromium } from "@playwright/test";
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = path.join(root, "scripts/og.html");
const outDir = path.join(root, "public");
const distDir = path.join(root, "dist");

async function directoryExists(dir: string): Promise<boolean> {
  try {
    await access(dir);
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw err;
  }
}

export async function writeOgImage(
  png: Buffer,
  publicDir: string,
  buildDir: string,
): Promise<void> {
  await mkdir(publicDir, { recursive: true });
  await writeFile(path.join(publicDir, "og.png"), png);
  if (await directoryExists(buildDir)) {
    await writeFile(path.join(buildDir, "og.png"), png);
  }
}

async function main(): Promise<void> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.goto(`file://${html}`);
    const png = await page.screenshot({ type: "png" });
    await writeOgImage(png, outDir, distDir);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main();
}
