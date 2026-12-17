# ChartAI

Describe a chart in plain language, or upload / paste data (CSV, TSV, Excel, ODS, JSON), and ChartAI uses Google Gemini to build an interactive visual — data charts, maps, 3D plots, flowcharts, mind maps, data tables and more. Refine it in a chat, roll back to earlier versions, customize palette / background / font, and export a PNG.

## Tech stack

- Next.js 16 (App Router, Turbopack) · React 19 · TypeScript 6
- Tailwind CSS 4
- Google Gen AI SDK (`@google/genai`) — default model `gemini-4-hydrogen`
- Interactive renderers, loaded on demand in a sandboxed iframe (see below)

## How charts are generated

The model first picks the renderer that fits the request, then writes the chart for it:

| Renderer | Library | Used for |
| --- | --- | --- |
| `echarts` | ECharts 6 + echarts-gl + echarts-wordcloud | Most data charts, maps, 3D, word clouds |
| `plotly` | Plotly.js | Scientific / statistical plots, 3D surfaces, contours |
| `diagram` | Cytoscape.js + ELK auto-layout | Flowcharts, org charts, mind maps, trees, networks (JSON spec: nodes + edges, no manual coordinates) |
| `table` | Tabulator | Sortable, searchable data tables with formatted columns |
| `timeline` | vis-timeline | Timelines, roadmaps, project schedules and Gantt charts (JSON spec: events / tasks with dates) |
| `html` | An approved library (Chart.js, Leaflet, three.js, …) | Last resort for what the templates can't express (Venn diagrams, KPI dashboards, street maps, 3D scenes) |

Every generated chart is rendered off-screen first. If it throws, the error goes back to the model and it fixes its own code (up to 2 rounds) before you see it. Libraries are pinned in `public/sandbox/runtime.js`.

## Run locally

**Prerequisites:** Node.js 20.9+ (Node 22 LTS recommended)

1. Install dependencies: `npm install`
2. Start the dev server: `npm run dev`, then open http://localhost:3000
3. Enter your Gemini API key when prompted (get one at [Google AI Studio](https://aistudio.google.com/apikey)).
   The key is kept in `sessionStorage` and sent only from your browser to Google's API.

Optional: copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_GEMINI_MODEL` to use a different Gemini model.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build (`output: "standalone"`) |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |

## Notes

- Charts, conversation and chart defaults are stored in the browser's `localStorage`.
- AI-generated chart code runs inside an iframe without `allow-same-origin`, so it cannot access the app's storage or API key.
- The chart sandbox loads its chart libraries and map data from public CDNs (jsDelivr), so the browser needs internet access.
