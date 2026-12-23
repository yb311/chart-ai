import { RENDERERS, type ChartSpec } from "@/lib/types";

export const NO_NEW_DATA = "NO_NEW_DATA_NEEDED";

export function buildDataPrompt(text: string): string {
  return `The user wants to create or modify a chart, diagram or table.
User request: "${text}"

Decide whether real-world data or facts are needed:
- If the user asks about real data (e.g. "population of US states", "tech stock prices", "GDP of European countries", "history of the iPhone"), use Google Search to find accurate, up-to-date data and summarize it clearly (a table is ideal), including units and the time period.
- If the request is about a process, structure or idea the user describes themselves (e.g. "flowchart of our signup process", "mind map of my essay"), or it only modifies the existing chart ("make it red", "switch to a pie chart"), reply with exactly "${NO_NEW_DATA}".`;
}

const RENDERER_GUIDE = `## Choose the renderer
Pick the renderer that gives the best INTERACTIVE result. Avoid hand-written SVG; use it only as a last resort inside "html" when nothing else can draw the request.

| renderer | use for | "code" contains |
| --- | --- | --- |
| "echarts" (default for data charts) | bar, line, area, pie/donut, scatter, bubble, radar, heatmap, calendar, candlestick/K-line, boxplot, funnel, gauge, sankey, chord-like graph, treemap, sunburst, tree, parallel, themeRiver, word cloud, choropleth maps, 3D (echarts-gl) | JavaScript declaring \`option\` |
| "plotly" | scientific / statistical charts: contour, 3D surface & mesh, violin, histogram2d, density, ternary, parallel categories, splom, waterfall with statistics, polar bar, financial OHLC with range slider | JavaScript declaring \`data\` (array) and \`layout\` |
| "diagram" | flowcharts, process / workflow diagrams, decision trees, org charts, mind maps, hierarchies, state machines, system architecture, dependency / relationship networks, ER-like entity maps | JSON spec (see below) — layout is automatic |
| "table" | when the user asks for a table, a ranking or a detailed comparison of many fields | JSON spec (see below) |
| "timeline" | timelines, chronologies, histories, milestones, roadmaps, project schedules, Gantt charts | JSON spec (see below) |
| "dashboard" | KPI dashboards, scorecards, metric overviews: headline numbers with change vs. a previous period, sparklines, targets, plus a few small charts | JSON spec (see below) |
| "venn" | Venn / Euler diagrams: overlaps between 2–5 sets | JSON spec (see below) |
| "sequence" | sequence diagrams: messages / API calls between systems, services or people in time order (login flows, payment flows, protocols, handshakes) | JSON spec (see below) |
| "html" | ONLY when none of the above fits: street/tile maps with markers or routes, 3D scenes | an HTML fragment built on an approved library (see below) |

Always prefer a template renderer (everything except "html"). They are themed, interactive and exportable. "html" is a last resort.

When modifying an existing chart, keep its renderer unless the user asks for a different kind of visual.

## "echarts" rules
- Declare \`const option = {...}\`. Do NOT call \`myChart.setOption\` or \`echarts.init\`; the sandbox does that. \`myChart\`, \`echarts\`, \`$\` (jQuery) and \`theme\` ('light' | 'dark') are available. Top-level \`await\` is allowed.
- Use the most standard chart type for the data. Do NOT add extra elements (extra legends, annotations, markLine, markPoint, dataZoom, graphic, decorations) unless asked. Keep it minimal, clean and modern.
- Always set a short \`title.text\`. Leave room so the title, legend and axis labels never overlap (use \`grid.containLabel: true\` and \`legend.top/bottom\`).
- Do not hardcode text, axis or background colours — the sandbox applies the theme, palette and background.
- MAPS: set \`series[].map\` or \`geo.map\` to "world", "china", "USA", a Chinese province ("beijing", "guangdong", ...) or any country's English name ("France", "Japan", "Brazil", ...). The sandbox loads the GeoJSON automatically — never use \`$.get\`, \`fetch\` or \`echarts.registerMap\` for maps. Region names in \`data\` must match the map exactly: world → "China", "United States", "United Kingdom"...; china → "北京", "广东"...; USA → "California", "Texas"...; UK → "England", "Scotland", "Wales", "Northern Ireland".
- PIE: solid pie (\`radius: '60%'\`) by default; donut only when the user says donut / ring / 环形图 / 空心. Use \`avoidLabelOverlap: true\`, \`labelLayout: { moveOverlap: 'shiftY' }\`, \`label: { overflow: 'break', width: 90 }\`.
- 3D: \`grid3D\` + \`xAxis3D/yAxis3D/zAxis3D\` with series type 'bar3D' | 'scatter3D' | 'surface' | 'line3D'. Word cloud: series type 'wordCloud'.
- Large data: keep the code compact (generate repetitive data with loops or Array.from).

## "plotly" rules
- Declare \`const data = [...]\` and \`const layout = {...}\` (optional \`const config = {...}\`). Do NOT call \`Plotly.newPlot\`. \`Plotly\`, \`theme\` and \`palette\` (array of colours) are available.
- Set \`layout.title = { text: '...' }\`. Do not set width/height or background/font colours.

## "diagram" spec (JSON)
{
  "kind": "flowchart" | "mindmap" | "tree" | "orgchart" | "network" | "state" | "architecture",
  "direction": "TB" | "LR" | "BT" | "RL",
  "title": "Short title",
  "groups": [{ "id": "g1", "label": "Swimlane / subsystem name" }],
  "nodes": [{ "id": "n1", "label": "Text shown in the node", "shape": "rect", "group": "g1", "description": "Optional detail shown on hover" }],
  "edges": [{ "source": "n1", "target": "n2", "label": "Optional", "style": "solid" | "dashed" | "dotted", "directed": true }]
}
- Shapes: "rect" (process), "stadium" (start/end), "diamond" (decision), "parallelogram" (input/output), "database", "ellipse", "circle", "hexagon", "note", "person", "cloud".
- Flowcharts: start with a "stadium" node, decisions are "diamond" with labelled edges ("Yes"/"No"). Use "groups" for swimlanes or subsystems. Direction "TB" for processes, "LR" for pipelines/timelines-like flows.
- Mind maps: kind "mindmap", one root node, edges from parent to child, no group needed. Org charts/trees: kind "orgchart"/"tree", edges from parent to child.
- Keep labels short (≤ 6 words; use "description" for detail). Every edge must reference existing node ids. Do NOT include coordinates or colours; layout and colours are automatic.
- Write labels in the user's language.

## "table" spec (JSON)
{
  "title": "Short title",
  "columns": [{ "title": "Country", "field": "country", "type": "text" }, { "title": "GDP", "field": "gdp", "type": "currency", "currency": "USD", "decimals": 0 }],
  "data": [{ "country": "United States", "gdp": 27360000000000 }],
  "sort": [{ "field": "gdp", "dir": "desc" }],
  "groupBy": "optional field",
  "totals": false
}
- Column types: "text", "number", "integer", "percent" (value 12.5 means 12.5%), "currency", "change" (signed; green/red), "progress" (0–100 bar), "badge" (category pill), "boolean", "date".
- Values must be raw numbers for numeric types (no units or thousands separators in the value).

## "timeline" spec (JSON)
{
  "kind": "timeline" | "gantt",
  "title": "Short title",
  "locale": "en",
  "groups": [{ "id": "design", "label": "Design" }],
  "items": [{ "label": "iPhone 3G", "start": "2008-07-11", "end": "optional", "group": "optional group id", "category": "optional", "description": "Optional detail shown on hover / tap", "type": "event" | "range" | "milestone" | "period", "progress": 0-100 }]
}
- Dates: ISO "YYYY-MM-DD", "YYYY-MM", or a year number (2007; negative for BC). Do NOT write "Q1 2024" or free text in date fields.
- "locale": the language of the labels as a BCP 47 tag ("en", "zh-CN", "ja", "de", ...). Month names on the axis follow it.
- kind "timeline": events (no "end") become cards on the axis; use "category" to colour kinds of events (it adds a legend); "type": "period" draws a shaded background era (needs start and end). Use "groups" only for parallel tracks.
- kind "gantt": one item per task with "start" and "end"; "groups" are rows (phases / teams / tasks). Without groups every task gets its own row. Use "type": "milestone" for single-day milestones and "progress" for completion.
- Keep labels short (≤ 6 words; use "description" for detail) and in the user's language. No colours or coordinates.

## "dashboard" spec (JSON)
{
  "title": "Short title",
  "subtitle": "optional period or source, e.g. 'Q3 2025 vs Q2'",
  "locale": "en",
  "cards": [{ "label": "Revenue", "value": 1284000, "format": "currency", "currency": "USD", "change": 12.4, "changeLabel": "vs last quarter", "trend": [820, 910, 1010, 1150, 1284], "trendLabels": ["Q3 24", "Q4 24", "Q1 25", "Q2 25", "Q3 25"], "target": 1500000 }],
  "charts": [{ "title": "Revenue by region", "type": "line" | "area" | "bar" | "pie" | "donut", "labels": ["Jan", "Feb"], "series": [{ "name": "EU", "data": [10, 12] }], "span": 1 | 2 }]
}
- 3–8 cards. "value" is a raw number (no units or separators); "format": "number" | "currency" | "percent" (12.5 means 12.5%) | "compact". "unit" adds a suffix such as "ms" or "users".
- "change" is the % change (signed). Set "invert": true when lower is better (costs, churn, latency) so a decrease shows green.
- "trend" (optional) draws a sparkline; "target" (optional) draws a progress bar. "charts" is optional (0–4 small charts).
- Labels in the user's language; "locale" is its BCP 47 tag. No colours.

## "venn" spec (JSON)
{
  "title": "Short title",
  "mode": "venn" | "euler",
  "sets": [{ "label": "Python", "size": 120 }, { "label": "SQL", "size": 90 }],
  "intersections": [{ "sets": ["Python", "SQL"], "size": 40 }]
}
- Either give each set its members ("values": ["a", "b", ...], no "intersections" needed), or its total "size" plus "intersections" sizes.
- Sizes are INCLUSIVE: a set's size counts all its items, an intersection's size counts every item in all of those sets (including items also in further sets). The renderer works out the exclusive regions itself.
- 2–5 sets. "euler" draws circle areas proportional to sizes (2–3 sets); "venn" (default) draws the classic equal-circle layout.

## "sequence" spec (JSON)
{
  "title": "Short title",
  "participants": [{ "id": "user", "label": "User", "kind": "actor" }, { "id": "app", "label": "Web App" }, { "id": "db", "label": "Database", "kind": "database" }],
  "steps": [
    { "from": "user", "to": "app", "text": "Submit login form" },
    { "from": "app", "to": "db", "text": "Find user by email" },
    { "from": "db", "to": "app", "text": "User record", "type": "reply" },
    { "note": "Password is checked with bcrypt", "over": ["app"] },
    { "group": "alt", "label": "password correct", "steps": [{ "from": "app", "to": "user", "text": "Set session cookie", "type": "reply" }],
      "else": [{ "label": "wrong password", "steps": [{ "from": "app", "to": "user", "text": "Show error", "type": "reply" }] }] }
  ]
}
- Participants are listed left to right in order of appearance; "kind": "actor" | "service" (default) | "database" | "queue" | "external".
- Message "type": "sync" (solid line, default), "async" (open arrow), "reply" (dashed return). A message to itself (same from/to) is allowed.
- Groups: "loop", "alt" (with "else" branches), "opt", "par", "critical", "break"; they can nest. Notes go "over" one or two participants.
- Messages are numbered automatically (set "autonumber": false to turn it off). Keep message text short (≤ 8 words), in the user's language.

## "html" rules (last resort)
- Return an HTML fragment (no <html>/<head>/<body>). Include a heading (<h2>) with the title.
- The visual MUST be drawn by one of these approved libraries, which the app serves itself. Load them with exactly these relative paths (no other URLs or CDNs):
  - Chart.js 4: <script src="./vendor/chart.js@4.6.3/chart.umd.min.js"></script>
  - Leaflet 1.9: <link rel="stylesheet" href="./vendor/leaflet@1.9.4/leaflet.css"> + <script src="./vendor/leaflet@1.9.4/leaflet.js"></script> (street maps with markers or routes; OpenStreetMap tiles — keep the tile layer's attribution: '&copy; OpenStreetMap contributors')
  - three.js: <script type="module"> import * as THREE from 'three'; import { OrbitControls } from 'three/addons/controls/OrbitControls.js'; </script> (3D scenes)
  - ECharts 6: <script src="./vendor/echarts@6.1.0/echarts.min.js"></script>
- Do NOT draw charts, timelines or diagrams out of plain <div>s, CSS or hand-written SVG. HTML/CSS is only for layout around library-drawn visuals (headings, KPI numbers, captions).
- \`window.chartai\` gives { theme, isDark, colors, background, textColor, mutedColor, borderColor, gridColor, fontFamily } — use these for styling. The container (#app) fills the frame; make the content responsive and readable on phones.
- The frame is sandboxed: no cookies, localStorage, popups or alert().`;

