import { test, expect, openEditor, expectRendered, type Spec } from "./fixtures";

/**
 * Every renderer (and the libraries the free-form renderer may use) must render
 * from the app's own vendor copies — the fixture fails the test on any CDN request.
 */

const flowchart = {
  kind: "flowchart",
  direction: "TB",
  title: "Order fulfillment",
  groups: [{ id: "wh", label: "Warehouse" }],
  nodes: [
    { id: "s", label: "Order received", shape: "stadium" },
    { id: "p", label: "Payment OK?", shape: "diamond" },
    { id: "c", label: "Cancel order" },
    { id: "k", label: "Pick items", group: "wh" },
    { id: "pk", label: "Pack & label", group: "wh", description: "Packing station 3" },
    { id: "db", label: "Update inventory", shape: "database" },
    { id: "e", label: "Shipped", shape: "stadium" },
  ],
  edges: [
    { source: "s", target: "p" },
    { source: "p", target: "c", label: "No" },
    { source: "p", target: "k", label: "Yes" },
    { source: "k", target: "pk" },
    { source: "pk", target: "db", style: "dashed" },
    { source: "pk", target: "e" },
  ],
};

const mindmap = {
  kind: "mindmap",
  title: "学习计划",
  nodes: [
    { id: "r", label: "2027 学习计划" },
    { id: "a", label: "编程" },
    { id: "a1", label: "Rust" },
    { id: "b", label: "设计" },
    { id: "c", label: "英语" },
  ],
  edges: [
    { source: "r", target: "a" },
    { source: "a", target: "a1" },
    { source: "r", target: "b" },
    { source: "r", target: "c" },
  ],
};

const table = {
  title: "Top economies",
  columns: [
    { title: "Country", field: "c" },
    { title: "GDP", field: "g", type: "currency", currency: "USD", decimals: 0 },
    { title: "Growth", field: "gr", type: "change", suffix: "%" },
    { title: "Region", field: "r", type: "badge" },
    { title: "Share", field: "s", type: "progress" },
  ],
  data: [
    { c: "United States", g: 30.3e12, gr: 1.8, r: "Americas", s: 26 },
    { c: "China", g: 19.5e12, gr: 4.8, r: "Asia", s: 17 },
    { c: "Germany", g: 4.9e12, gr: -0.2, r: "Europe", s: 4.3 },
  ],
  sort: [{ field: "g", dir: "desc" }],
};

const timeline = {
  kind: "timeline",
  title: "iPhone releases",
  locale: "en",
  items: [
    { label: "iPhone", start: "2007-06-29", category: "Classic", description: "The original" },
    { label: "iPhone 4", start: "2010-06-24", category: "Classic" },
    { label: "iPhone X", start: "2017-11-03", category: "Edge-to-edge" },
    { label: "Jobs era", start: 2007, end: 2011, type: "period" },
  ],
};

const gantt = {
  kind: "gantt",
  title: "Launch plan",
  groups: [
    { id: "d", label: "Design" },
    { id: "b", label: "Build" },
  ],
  items: [
    { label: "Research", start: "2026-01-05", end: "2026-01-23", group: "d", progress: 100 },
    { label: "Backend", start: "2026-02-02", end: "2026-03-13", group: "b", progress: 45 },
    { label: "Launch", start: "2026-03-20", group: "b", type: "milestone" },
  ],
};

const echarts = (code: string): Spec => ({ renderer: "echarts", code });
const map = (name: string, data = "[]") =>
  echarts(`const option = { title: { text: '${name}' }, visualMap: { min: 0, max: 100 }, series: [{ type: 'map', map: '${name}', data: ${data} }] };`);

const dashboard = {
  title: "SaaS metrics",
  subtitle: "Q3 2025 vs Q2",
  cards: [
    { label: "MRR", value: 1284000, format: "currency", currency: "USD", change: 12.4, changeLabel: "vs Q2", trend: [820, 910, 1010, 1150, 1284], target: 1500000 },
    { label: "Active users", value: 48210, change: 5.1, trend: [40, 42, 44, 46, 48] },
    { label: "Churn", value: 2.3, format: "percent", change: -0.4, invert: true },
    { label: "Latency p95", value: 182, unit: "ms", change: 8, invert: true },
  ],
  charts: [
    { title: "Revenue by region", type: "bar", labels: ["Jul", "Aug", "Sep"], series: [{ name: "EU", data: [10, 12, 14] }, { name: "US", data: [20, 21, 25] }], span: 2 },
    { title: "Plan mix", type: "donut", labels: ["Free", "Pro", "Team"], series: [{ name: "Plans", data: [60, 30, 10] }] },
  ],
};

