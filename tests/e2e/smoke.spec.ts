import { expect, test } from "@playwright/test";
import { CONTACT } from "../../src/config.ts";

const ADDRESS = `${CONTACT.user}@${CONTACT.host}`;

test("page loads without console errors or third-party requests", async ({ page }) => {
  const errors: string[] = [];
  const foreign: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("request", (req) => {
    const url = req.url();
    if (
      url.startsWith("http://127.0.0.1") ||
      url.startsWith("http://localhost") ||
      url.startsWith("data:")
    ) {
      return;
    }
    foreign.push(url);
  });
  await page.goto("/");
  await expect(page.locator(".node")).toHaveCount(45, { timeout: 10_000 });
  expect(errors, errors.join("\n")).toEqual([]);
  expect(foreign, foreign.join("\n")).toEqual([]);
});

test("injects the Vercel Web Analytics script once", async ({ page }) => {
  await page.goto("/");
  const scripts = page.locator('script[data-sdkn="@vercel/analytics"]');
  await expect(scripts).toHaveCount(1);
  await expect(scripts).toHaveAttribute("src", "/_vercel/insights/script.js");
});

test("node visibility and Mendix panel", async ({ page }, testInfo) => {
  await page.goto("/");
  await expect(page.locator(".node")).toHaveCount(45);
  if (testInfo.project.name === "phone") {
    await expect(page.locator(".node:not(.is-hidden)")).toHaveCount(23);
  }

  await page.locator('.node[data-id="mendix"]').click();
  await expect(page.locator("#panel")).toContainText("Senior Solutions Architect");
  await page.keyboard.press("Escape");
  await expect(page.locator("#panel")).toContainText("How to read this");
});

test("skills chip hides skill nodes", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "phone", "skills already hidden on phones");
  await page.goto("/");
  const chip = page.getByRole("button", { name: /Skills/ });
  await chip.click();
  await expect(page.locator('.node[data-type="skill"].is-hidden')).toHaveCount(13);
});

test("phone connection reveals a hidden group", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone");
  await page.goto("/");
  await page.locator('.node[data-id="mendix"]').click();
  await page.getByRole("button", { name: /SSO and sessions/ }).click();
  await expect(page.locator('.node[data-id="sso-sessions"]')).not.toHaveClass(/is-hidden/);
});

test("say hi builds a RosterJoy mailto", async ({ page }) => {
  await page.addInitScript(() => {
    const original = Location.prototype.assign;
    Location.prototype.assign = function assign(url: string | URL) {
      if (String(url).startsWith("mailto:")) return;
      return original.call(this, url);
    };
  });
  await page.goto("/");
  expect(await page.locator("html").innerHTML()).not.toContain(ADDRESS);

  await page.locator("#say-hi").click();
  await expect(page.locator("#contact")).toBeVisible();
  await page.getByRole("radio", { name: "RosterJoy" }).click({ force: true });
  await page.locator('input[name="name"]').fill("Ada");
  await page.locator("textarea[name=note]").fill("Hello");
  await page.getByRole("button", { name: "Open mail" }).click();
  const mailto = await page.locator("[data-mailto-probe]").getAttribute("href");
  expect(mailto).toContain("mailto:");
  expect(mailto).toContain(encodeURIComponent("calwatson.com: RosterJoy"));
});

test("no horizontal overflow", async ({ page }) => {
  for (const width of [360, 390, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(overflow, `width ${width}`).toBe(true);
  }
});

test("shell and svg fill the viewport height", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".graph-svg")).toBeVisible();
  const sizes = await page.evaluate(() => {
    const app = document.querySelector(".app");
    const canvas = document.querySelector(".canvas");
    const svg = document.querySelector(".graph-svg");
    if (!app || !canvas || !svg) return null;
    const appBox = app.getBoundingClientRect();
    const canvasBox = canvas.getBoundingClientRect();
    const svgBox = svg.getBoundingClientRect();
    return {
      innerHeight: window.innerHeight,
      appHeight: appBox.height,
      canvasHeight: canvasBox.height,
      svgHeight: svgBox.height,
      leftoverBelowApp: window.innerHeight - appBox.bottom,
      svgGap: Math.abs(svgBox.height - canvasBox.height),
    };
  });
  expect(sizes).not.toBeNull();
  if (!sizes) throw new Error("Missing shell/svg measurements");
  expect(sizes.leftoverBelowApp).toBeLessThanOrEqual(1);
  expect(Math.abs(sizes.appHeight - sizes.innerHeight)).toBeLessThanOrEqual(1);
  expect(sizes.svgGap).toBeLessThanOrEqual(1);
  expect(sizes.canvasHeight).toBeGreaterThan(200);
});