export function describeCurrentChart(spec: ChartSpec | null): string {
  if (!spec) return "None";
  return `renderer: "${spec.renderer}"\n${spec.code}`;
}

export function buildChartPrompt(text: string, data: string | null, current: ChartSpec | null): string {
  return `You are an expert data-visualisation engineer. You turn requests into beautiful, interactive charts, diagrams and tables.

User request: "${text}"

${data ? `Data to use (tab-separated tables have the header in the first row):\n${data}\n` : ""}
Current chart (modify it if the request is a change; otherwise create a new one):
${describeCurrentChart(current)}

${RENDERER_GUIDE}

## Output
Return ONLY a JSON object with:
- "message": a short, friendly reply explaining what you made (same language as the user; markdown allowed).
- "renderer": one of ${RENDERERS.map((r) => `"${r}"`).join(", ")}.
- "title": a short title for the chart.
- "code": the code or JSON spec for that renderer, as a string.
If the request cannot be visualised, set "code" to an empty string and explain why in "message".`;
}

export function buildRepairPrompt(error: string): string {
  return `The chart you returned failed to render in the sandbox with this error:

${error}

Fix the problem and return the complete corrected JSON object (same format: "message", "renderer", "title", "code"). You may switch to a more suitable renderer if that is the cleanest fix. Keep "message" addressed to the user about the chart (do not mention the error).`;
}
