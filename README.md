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
| `dashboard` | ECharts sparklines and small charts | KPI dashboards: metric cards with change, targets and trends (JSON spec) |
| `venn` | Chart.js + chartjs-chart-venn | Venn / Euler diagrams for 2–5 sets (JSON spec: members, or set and overlap sizes) |
| `sequence` | Built-in DOM layout | Sequence diagrams: calls between systems, with replies, notes and loop / alt frames (JSON spec) |
| `html` | An approved library (Chart.js, Leaflet, three.js, …) | Last resort for what the templates can't express (street maps, 3D scenes) |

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
| `npm run vendor` | Copy the sandbox's chart libraries and map data from `node_modules` into `public/sandbox/vendor` (runs automatically before `dev` and `build`) |
| `npm run test:e2e` | Playwright end-to-end tests against the production build (run `npm run build` first) |

## Tests

`e2e/` holds Playwright tests for every renderer, the generation pipeline (with a mocked Gemini API, so no key is needed), the self-repair loop, export, rollback, the mobile layout and the CDN fallback. Every test blocks requests to other hosts and fails if the app tries to reach one, so the suite also proves that the app works without any CDN.

```bash
npm run build
npx playwright install chromium   # once
npm run test:e2e
```

GitHub Actions (`.github/workflows/ci.yml`) runs lint, type-check, build and the e2e suite on every push to `main` and on pull requests.

## Notes

- Charts, conversation and chart defaults are stored in the browser's `localStorage`.
- AI-generated chart code runs inside an iframe without `allow-same-origin`, so it cannot access the app's storage or API key. The sandbox page also has a Content Security Policy that only allows the app's own files (plus the jsDelivr fallback and OpenStreetMap tiles), so a chart opened from someone else's link cannot send data anywhere.
- **Share links** carry the whole chart, compressed, in the URL fragment (`/#c=…`). No server or database is involved, the fragment is never sent to the server, and the person opening the link doesn't need an API key.
- **Data view**: the chart's JSON spec or code can be edited and re-drawn directly, without another AI request.
- **Faster replies**: the reply text streams in while the chart is generated, and the web-search step is skipped for diagrams of a described process and for edits of the current chart.
- The app serves the sandbox's chart libraries and map data itself (`public/sandbox/vendor`, versioned folders cached as immutable). jsDelivr is only a fallback if a local file fails to load. To upgrade a library, bump it in `package.json` and update its version in `public/sandbox/runtime.js` (and `lib/prompts.ts` / `public/sandbox/index.html` for the free-form libraries); the build fails if a referenced file is missing.
- Calls to the Gemini API go straight from the browser to Google, so users need to be able to reach `generativelanguage.googleapis.com`.

## License

[MIT](LICENSE). Third-party libraries and map data served by the app keep their own licenses — see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). World and country map data: [echarts-countries-js](https://github.com/chfw/echarts-countries-js) (ODbL), based on Natural Earth.