test("graph refits when viewport height changes", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "phone", "phone project already uses a tall viewport");
  await page.goto("/");
  await expect(page.locator(".node")).toHaveCount(45);
  await page.waitForTimeout(700);

  await page.setViewportSize({ width: 1440, height: 620 });
  await page.waitForTimeout(500);
  const short = await page.evaluate(() => {
    const canvas = document.querySelector(".canvas");
    const svg = document.querySelector(".graph-svg");
    const nodes = [...document.querySelectorAll(".node")];
    if (!canvas || !svg || !nodes.length) return null;
    const svgBox = svg.getBoundingClientRect();
    let minY = Infinity;
    let maxY = -Infinity;
    for (const node of nodes) {
      const box = node.getBoundingClientRect();
      minY = Math.min(minY, box.top);
      maxY = Math.max(maxY, box.bottom);
    }
    return {
      innerHeight: window.innerHeight,
      appHeight: document.querySelector(".app")?.getBoundingClientRect().height ?? 0,
      svgHeight: svgBox.height,
      canvasHeight: canvas.getBoundingClientRect().height,
      spaceBelow: svgBox.bottom - maxY,
      spaceAbove: minY - svgBox.top,
      fillY: (maxY - minY) / svgBox.height,
    };
  });
  expect(short).not.toBeNull();
  if (!short) throw new Error("Missing short viewport measurements");
  expect(short.appHeight).toBeCloseTo(short.innerHeight, 0);
  expect(Math.abs(short.svgHeight - short.canvasHeight)).toBeLessThanOrEqual(1);
  expect(short.spaceBelow).toBeGreaterThanOrEqual(-8);
  expect(short.spaceAbove).toBeGreaterThanOrEqual(-8);
  expect(short.fillY).toBeGreaterThan(0.55);

  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.waitForTimeout(500);
  const tall = await page.evaluate(() => {
    const svg = document.querySelector(".graph-svg");
    const canvas = document.querySelector(".canvas");
    const nodes = [...document.querySelectorAll(".node")];
    if (!canvas || !svg || !nodes.length) return null;
    const svgBox = svg.getBoundingClientRect();
    let minY = Infinity;
    let maxY = -Infinity;
    for (const node of nodes) {
      const box = node.getBoundingClientRect();
      minY = Math.min(minY, box.top);
      maxY = Math.max(maxY, box.bottom);
    }
    return {
      innerHeight: window.innerHeight,
      appHeight: document.querySelector(".app")?.getBoundingClientRect().height ?? 0,
      svgHeight: svgBox.height,
      canvasHeight: canvas.getBoundingClientRect().height,
      spaceBelow: svgBox.bottom - maxY,
      fillY: (maxY - minY) / svgBox.height,
    };
  });
  expect(tall).not.toBeNull();
  if (!tall) throw new Error("Missing tall viewport measurements");
  expect(tall.appHeight).toBeCloseTo(tall.innerHeight, 0);
  expect(Math.abs(tall.svgHeight - tall.canvasHeight)).toBeLessThanOrEqual(1);
  expect(tall.svgHeight).toBeGreaterThan(short.svgHeight + 200);
  expect(tall.spaceBelow).toBeGreaterThanOrEqual(-8);
  expect(tall.fillY).toBeGreaterThan(0.55);
});

