import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

export const JS_BUDGET_BYTES = 60 * 1024;
export const CSS_BUDGET_BYTES = 10 * 1024;

export interface AssetSize {
  file: string;
  gzipBytes: number;
}

export interface BudgetReport {
  jsBytes: number;
  cssBytes: number;
  jsFiles: AssetSize[];
  cssFiles: AssetSize[];
  violations: string[];
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(2)} KB`;
}

export function measureDistAssets(assetsDir: string): AssetSize[] {
  const entries = readdirSync(assetsDir).sort();
  return entries
    .filter((file) => file.endsWith(".js") || file.endsWith(".css"))
    .map((file) => ({
      file,
      gzipBytes: gzipSync(readFileSync(path.join(assetsDir, file)), { level: 9 }).byteLength,
    }));
}

export function checkAssetBudgets(
  assets: readonly AssetSize[],
  limits = { jsBytes: JS_BUDGET_BYTES, cssBytes: CSS_BUDGET_BYTES },
): BudgetReport {
  const jsFiles = assets.filter((asset) => asset.file.endsWith(".js"));
  const cssFiles = assets.filter((asset) => asset.file.endsWith(".css"));
  const jsBytes = jsFiles.reduce((sum, asset) => sum + asset.gzipBytes, 0);
  const cssBytes = cssFiles.reduce((sum, asset) => sum + asset.gzipBytes, 0);
  const violations: string[] = [];

  if (jsFiles.length === 0) {
    violations.push("No built JS assets found in dist/assets; run `npm run build` first.");
  }
  if (cssFiles.length === 0) {
    violations.push("No built CSS assets found in dist/assets; run `npm run build` first.");
  }
  if (jsBytes > limits.jsBytes) {
    violations.push(
      `JS gzip budget exceeded: ${formatKb(jsBytes)} > ${formatKb(limits.jsBytes)} (${jsFiles.map((f) => f.file).join(", ")}). Trim dependencies or split imports.`,
    );
  }
  if (cssBytes > limits.cssBytes) {
    violations.push(
      `CSS gzip budget exceeded: ${formatKb(cssBytes)} > ${formatKb(limits.cssBytes)} (${cssFiles.map((f) => f.file).join(", ")}).`,
    );
  }

  return { jsBytes, cssBytes, jsFiles, cssFiles, violations };
}

function main(): void {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const assetsDir = path.join(root, "dist", "assets");
  const report = checkAssetBudgets(measureDistAssets(assetsDir));
  console.log(
    `Bundle budget: JS ${formatKb(report.jsBytes)} / ${formatKb(JS_BUDGET_BYTES)} gzip, CSS ${formatKb(report.cssBytes)} / ${formatKb(CSS_BUDGET_BYTES)} gzip`,
  );
  if (report.violations.length > 0) {
    for (const violation of report.violations) {
      console.error(violation);
    }
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