const venn = {
  title: "Developer skills",
  sets: [{ label: "Python", size: 120 }, { label: "SQL", size: 90 }, { label: "JavaScript", size: 100 }],
  intersections: [
    { sets: ["Python", "SQL"], size: 40 },
    { sets: ["Python", "JavaScript"], size: 30 },
    { sets: ["SQL", "JavaScript"], size: 25 },
    { sets: ["Python", "SQL", "JavaScript"], size: 10 },
  ],
};

const sequence = {
  title: "Login flow",
  participants: [
    { id: "user", label: "User", kind: "actor" },
    { id: "app", label: "Web App" },
    { id: "auth", label: "Auth Service" },
    { id: "db", label: "Database", kind: "database" },
  ],
  steps: [
    { from: "user", to: "app", text: "Submit email and password" },
    { from: "app", to: "auth", text: "POST /login" },
    { from: "auth", to: "db", text: "Find user by email" },
    { from: "db", to: "auth", text: "User record", type: "reply" },
    { note: "bcrypt compare", over: ["auth"] },
    {
      group: "alt",
      label: "password correct",
      steps: [
        { from: "auth", to: "auth", text: "Sign JWT" },
        { from: "auth", to: "app", text: "200 + token", type: "reply" },
      ],
      else: [{ label: "wrong password", steps: [{ from: "auth", to: "app", text: "401 Unauthorized", type: "reply" }] }],
    },
    { group: "loop", label: "every 5 min", steps: [{ from: "app", to: "auth", text: "Refresh token", type: "async" }] },
    { from: "app", to: "user", text: "Show dashboard", type: "reply" },
  ],
};