test("RosterJoy mentions link without nofollow", async ({ page }, testInfo) => {
  const home = "https://www.rosterjoy.com/";
  await page.context().route(/https:\/\/www\.rosterjoy\.com\/.*/, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><title>RosterJoy</title><p>RosterJoy</p>",
    }),
  );
  await page.goto("/");

  const plainLinks = page.locator("#plain a");
  await expect(plainLinks).toHaveCount(2);
  await expect(plainLinks.nth(0)).toHaveAttribute("href", home);
  await expect(plainLinks.nth(1)).toHaveAttribute("href", home);
  await expect(plainLinks.nth(0)).toHaveText("RosterJoy");

  const chip = page.locator(".chip-brand");
  const chipLink = chip.locator("a");
  await expect(chipLink).toHaveAttribute("href", home);
  await expect(chipLink).toHaveAttribute("rel", "noopener");
  await expect(chipLink).toHaveText("RosterJoy");

  const labelLink = page.locator("a.label-link");
  await expect(labelLink).toHaveCount(1);
  await expect(labelLink).toHaveAttribute("href", home);
  await expect(labelLink).toHaveAttribute("rel", "noopener");
  await expect(labelLink).toHaveText("RosterJoy");

  const chipPopup = page.waitForEvent("popup");
  await chipLink.click();
  const chipPage = await chipPopup;
  await expect(chipPage).toHaveURL(home);
  await chipPage.close();
  await expect(chip.locator("button")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('.node[data-id="rosterjoy"]')).not.toHaveClass(/is-hidden/);

  await chip.locator("button").click();
  await expect(chip.locator("button")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator('.node[data-id="rosterjoy"]')).toHaveClass(/is-hidden/);
  await chip.locator(".glyph").click();
  await expect(chip.locator("button")).toHaveAttribute("aria-pressed", "true");

  await page.locator('.node[data-id="rosterjoy"]').click();
  const panel = page.locator("#panel");
  await expect(panel.locator("a.text-link")).toHaveCount(3);
  for (const link of await panel.locator("a.text-link").all()) {
    await expect(link).toHaveAttribute("href", home);
    await expect(link).toHaveAttribute("rel", "noopener");
  }
  const visit = panel.locator("a.panel-action");
  await expect(visit).toHaveAttribute("href", home);
  await expect(visit).toHaveAttribute("rel", "noopener");
  await expect(visit).toHaveText("rosterjoy.com");

  await page.locator('.node[data-id="founder"]').click();
  const founderBlurb = panel.locator(".panel-blurb a");
  await expect(founderBlurb).toHaveCount(1);
  await expect(founderBlurb).toHaveAttribute("href", home);
  await expect(founderBlurb).toHaveText("RosterJoy");
  const founderConn = panel.locator("a.conn-label");
  await expect(founderConn).toHaveAttribute("href", home);
  await expect(founderConn).toHaveAttribute("rel", "noopener");

  await page.locator('.node[data-id="volunteer"]').click();
  await expect(panel.locator(".panel-kicker a")).toHaveAttribute("href", home);
  await expect(panel.locator('a[href="https://www.rosterjoy.com/for/pta"]')).toHaveCount(0);

  await page.locator('.node[data-id="rosterjoy"]').click();
  await panel.getByRole("button", { name: /Go-to-market/ }).click();
  await expect(panel.locator(".panel-blurb a")).toHaveAttribute("href", home);
  await expect(panel.locator(".panel-blurb a")).toHaveText("RosterJoy");

  if (testInfo.project.name !== "phone") {
    await page.locator('.node[data-id="cal"]').click();
    await page.keyboard.press("Escape");
    const labelPopup = page.waitForEvent("popup");
    await labelLink.click();
    const labelPage = await labelPopup;
    await expect(labelPage).toHaveURL(home);
    await labelPage.close();
    await expect(panel).toContainText("quieter alternative");
  }

  const rels = await page
    .locator('a[href*="rosterjoy.com"]')
    .evaluateAll((els) => els.map((el) => el.getAttribute("rel")));
  expect(rels.length).toBeGreaterThan(3);
  for (const rel of rels) {
    expect(rel).toBe("noopener");
  }
});

test("address is absent before click", async ({ page }) => {
  await page.goto("/");
  const html = await page.evaluate(() => document.documentElement.outerHTML);
  expect(html).not.toContain(ADDRESS);
  expect(html).not.toContain("mailto:");
});
