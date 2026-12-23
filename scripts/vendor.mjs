#!/usr/bin/env node
/**
 * Copy the chart libraries and map data the sandbox uses from node_modules into
 * public/sandbox/vendor, so the app serves them itself instead of relying on a
 * third-party CDN (jsDelivr is slow or blocked in some regions).
 *
 * Folders are versioned (vendor/echarts@6.1.0/...) so they can be cached forever.
 * Runs automatically before `dev` and `build`. Afterwards it checks that every
 * vendor path referenced by the sandbox and the AI prompt exists, and fails
 * otherwise (e.g. a package was upgraded without updating the references).
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const nm = join(root, "node_modules");
const out = join(root, "public", "sandbox", "vendor");

function version(pkg) {
  return JSON.parse(readFileSync(join(nm, pkg, "package.json"), "utf8")).version;
}

/** [package, [[source relative to the package, target relative to vendor/<pkg>@<version>]]] */
const LIBS = [
  ["echarts", [["dist/echarts.min.js", "echarts.min.js"]]],
  ["echarts-gl", [["dist/echarts-gl.min.js", "echarts-gl.min.js"]]],
  ["echarts-wordcloud", [["dist/echarts-wordcloud.min.js", "echarts-wordcloud.min.js"]]],
  ["jquery", [["dist/jquery.min.js", "jquery.min.js"]]],
  ["plotly.js-dist-min", [["plotly.min.js", "plotly.min.js"]]],
  ["cytoscape", [["dist/cytoscape.min.js", "cytoscape.min.js"]]],
  ["elkjs", [["lib/elk.bundled.js", "elk.bundled.js"]]],
  ["cytoscape-elk", [["dist/cytoscape-elk.js", "cytoscape-elk.js"]]],
  ["tabulator-tables", [
    ["dist/js/tabulator.min.js", "tabulator.min.js"],
    ["dist/css/tabulator_simple.min.css", "tabulator_simple.min.css"],
  ]],
  ["vis-timeline", [
    ["standalone/umd/vis-timeline-graph2d.min.js", "vis-timeline-graph2d.min.js"],
    ["styles/vis-timeline-graph2d.min.css", "vis-timeline-graph2d.min.css"],
  ]],
  ["html-to-image", [["dist/html-to-image.js", "html-to-image.js"]]],
  // Libraries the AI may use in free-form ("html") charts
  ["chart.js", [["dist/chart.umd.min.js", "chart.umd.min.js"]]],
  ["chartjs-chart-venn", [["build/index.umd.min.js", "index.umd.min.js"]]],
  ["leaflet", [
    ["dist/leaflet.js", "leaflet.js"],
    ["dist/leaflet.css", "leaflet.css"],
    ["dist/images", "images"],
  ]],
  ["three", [
    ["build/three.module.js", "three.module.js"],
    ["build/three.core.js", "three.core.js"],
    ["examples/jsm/controls", "addons/controls"],
  ]],
];

/** Map data for ECharts (GeoJSON and registerMap scripts). */
const MAPS = [
  ["echarts-map", "json/china.json", "china.json"],
  ["echarts-map", "json/world.json", "world.json"],
  ["echarts-map", "json/province", "province"],
  ["echarts-countries-js", "new-world.geojson", "new-world.geojson"],
  ["echarts-countries-js", "echarts-countries-js", "countries"],
];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const manifest = {};
for (const [pkg, files] of LIBS) {
  const v = version(pkg);
  const dir = join(out, `${pkg}@${v}`);
  for (const [from, to] of files) {
    const src = join(nm, pkg, from);
    if (!existsSync(src)) throw new Error(`vendor: missing ${pkg}/${from} — did the package layout change?`);
    cpSync(src, join(dir, to), { recursive: true });
  }
  manifest[pkg] = v;
}

const mapDir = join(out, "maps");
for (const [pkg, from, to] of MAPS) {
  const src = join(nm, pkg, from);
  if (!existsSync(src)) throw new Error(`vendor: missing ${pkg}/${from}`);
  cpSync(src, join(mapDir, to), { recursive: true });
  manifest[pkg] = version(pkg);
}
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

// Every "vendor/..." path referenced by the sandbox or the prompt must exist.
const referencing = [
  "public/sandbox/runtime.js",
  "public/sandbox/index.html",
  "public/sandbox/renderers/echarts.js",
  "lib/prompts.ts",
];
const missing = [];
for (const file of referencing) {
  const text = readFileSync(join(root, file), "utf8");
  for (const m of text.matchAll(/vendor\/([\w.@-]+\/[\w./@-]*[\w])/g)) {
    const rel = m[1];
    if (rel.includes("${") || rel.endsWith("/")) continue;
    if (!existsSync(join(out, rel))) missing.push(`${file}: vendor/${rel}`);
  }
}
// runtime.js builds its paths with lib('<package>@<version>', '<file>', ...)
const runtime = readFileSync(join(root, "public/sandbox/runtime.js"), "utf8");
for (const m of runtime.matchAll(/lib\('([^']+)',\s*'([^']+)'/g)) {
  if (!existsSync(join(out, m[1], m[2]))) missing.push(`public/sandbox/runtime.js: vendor/${m[1]}/${m[2]}`);
}
if (missing.length) {
  throw new Error(`vendor: referenced files are missing (update the versions in these files):\n  ${missing.join("\n  ")}`);
}

const count = readdirSync(out).length - 1;
console.log(`vendor: copied ${count} entries to public/sandbox/vendor`);