const cases: { name: string; spec: Spec; expectSelector: string; min?: number }[] = [
  {
    name: "echarts line",
    spec: echarts("const option = { title: { text: 'Sales' }, xAxis: { type: 'category', data: ['Q1','Q2','Q3'] }, yAxis: {}, series: [{ type: 'line', data: [3, 7, 5] }] };"),
    expectSelector: "canvas",
  },
  { name: "echarts world map", spec: map("world", "[{ name: 'China', value: 90 }, { name: 'Brazil', value: 40 }]"), expectSelector: "canvas" },
  { name: "echarts china map", spec: map("china", "[{ name: '广东', value: 90 }]"), expectSelector: "canvas" },
  { name: "echarts province map", spec: map("guangdong"), expectSelector: "canvas" },
  { name: "echarts country map", spec: map("France"), expectSelector: "canvas" },
  {
    name: "echarts word cloud",
    spec: echarts("const option = { series: [{ type: 'wordCloud', data: [{ name: 'ECharts', value: 100 }, { name: 'Chart', value: 60 }] }] };"),
    expectSelector: "canvas",
  },
  {
    name: "echarts 3D (echarts-gl)",
    spec: echarts("const option = { grid3D: {}, xAxis3D: { type: 'category', data: ['a','b'] }, yAxis3D: { type: 'category', data: ['x','y'] }, zAxis3D: {}, series: [{ type: 'bar3D', data: [[0,0,5],[1,1,8]] }] };"),
    expectSelector: "canvas",
  },
  {
    name: "echarts with jQuery",
    spec: echarts("const v = $.fn.jquery; const option = { title: { text: 'jQuery ' + v }, xAxis: { type: 'category', data: ['a'] }, yAxis: {}, series: [{ type: 'bar', data: [1] }] };"),
    expectSelector: "canvas",
  },
  {
    name: "plotly surface",
    spec: { renderer: "plotly", code: "const data = [{ type: 'surface', z: [[1,2,3],[2,3,4],[3,4,5]] }]; const layout = { title: { text: 'Surface' } };" },
    expectSelector: ".js-plotly-plot",
  },
  { name: "diagram flowchart", spec: { renderer: "diagram", code: JSON.stringify(flowchart) }, expectSelector: "canvas" },
  { name: "diagram mind map", spec: { renderer: "diagram", code: JSON.stringify(mindmap) }, expectSelector: "canvas" },
  { name: "table", spec: { renderer: "table", code: JSON.stringify(table) }, expectSelector: ".tabulator-row", min: 3 },
  { name: "timeline", spec: { renderer: "timeline", code: JSON.stringify(timeline) }, expectSelector: ".vis-item.vis-box", min: 3 },
  { name: "gantt", spec: { renderer: "timeline", code: JSON.stringify(gantt) }, expectSelector: ".vis-item.vis-range", min: 2 },
  { name: "KPI dashboard", spec: { renderer: "dashboard", code: JSON.stringify(dashboard) }, expectSelector: ".chartai-dash-card", min: 4 },
  { name: "venn (inclusive sizes)", spec: { renderer: "venn", code: JSON.stringify(venn) }, expectSelector: "canvas" },
  { name: "venn (members)", spec: { renderer: "venn", code: JSON.stringify({ title: "Sports", sets: [{ label: "Soccer", values: ["a", "b", "c"] }, { label: "Tennis", values: ["b", "c", "d"] }] }) }, expectSelector: "canvas" },
  { name: "sequence diagram", spec: { renderer: "sequence", code: JSON.stringify(sequence) }, expectSelector: ".chartai-seq-msg", min: 9 },
  {
    name: "html + Chart.js",
    spec: {
      renderer: "html",
      code: `<h2>Weeks</h2><canvas id="c"></canvas><script src="./vendor/chart.js@4.6.3/chart.umd.min.js"></script>
<script>new Chart(document.getElementById('c'), { type: 'bar', data: { labels: ['A','B'], datasets: [{ data: [2, 5], backgroundColor: chartai.colors }] }, options: { animation: false } });</script>`,
    },
    expectSelector: "canvas",
  },
  {
    name: "html + Venn",
    spec: {
      renderer: "html",
      code: `<h2>Overlap</h2><canvas id="v"></canvas>
<script src="./vendor/chart.js@4.6.3/chart.umd.min.js"></script>
<script src="./vendor/chartjs-chart-venn@4.3.7/index.umd.min.js"></script>
<script>const d = ChartVenn.extractSets([{ label: 'A', values: ['x','y'] }, { label: 'B', values: ['y','z'] }]);
new Chart(document.getElementById('v'), { type: 'venn', data: d, options: { animation: false } });</script>`,
    },
    expectSelector: "canvas",
  },
  {
    name: "html + three.js module (import map, CORS)",
    spec: {
      renderer: "html",
      code: `<h2>Cube</h2><div id="s" style="height:300px"></div>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
const el = document.getElementById('s');
const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
renderer.setSize(300, 300); el.appendChild(renderer.domElement);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100); camera.position.z = 3;
new OrbitControls(camera, renderer.domElement);
const scene = new THREE.Scene(); scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshNormalMaterial()));
renderer.render(scene, camera);
</script>`,
    },
    expectSelector: "canvas",
  },
];

for (const c of cases) {
  test(`renders ${c.name}`, async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await openEditor(page, c.spec);
    const frame = await expectRendered(page);
    await expect(frame.locator(c.expectSelector).first()).toBeAttached();
    if (c.min) expect(await frame.locator(c.expectSelector).count()).toBeGreaterThanOrEqual(c.min);
    expect(pageErrors).toEqual([]);
  });
}

test("legacy saved chart (plain ECharts code string) still renders", async ({ page }) => {
  await page.addInitScript(() => {
    if (location.pathname.startsWith("/sandbox")) return;
    sessionStorage.setItem("chartai_gemini_api_key", "k");
    localStorage.setItem("chartai_has_entered_editor", "1");
    localStorage.setItem(
      "chartai_option",
      JSON.stringify("const option = { title: { text: 'Old chart' }, xAxis: { type: 'category', data: ['a','b'] }, yAxis: {}, series: [{ type: 'bar', data: [1, 2] }] };"),
    );
  });
  await page.goto("/");
  const frame = await expectRendered(page);
  await expect(frame.locator("canvas").first()).toBeAttached();
  await expect(page.locator("h1")).toHaveText("Old chart");
});

test("invalid timeline dates show a clear error (used by the repair loop)", async ({ page }) => {
  await openEditor(page, { renderer: "timeline", code: JSON.stringify({ items: [{ label: "x", start: "Q1 2024" }] }) });
  await page.waitForSelector('iframe[title="Chart preview"]', { state: "attached" });
  await expect(page.getByLabel("Rendering chart")).toHaveCount(0, { timeout: 30_000 });
  const frame = page.frameLocator('iframe[title="Chart preview"]');
  await expect(frame.locator("#chart-error")).toContainText('Invalid date "Q1 2024"');
});

