import type { Page } from "@playwright/test";
import { test, expect, openEditor, expectRendered } from "./fixtures";

const chart = {
  renderer: "echarts",
  title: "Quarterly revenue by product line",
  code: "const option = { title: { text: 'Quarterly revenue by product line' }, legend: {}, xAxis: { type: 'category', data: ['Q1','Q2','Q3','Q4'] }, yAxis: {}, series: [{ name: 'Hardware', type: 'bar', data: [3, 7, 5, 8] }] };",
};

/** The element drawn on top at the bottom tab bar's position must belong to `selector`. */
async function expectCoversTabBar(page: Page, selector: string) {
  const box = await page.getByRole("navigation", { name: "Main" }).boundingBox();
  expect(box).not.toBeNull();
  const covered = await page.evaluate(
    ([x, y, sel]) => !!document.elementFromPoint(x, y)?.closest(sel),
    [box!.x + box!.width / 2, box!.y + box!.height / 2, selector] as const,
  );
  expect(covered, `${selector} should cover the tab bar`).toBe(true);
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test("landing fits the screen and inputs do not trigger iOS zoom", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByPlaceholder(/Describe a chart/)).toBeVisible();
  await expectNoHorizontalOverflow(page);
  const fontSize = await page.getByPlaceholder(/Describe a chart/).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(16);
});

test("editor shows the chart above the chat with a bottom tab bar", async ({ page }) => {
  await openEditor(page, chart);
  await expectRendered(page);
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav).toBeVisible();
  const navBox = await nav.boundingBox();
  const viewport = page.viewportSize()!;
  expect(navBox!.y + navBox!.height).toBeGreaterThan(viewport.height - 5); // pinned to the bottom
  await expectNoHorizontalOverflow(page);
});

test("customize sheet opens above everything and closes on backdrop tap", async ({ page }) => {
  await openEditor(page, chart);
  await expectRendered(page);
  await page.getByRole("button", { name: "Customize Chart" }).click();
  const sheet = page.getByRole("dialog", { name: "Customize Chart" });
  await expect(sheet).toBeVisible();
  await expectCoversTabBar(page, '[role="dialog"][aria-label="Customize Chart"]');
  await page.mouse.click(20, 80); // backdrop
  await expect(sheet).toBeHidden();
});

test("upload dialog backdrop covers the chart header and tab bar", async ({ page }) => {
  await openEditor(page, chart);
  await expectRendered(page);
  await page.getByRole("button", { name: "Upload or paste data" }).click();
  await expect(page.getByText("Upload or paste data").last()).toBeVisible();
  await expectCoversTabBar(page, ".backdrop-blur-sm");
  const header = await page.locator("h1").boundingBox();
  const headerCovered = await page.evaluate(
    ([x, y]) => !!document.elementFromPoint(x, y)?.closest(".backdrop-blur-sm"),
    [header!.x + 10, header!.y + header!.height / 2] as const,
  );
  expect(headerCovered).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByText("Or paste data here")).toBeHidden();
});

test("crowded timelines cluster into tappable bubbles", async ({ page }) => {
  const items = Array.from({ length: 12 }, (_, i) => ({ label: `Release ${i + 1}`, start: `${2008 + i * 1.5 | 0}-0${(i % 9) + 1}-01` }));
  await openEditor(page, { renderer: "timeline", code: JSON.stringify({ kind: "timeline", title: "Releases", locale: "en", items }) });
  const frame = await expectRendered(page);
  await expect(frame.locator(".vis-item.vis-cluster").first()).toBeVisible();
});
