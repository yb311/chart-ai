# Third-party notices

ChartAI's own code is MIT-licensed (see [LICENSE](LICENSE)). The deployed app also serves
the following third-party libraries and data to the browser. They are not stored in this
repository: `npm run vendor` copies them from `node_modules` into `public/sandbox/vendor`
at build time. Each keeps its own license; the full texts are in the respective packages.

## Map data

| Data | Source | License |
| --- | --- | --- |
| World and country maps (`vendor/maps/new-world.geojson`, `vendor/maps/countries/*`) | [echarts-countries-js](https://github.com/chfw/echarts-countries-js) by C.W. (chfw), based on [pissang/starbucks](https://github.com/pissang/starbucks) and [Natural Earth](https://www.naturalearthdata.com/) | [ODC Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| China and province maps (`vendor/maps/china.json`, `vendor/maps/world.json`, `vendor/maps/province/*`) | [echarts-map](https://www.npmjs.com/package/echarts-map) (derived from Apache ECharts map data) | No license declared by the package |
| Street map tiles (only in free-form Leaflet charts, loaded live) | © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors | ODbL 1.0 (data), tile usage per the [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) |

The map data used by echarts-countries-js is made available under the Open Database License:
http://opendatacommons.org/licenses/odbl/1.0/. Any rights in individual contents of the
database are licensed under the Database Contents License: http://opendatacommons.org/licenses/dbcl/1.0/

## Libraries

| Library | Version | License |
| --- | --- | --- |
| [Apache ECharts](https://echarts.apache.org/) | 6.1.0 | Apache-2.0 |
| [echarts-gl](https://github.com/ecomfe/echarts-gl) | 2.1.0 | MIT |
| [echarts-wordcloud](https://github.com/ecomfe/echarts-wordcloud) | 2.1.0 | ISC |
| [jQuery](https://jquery.com/) | 4.1.0 | MIT |
| [Plotly.js](https://plotly.com/javascript/) (plotly.js-dist-min) | 4.3.1 | MIT |
| [Cytoscape.js](https://js.cytoscape.org/) | 3.35.1 | MIT |
| [elkjs](https://github.com/kieler/elkjs) | 0.12.2 | EPL-2.0 OR GPL-3.0-or-later (used unmodified) |
| [cytoscape-elk](https://github.com/cytoscape/cytoscape.js-elk) | 2.4.0 | MIT |
| [Tabulator](https://tabulator.info/) | 6.7.1 | MIT |
| [vis-timeline](https://github.com/visjs/vis-timeline) | 8.6.0 | Apache-2.0 OR MIT |
| [html-to-image](https://github.com/bubkoo/html-to-image) | 1.11.13 | MIT |
| [Chart.js](https://www.chartjs.org/) | 4.6.3 | MIT |
| [chartjs-chart-venn](https://github.com/upsetjs/chartjs-chart-venn) | 4.3.7 | MIT |
| [Leaflet](https://leafletjs.com/) | 1.9.4 | BSD-2-Clause |
| [three.js](https://threejs.org/) | 0.187.0 | MIT |

The app itself is built with Next.js, React, Tailwind CSS, lucide-react, @google/genai,
SheetJS (xlsx) and other npm packages listed in `package.json`, each under its own license
(MIT, Apache-2.0, ISC or similar).