test.describe("timeline language", () => {
  test.use({ locale: "zh-CN" });

  test("English chart keeps English month names in a Chinese browser", async ({ page }) => {
    await openEditor(page, { renderer: "timeline", code: JSON.stringify(gantt) });
    const frame = await expectRendered(page);
    const axis = (await frame.locator(".vis-time-axis .vis-text").allTextContents()).join(" ");
    expect(axis).toMatch(/Jan|Feb|Mar/);
    expect(axis).not.toMatch(/[а-яіїє]/i); // no Ukrainian / Cyrillic fallback
  });
});

test("dashboard formats values and colours changes", async ({ page }) => {
  await openEditor(page, { renderer: "dashboard", code: JSON.stringify(dashboard) });
  const frame = await expectRendered(page);
  const values = await frame.locator(".chartai-dash-value").allTextContents();
  expect(values[0]).toBe("$1.3M");
  expect(values[1]).toBe("48,210");
  expect(values[2]).toBe("2.3%");
  // Churn went down and lower is better → green; latency went up and lower is better → red.
  const churn = await frame.locator(".chartai-dash-change").nth(2).evaluate((e) => getComputedStyle(e).color);
  const latency = await frame.locator(".chartai-dash-change").nth(3).evaluate((e) => getComputedStyle(e).color);
  expect(churn).toBe("rgb(22, 163, 74)");
  expect(latency).toBe("rgb(220, 38, 38)");
  await expect(frame.locator(".chartai-dash-spark canvas")).toHaveCount(2);
  await expect(frame.locator(".chartai-dash-chart canvas")).toHaveCount(2);
});

test("venn turns inclusive sizes into exclusive regions", async ({ page }) => {
  await openEditor(page, { renderer: "venn", code: JSON.stringify(venn) });
  const frame = await expectRendered(page);
  const regions = await frame.locator("canvas").evaluate((c) => {
    const chart = (window as unknown as { Chart: { getChart(c: Element): { data: { datasets: { data: { sets: string[]; value: number }[] }[] } } } }).Chart.getChart(c);
    return Object.fromEntries(chart.data.datasets[0].data.map((d) => [d.sets.join("&"), d.value]));
  });
  expect(regions).toEqual({
    Python: 60, // 120 − 40 − 30 + 10
    SQL: 35, // 90 − 40 − 25 + 10
    JavaScript: 55, // 100 − 30 − 25 + 10
    "Python&SQL": 30,
    "Python&JavaScript": 20,
    "SQL&JavaScript": 15,
    "Python&SQL&JavaScript": 10,
  });
});

test("sequence diagram: frames, notes, numbering and focus", async ({ page }) => {
  await openEditor(page, { renderer: "sequence", code: JSON.stringify(sequence) });
  const frame = await expectRendered(page);
  await expect(frame.locator(".chartai-seq-actor")).toHaveCount(4);
  await expect(frame.locator(".chartai-seq-frame")).toHaveCount(2);
  await expect(frame.locator(".chartai-seq-divider")).toContainText("wrong password");
  await expect(frame.locator(".chartai-seq-note")).toHaveText("bcrypt compare");
  await expect(frame.locator(".chartai-seq-msg-label").first()).toHaveText("1. Submit email and password");
  await expect(frame.locator(".chartai-seq-self")).toHaveCount(1);
  // Clicking a participant dims messages that don't involve it.
  await frame.locator(".chartai-seq-actor", { hasText: "Database" }).click();
  await expect(frame.locator(".chartai-seq-msg:not(.is-dim)")).toHaveCount(2);
});

test("sequence diagram reports a clear error for bad steps", async ({ page }) => {
  await openEditor(page, { renderer: "sequence", code: JSON.stringify({ steps: [{ from: "a", text: "hi" }] }) });
  await page.waitForSelector('iframe[title="Chart preview"]', { state: "attached" });
  await expect(page.getByLabel("Rendering chart")).toHaveCount(0, { timeout: 30_000 });
  const frame = page.frameLocator('iframe[title="Chart preview"]');
  await expect(frame.locator("#chart-error")).toContainText('step 1 is missing "from" or "to"');
});
