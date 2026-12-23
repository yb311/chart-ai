import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect, mockGemini, openEditor, expectRendered, chartFrame, sendPrompt, type ChartReply } from "./fixtures";

const bar: ChartReply = {
  message: "Here is a **bar chart** of Q3 sales.",
  renderer: "echarts",
  title: "Sales growth Q3",
  code: "const option = { title: { text: 'Sales growth Q3' }, xAxis: { type: 'category', data: ['Jul','Aug','Sep'] }, yAxis: {}, series: [{ type: 'bar', data: [120, 200, 150] }] };",
};

const flow: ChartReply = {
  message: "Flowchart ready.",
  renderer: "diagram",
  title: "Signup flow",
  code: JSON.stringify({
    kind: "flowchart",
    title: "Signup flow",
    nodes: [
      { id: "a", label: "Start", shape: "stadium" },
      { id: "b", label: "Valid email?", shape: "diamond" },
      { id: "c", label: "Done", shape: "stadium" },
    ],
    edges: [
      { source: "a", target: "b" },
      { source: "b", target: "c", label: "Yes" },
    ],
  }),
};

test("landing asks for an API key before generating", async ({ page }) => {
  await page.goto("/");
  await page.getByPlaceholder(/Describe a chart/).fill("Sales growth Q3");
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText("Please enter your API key to continue.")).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "Enter API Key" }).click();
  await page.locator('input[type="password"]').fill("my-test-key");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Please enter your API key to continue.")).toBeHidden();
});

test("generates a chart from a prompt and keeps it after reload", async ({ page }) => {
  const calls = await mockGemini(page, [bar]);
  await openEditor(page);
  await sendPrompt(page, "Sales growth Q3");
  await expect(page.getByText("Here is a")).toBeVisible();
  await expectRendered(page);
  await expect(page.locator("h1")).toHaveText("Sales growth Q3");
  expect(calls.data).toBe(1);
  expect(calls.chart).toBe(1);

  // Structured output is requested for the chart step, Google Search for the data step.
  const [dataReq, chartReq] = calls.bodies as { tools?: unknown[]; generationConfig?: { responseMimeType?: string } }[];
  expect(JSON.stringify(dataReq.tools)).toContain("googleSearch");
  expect(chartReq.generationConfig?.responseMimeType).toBe("application/json");

  await page.reload();
  await expect(page.getByText("Here is a")).toBeVisible();
  await expectRendered(page);
});

test("the chart sandbox cannot read the API key", async ({ page }) => {
  await openEditor(page, { renderer: "echarts", code: bar.code });
  const frame = await expectRendered(page);
  const result = await frame.evaluate(() => {
    try {
      return "read:" + sessionStorage.getItem("chartai_gemini_api_key");
    } catch (e) {
      return "blocked:" + (e as Error).name;
    }
  });
  expect(result).toMatch(/^blocked:/);
});

test("repairs a chart that fails to render", async ({ page }) => {
  const broken: ChartReply = { ...bar, message: "v1", code: "const option = { series: [{ type: 'bar', data: [1] }] }; notAFunction();" };
  const calls = await mockGemini(page, [broken, { ...bar, message: "Fixed chart" }]);
  await openEditor(page);
  await sendPrompt(page, "make a chart");
  await expect(page.getByText("Fixed chart")).toBeVisible({ timeout: 45_000 });
  await expectRendered(page);
  expect(calls.chart).toBe(2);
  // The repair request includes the sandbox error.
  expect(JSON.stringify(calls.bodies.at(-1))).toContain("notAFunction");
});

test("shows a friendly message when the API rejects the key", async ({ page }) => {
  await page.route(/generativelanguage\.googleapis\.com/, (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } }),
    }),
  );
  await openEditor(page);
  await sendPrompt(page, "anything");
  await expect(page.locator(".prose").last()).toContainText(/key/i);
});

test("rollback restores an earlier chart", async ({ page }) => {
  await mockGemini(page, [bar, flow]);
  await openEditor(page);
  await sendPrompt(page, "bar chart");
  await expect(page.locator("h1")).toHaveText("Sales growth Q3");
  await sendPrompt(page, "now a flowchart");
  await expect(page.locator("h1")).toHaveText("Signup flow");
  await page.getByText("Rollback to here").first().click();
  await expect(page.locator("h1")).toHaveText("Sales growth Q3");
  await expectRendered(page);
});

test("saves generated charts to the Saved list", async ({ page }) => {
  await mockGemini(page, [flow]);
  await openEditor(page);
  await sendPrompt(page, "signup flowchart");
  await expectRendered(page);
  await page.getByRole("button", { name: "Saved Charts" }).click();
  await expect(page.locator("li").filter({ hasText: "Signup flow" })).toBeVisible();
});

test("exports a PNG and applies customizations", async ({ page }) => {
  await openEditor(page, { renderer: "diagram", code: flow.code, title: "Signup flow" });
  await expectRendered(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export" }).click()]);
  expect(download.suggestedFilename()).toBe("Signup flow.png");

  await page.getByRole("button", { name: "Customize Chart" }).click();
  await page.locator("select").nth(0).selectOption("macarons");
  await page.locator("select").nth(1).selectOption("dark");
  const frame = await chartFrame(page);
  await expect
    .poll(() => frame.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--bg").trim()))
    .not.toBe("#ffffff");
  await expect(frame.locator("#chart-error")).toBeHidden();
});

test("falls back to the CDN when a self-hosted library is missing", async ({ page }) => {
  // Simulate a missing vendor file; serve the CDN copy from node_modules so the test stays offline.
  const echartsFile = readFileSync(join(process.cwd(), "node_modules/echarts/dist/echarts.min.js"));
  let cdnHits = 0;
  await page.route(/\/sandbox\/vendor\/echarts@[^/]+\/echarts\.min\.js$/, (route) => route.fulfill({ status: 404, body: "" }));
  await page.route(/cdn\.jsdelivr\.net\/npm\/echarts@[^/]+\/dist\/echarts\.min\.js$/, (route) => {
    cdnHits++;
    return route.fulfill({ status: 200, contentType: "application/javascript", body: echartsFile });
  });
  await openEditor(page, { renderer: "echarts", code: bar.code });
  const frame = await expectRendered(page);
  await expect(frame.locator("canvas").first()).toBeAttached();
  expect(cdnHits).toBeGreaterThanOrEqual(1);
});
