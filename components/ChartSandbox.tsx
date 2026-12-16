"use client";

import React, { useEffect, useRef, useImperativeHandle, forwardRef, useState } from "react";

export interface ChartSandboxRef {
  exportImage: (type: 'png' | 'jpeg', bgColor: string) => void;
  resetZoom: () => void;
}

interface ChartSandboxProps {
  code: string | object;
  theme: string;
  palette?: string[];
  backgroundColor?: string;
  fontFamily?: string;
}

const ChartSandbox = forwardRef<ChartSandboxRef, ChartSandboxProps>(({ code, theme, palette, backgroundColor, fontFamily }, ref) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isReady, setIsReady] = useState(false);

  useImperativeHandle(ref, () => ({
    exportImage: (type, bgColor) => {
      iframeRef.current?.contentWindow?.postMessage({ action: 'export', type, bgColor }, '*');
    },
    resetZoom: () => {
      iframeRef.current?.contentWindow?.postMessage({ action: 'resetZoom' }, '*');
    }
  }));

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // Only accept messages from our own sandbox iframe
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = event.data;
      if (!data) return;
      if (data.type === 'iframeReady') {
        setIsReady(true);
      }
      if (data.type === 'exportResult' && typeof data.dataUrl === 'string' && data.dataUrl.startsWith('data:image/')) {
        const link = document.createElement('a');
        link.download = typeof data.filename === 'string' && data.filename ? data.filename : 'chart.png';
        link.href = data.dataUrl;
        link.click();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Latest customizations, read by the render effect without re-running it.
  const customizationsRef = useRef({ palette, backgroundColor, fontFamily });
  useEffect(() => {
    customizationsRef.current = { palette, backgroundColor, fontFamily };
  }, [palette, backgroundColor, fontFamily]);

  // Full re-render when the chart code or theme changes
  useEffect(() => {
    if (isReady && iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage({
        type: 'render',
        code,
        theme,
        ...customizationsRef.current,
      }, '*');
    }
  }, [isReady, code, theme]);

  // Lightweight update when only palette / background / font change
  const isFirstCustomization = useRef(true);
  useEffect(() => {
    if (!isReady) return;
    if (isFirstCustomization.current) {
      isFirstCustomization.current = false;
      return;
    }
    iframeRef.current?.contentWindow?.postMessage({
      type: 'updateCustomizations',
      palette,
      backgroundColor,
      fontFamily
    }, '*');
  }, [isReady, palette, backgroundColor, fontFamily]);

  return (
    <iframe
      ref={iframeRef}
      title="Chart preview"
      srcDoc={SANDBOX_HTML}
      style={{ width: '100%', height: '100%', border: 'none', display: isReady ? 'block' : 'none' }}
      // No allow-same-origin: AI-generated chart code runs in an opaque origin and
      // cannot read the app's storage (e.g. the Gemini API key).
      sandbox="allow-scripts allow-downloads"
    />
  );
});

ChartSandbox.displayName = 'ChartSandbox';
export default ChartSandbox;

const SANDBOX_HTML = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; }
          #chart-container { width: 100%; height: 100%; }
          #chart-error { position: absolute; inset: 0; display: none; }
          ::-webkit-scrollbar { width: 8px; height: 8px; }
          ::-webkit-scrollbar-track { background: transparent; }
          ::-webkit-scrollbar-thumb { background: rgba(156, 163, 175, 0.5); border-radius: 4px; }
          ::-webkit-scrollbar-thumb:hover { background: rgba(107, 114, 128, 0.8); }
        </style>
        <script src="https://cdn.jsdelivr.net/npm/echarts@6.1.0/dist/echarts.min.js"></script>
        <script src="https://cdn.jsdelivr.net/npm/echarts-gl@2.1.0/dist/echarts-gl.min.js"></script>
        <script src="https://cdn.jsdelivr.net/npm/echarts-wordcloud@2.1.0/dist/echarts-wordcloud.min.js"></script>
        <script src="https://cdn.jsdelivr.net/npm/jquery@4.1.0/dist/jquery.min.js"></script>
      </head>
      <body>
        <div id="chart-container"></div>
        <div id="chart-error"></div>
        <script>
          let myChart = null;
          let currentOption = null;
          let lastData = null;
          let isInternalSetOption = false;
          let originalSetOption = null;
          let renderSeq = 0;

          // Deep-copy plain objects/arrays (keeps functions such as formatters by reference)
          function cloneOption(value) {
            if (Array.isArray(value)) return value.map(cloneOption);
            if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
              const out = {};
              for (const k of Object.keys(value)) out[k] = cloneOption(value[k]);
              return out;
            }
            return value;
          }

          function clearError() {
            const el = document.getElementById('chart-error');
            el.style.display = 'none';
            el.innerHTML = '';
          }

          function runRender(seq) {
            isInternalSetOption = true;
            return applyCustomizationsAndRender(lastData, seq).then(() => {
              isInternalSetOption = false;
            }).catch(err => {
              isInternalSetOption = false;
              if (seq === renderSeq) showError(err);
            });
          }
          
          window.addEventListener('message', function(event) {
            const data = event.data;
            if (!data || (!data.type && !data.action)) return;
            
            if (data.type === 'render' || data.type === 'updateCustomizations') {
              lastData = Object.assign({}, lastData, data);
            }
            
            if (data.type === 'render') {
              const seq = ++renderSeq;
              clearError();
              currentOption = null;
              if (typeof echarts === 'undefined') {
                showError(new Error('Failed to load the chart library. Please check your network connection.'));
                return;
              }
              if (myChart) {
                myChart.dispose();
              }

              const dom = document.getElementById('chart-container');
              dom.innerHTML = '';
              myChart = echarts.init(dom, data.theme === 'dark' ? 'dark' : null, { renderer: 'canvas' });
              originalSetOption = myChart.setOption.bind(myChart);

              myChart.setOption = function(opt, notMerge) {
                if (isInternalSetOption) {
                  originalSetOption(opt, notMerge);
                } else if (seq === renderSeq) {
                  currentOption = opt;
                  runRender(seq);
                }
              };

              try {
                let parsedObject = null;
                if (typeof data.code === 'object' && data.code !== null) {
                  parsedObject = data.code;
                } else if (typeof data.code === 'string') {
                  try {
                    const maybe = JSON.parse(data.code);
                    if (maybe && typeof maybe === 'object') parsedObject = maybe;
                  } catch (_) {}
                }

                if (parsedObject) {
                  myChart.setOption(parsedObject, true);
                } else if (typeof data.code === 'string') {
                  let codeStr = data.code.trim();
                  if (codeStr.startsWith('{') && codeStr.endsWith('}')) {
                    codeStr = 'return (' + codeStr + ');';
                  } else {
                    codeStr = codeStr + '\\n;if (typeof option !== "undefined") return option; return null;';
                  }

                  const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
                  const fn = new AsyncFunction('myChart', 'echarts', '$', 'theme', codeStr);

                  fn(myChart, echarts, window.$, data.theme).then(option => {
                    if (seq !== renderSeq) return;
                    if (option) {
                      myChart.setOption(option, true);
                    } else if (!currentOption) {
                      showError(new Error('The chart code did not define an "option" variable.'));
                    }
                  }).catch(err => { if (seq === renderSeq) showError(err); });
                }
              } catch (error) {
                showError(error);
              }
            } else if (data.type === 'updateCustomizations') {
              if (myChart && currentOption) {
                runRender(renderSeq);
              }
            } else if (data.action === 'export') {
              if (myChart) {
                try {
                const url = myChart.getDataURL({
                    type: data.type || 'png',
                  pixelRatio: 2,
                  backgroundColor: data.bgColor
                });
                  const ext = (data.type === 'jpeg' ? 'jpg' : 'png');
                  let filename = 'chart.' + ext;
                  try {
                    const opt = myChart.getOption();
                    if (opt && opt.title) {
                      const t = Array.isArray(opt.title) ? opt.title[0] : opt.title;
                      if (t && t.text && typeof t.text === 'string') {
                        const safe = t.text.replace(/[\\\\/:*?"<>|]/g, '_').replace(/\\s+/g, ' ').trim();
                        if (safe) filename = safe + '.' + ext;
                      }
                    }
                  } catch (_) {}
                  window.parent.postMessage({ type: 'exportResult', dataUrl: url, filename: filename }, '*');
                } catch (e) {
                  console.error('Export failed:', e);
                }
              }
            } else if (data.action === 'resetZoom') {
              if (myChart) {
                myChart.dispatchAction({
                  type: "dataZoom",
                  start: 0,
                  end: 100,
                });
              }
            }
          });
          
          async function applyCustomizationsAndRender(data, seq) {
            const opt = cloneOption(currentOption);
            
            if (data.palette && data.palette.length > 0) {
              opt.color = data.palette;
              const colors = data.palette;

              // --- visualMap: heatmap, map, or any chart using visualMap ---
              if (opt.visualMap) {
                const wasArray = Array.isArray(opt.visualMap);
                const vms = wasArray ? opt.visualMap : [opt.visualMap];
                const mapped = vms.map(vm => {
                  const newVm = Object.assign({}, vm);
                  if (Array.isArray(newVm.pieces)) {
                    newVm.pieces = newVm.pieces.map(function(piece, i) {
                      return Object.assign({}, piece, { color: colors[i % colors.length] });
                    });
                  }
                  if (newVm.inRange && newVm.inRange.color) {
                    newVm.inRange = Object.assign({}, newVm.inRange, { color: colors.slice(0, newVm.inRange.color.length || colors.length) });
                  } else if (!newVm.pieces) {
                    newVm.inRange = newVm.inRange ? Object.assign({}, newVm.inRange, { color: colors }) : { color: colors };
                  }
                  if (newVm.outOfRange) {
                    newVm.outOfRange = Object.assign({}, newVm.outOfRange, { color: colors.slice(0, 2) });
                  }
                  return newVm;
                });
                opt.visualMap = wasArray ? mapped : (mapped[0] || opt.visualMap);
              }

              // --- series-level palette application ---
              if (opt.series) {
                opt.series = (Array.isArray(opt.series) ? opt.series : [opt.series]).map(function(s, idx) {
                  var newS = Object.assign({}, s);
                  var type = newS.type || '';

                  // ---- gauge: recolor axisLine color stops & progress ----
                  if (type === 'gauge') {
                    if (newS.axisLine && newS.axisLine.lineStyle && Array.isArray(newS.axisLine.lineStyle.color)) {
                      newS.axisLine = Object.assign({}, newS.axisLine);
                      newS.axisLine.lineStyle = Object.assign({}, newS.axisLine.lineStyle);
                      newS.axisLine.lineStyle.color = newS.axisLine.lineStyle.color.map(function(stop, i) {
                        return [stop[0], colors[i % colors.length]];
                      });
                    }
                    if (newS.progress && newS.progress.itemStyle) {
                      newS.progress = Object.assign({}, newS.progress);
                      newS.progress.itemStyle = Object.assign({}, newS.progress.itemStyle, { color: colors[idx % colors.length] });
                    }
                    if (newS.itemStyle) {
                      newS.itemStyle = Object.assign({}, newS.itemStyle, { color: colors[idx % colors.length] });
                    }
                    return newS;
                  }

                  // ---- candlestick: map palette to up/down colors ----
                  if (type === 'candlestick') {
                    newS.itemStyle = Object.assign({}, newS.itemStyle || {});
                    newS.itemStyle.color = colors[0];
                    newS.itemStyle.color0 = colors[1 % colors.length];
                    newS.itemStyle.borderColor = colors[0];
                    newS.itemStyle.borderColor0 = colors[1 % colors.length];
                    return newS;
                  }

                  // ---- heatmap / map: colors come from visualMap, skip series color changes ----
                  if (type === 'heatmap' || type === 'map') {
                    return newS;
                  }

                  // ---- treemap: update levels[].color and top-level color ----
                  if (type === 'treemap') {
                    delete newS.color;
                    if (Array.isArray(newS.levels)) {
                      newS.levels = newS.levels.map(function(lv) {
                        var newLv = Object.assign({}, lv);
                        if (newLv.color || newLv.colorMappingBy) {
                          newLv.color = colors;
                        }
                        if (newLv.itemStyle && newLv.itemStyle.color) {
                          newLv.itemStyle = Object.assign({}, newLv.itemStyle);
                          delete newLv.itemStyle.color;
                        }
                        return newLv;
                      });
                    }
                    if (Array.isArray(newS.data)) {
                      newS.data = newS.data.map(function(d, i) {
                        if (d && typeof d === 'object') {
                          var newD = Object.assign({}, d);
                          if (newD.itemStyle && newD.itemStyle.color) {
                            newD.itemStyle = Object.assign({}, newD.itemStyle, { color: colors[i % colors.length] });
                          }
                          return newD;
                        }
                        return d;
                      });
                    }
                    return newS;
                  }

                  // ---- sunburst: update levels[].itemStyle.color ----
                  if (type === 'sunburst') {
                    delete newS.color;
                    if (Array.isArray(newS.levels)) {
                      newS.levels = newS.levels.map(function(lv) {
                        var newLv = Object.assign({}, lv);
                        if (newLv.itemStyle && newLv.itemStyle.color) {
                          newLv.itemStyle = Object.assign({}, newLv.itemStyle);
                          delete newLv.itemStyle.color;
                        }
                        return newLv;
                      });
                    }
                    function recolorSunburstData(items) {
                      if (!Array.isArray(items)) return items;
                      return items.map(function(d, i) {
                        if (!d || typeof d !== 'object') return d;
                        var newD = Object.assign({}, d);
                        if (newD.itemStyle && newD.itemStyle.color) {
                          newD.itemStyle = Object.assign({}, newD.itemStyle, { color: colors[i % colors.length] });
                        }
                        if (Array.isArray(newD.children)) {
                          newD.children = recolorSunburstData(newD.children);
                        }
                        return newD;
                      });
                    }
                    if (Array.isArray(newS.data)) {
                      newS.data = recolorSunburstData(newS.data);
                    }
                    return newS;
                  }

                  // ---- pie / funnel: each data item gets its own color ----
                  if (type === 'pie' || type === 'funnel') {
                    newS.colorBy = 'data';
                  }

                  // ---- general: bar, line, scatter, radar, graph, sankey, etc. ----
                  delete newS.color;
                  if (newS.itemStyle) { newS.itemStyle = Object.assign({}, newS.itemStyle); delete newS.itemStyle.color; }
                  if (newS.lineStyle) { newS.lineStyle = Object.assign({}, newS.lineStyle); delete newS.lineStyle.color; }
                  if (newS.areaStyle) { newS.areaStyle = Object.assign({}, newS.areaStyle); delete newS.areaStyle.color; }
                  if (newS.emphasis && newS.emphasis.itemStyle) {
                    newS.emphasis = Object.assign({}, newS.emphasis);
                    newS.emphasis.itemStyle = Object.assign({}, newS.emphasis.itemStyle);
                    delete newS.emphasis.itemStyle.color;
                  }

                  if (newS.markLine && colors.length > 0) {
                    newS.markLine = Object.assign({}, newS.markLine);
                    if (!newS.markLine.lineStyle) newS.markLine.lineStyle = {};
                    newS.markLine.lineStyle = Object.assign({}, newS.markLine.lineStyle, { color: colors[idx % colors.length] || colors[0] });
                    if (newS.markLine.label && !newS.markLine.label.color) newS.markLine.label.color = colors[idx % colors.length] || colors[0];
                    if (Array.isArray(newS.markLine.data)) {
                      newS.markLine.data = newS.markLine.data.map(function(m, i) {
                        if (m && typeof m === 'object') {
                          var nm = Object.assign({}, m);
                          if (nm.lineStyle && !nm.lineStyle.color) nm.lineStyle = Object.assign({}, nm.lineStyle, { color: colors[i % colors.length] || colors[0] });
                          return nm;
                        }
                        return m;
                      });
                    }
                  }
                  if (newS.markPoint && colors.length > 0) {
                    newS.markPoint = Object.assign({}, newS.markPoint);
                    if (!newS.markPoint.itemStyle) newS.markPoint.itemStyle = {};
                    newS.markPoint.itemStyle = Object.assign({}, newS.markPoint.itemStyle, { color: colors[idx % colors.length] || colors[0] });
                  }

                  if ((type === 'pie' || type === 'funnel') && Array.isArray(newS.data)) {
                    newS.data = newS.data.map(function(d) {
                      if (d && typeof d === 'object') {
                        var newD = Object.assign({}, d);
                        delete newD.color;
                        if (newD.itemStyle) { newD.itemStyle = Object.assign({}, newD.itemStyle); delete newD.itemStyle.color; }
                        return newD;
                      }
                      return d;
                    });
                  }
                  return newS;
                });
              }
            }
            
            var effectiveBg = data.backgroundColor && data.backgroundColor !== 'transparent'
              ? data.backgroundColor
              : (data.theme === 'dark' ? '#1e232d' : '#ffffff');
            opt.backgroundColor = effectiveBg;
            document.body.style.backgroundColor = effectiveBg;
            
            function isLightBg(hex) {
              if (!hex || typeof hex !== 'string') return false;
              hex = hex.replace(/^#/, '');
              if (hex.length === 3) hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
              var r = parseInt(hex.slice(0,2), 16) / 255, g = parseInt(hex.slice(2,4), 16) / 255, b = parseInt(hex.slice(4,6), 16) / 255;
              var luminance = 0.2126*r + 0.7152*g + 0.0722*b;
              return luminance > 0.5;
            }
            var textColor = isLightBg(effectiveBg) ? '#374151' : '#e5e7eb';
            var axisLineColor = isLightBg(effectiveBg) ? '#9ca3af' : '#4b5563';
            var splitLineColor = isLightBg(effectiveBg) ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)';
            opt.textStyle = Object.assign({}, opt.textStyle || {}, { fontFamily: data.fontFamily || (opt.textStyle && opt.textStyle.fontFamily), color: textColor });
            if (opt.title) {
              var titles = Array.isArray(opt.title) ? opt.title : [opt.title];
              titles.forEach(function(t) { if (t && !t.textStyle) t.textStyle = {}; if (t && t.textStyle) t.textStyle.color = t.textStyle.color || textColor; });
              opt.title = titles.length === 1 ? titles[0] : titles;
            }
            ['xAxis', 'yAxis'].forEach(function(axisKey) {
              if (!opt[axisKey]) return;
              var axes = Array.isArray(opt[axisKey]) ? opt[axisKey] : [opt[axisKey]];
              axes.forEach(function(ax) {
                if (!ax) return;
                if (ax.axisLine && !ax.axisLine.lineStyle) ax.axisLine.lineStyle = {};
                if (ax.axisLine && ax.axisLine.lineStyle) ax.axisLine.lineStyle.color = ax.axisLine.lineStyle.color || axisLineColor;
                if (ax.axisTick && !ax.axisTick.lineStyle) ax.axisTick.lineStyle = {};
                if (ax.axisTick && ax.axisTick.lineStyle) ax.axisTick.lineStyle.color = ax.axisTick.lineStyle.color || axisLineColor;
                if (ax.splitLine && !ax.splitLine.lineStyle) ax.splitLine.lineStyle = {};
                if (ax.splitLine && ax.splitLine.lineStyle) ax.splitLine.lineStyle.color = ax.splitLine.lineStyle.color || splitLineColor;
                ax.axisLabel = Object.assign({}, ax.axisLabel || {}, { color: (ax.axisLabel && ax.axisLabel.color) || textColor });
                if (ax.nameTextStyle) ax.nameTextStyle.color = ax.nameTextStyle.color || textColor;
                else if (ax.name) ax.nameTextStyle = { color: textColor };
              });
              opt[axisKey] = axes.length === 1 ? axes[0] : axes;
            });
            if (opt.legend) {
              var legends = Array.isArray(opt.legend) ? opt.legend : [opt.legend];
              legends.forEach(function(l) { if (l && l.textStyle) l.textStyle.color = l.textStyle.color || textColor; else if (l) l.textStyle = { color: textColor }; });
              opt.legend = legends.length === 1 ? legends[0] : legends;
            }
            if (opt.tooltip && opt.tooltip.textStyle && !opt.tooltip.textStyle.color) opt.tooltip.textStyle.color = textColor;
            else if (opt.tooltip) opt.tooltip.textStyle = Object.assign({}, opt.tooltip.textStyle || {}, { color: textColor });
            
            if (data.fontFamily) {
              opt.textStyle = Object.assign({}, opt.textStyle || {}, { fontFamily: data.fontFamily });
            }
            
            // Pie/donut: prevent label overlap and crowding
            if (opt.series) {
              var seriesArr = Array.isArray(opt.series) ? opt.series : [opt.series];
              opt.series = seriesArr.map(function(s) {
                if (!s || s.type !== 'pie') return s;
                var newS = Object.assign({}, s);
                newS.avoidLabelOverlap = true;
                newS.labelLayout = Object.assign({}, newS.labelLayout || {}, {
                  moveOverlap: 'shiftY',
                  hideOverlap: false
                });
                newS.label = Object.assign({}, newS.label || {}, {
                  overflow: newS.label && newS.label.overflow ? newS.label.overflow : 'break',
                  width: newS.label && newS.label.width ? newS.label.width : 90,
                  distanceToLabelLine: newS.label && newS.label.distanceToLabelLine != null ? newS.label.distanceToLabelLine : 5
                });
                if (newS.label.position === 'outside' || !newS.label.position) {
                  newS.label.distance = newS.label.distance != null ? newS.label.distance : 15;
                }
                return newS;
              });
              opt.series = opt.series.length === 1 ? opt.series[0] : opt.series;
            }
            
            const requiredMaps = new Set();
            if (opt.series) {
              const series = Array.isArray(opt.series) ? opt.series : [opt.series];
              series.forEach(s => { if (s.type === 'map' && s.map) requiredMaps.add(s.map); });
            }
            if (opt.geo) {
              const geos = Array.isArray(opt.geo) ? opt.geo : [opt.geo];
              geos.forEach(g => { if (g.map) requiredMaps.add(g.map); });
            }

            const missingMaps = Array.from(requiredMaps).filter(m => !echarts.getMap(m));
            if (missingMaps.length > 0) {
              const CHINA_CDN = 'https://cdn.jsdelivr.net/npm/echarts-map@3.0.1/json';
              const ECHARTS_GEO = 'https://cdn.jsdelivr.net/gh/apache/echarts-examples@gh-pages/public/data/asset/geo';
              const COUNTRIES_CDN = 'https://cdn.jsdelivr.net/npm/echarts-countries-js@1.0.5';
              const COUNTRIES_JS = COUNTRIES_CDN + '/echarts-countries-js';
              const COUNTRY_MAPS = {
                'world': { script: 'world.js', registeredAs: 'world' },
                'worldmap': { script: 'world.js', registeredAs: 'world' },
                'china': { script: 'china.js', registeredAs: 'china' },
                '中国': { script: 'china.js', registeredAs: 'china' },
                'zhongguo': { script: 'china.js', registeredAs: 'china' },
                'usa': { script: 'USA.js', registeredAs: '美国' },
                'us': { script: 'USA.js', registeredAs: '美国' },
                'unitedstates': { script: 'USA.js', registeredAs: '美国' },
                '美国': { script: 'USA.js', registeredAs: '美国' },
                'iceland': { script: 'Iceland.js', registeredAs: '冰岛' },
                '冰岛': { script: 'Iceland.js', registeredAs: '冰岛' },
                'uruguay': { script: 'Uruguay.js', registeredAs: '乌拉圭' },
                '乌拉圭': { script: 'Uruguay.js', registeredAs: '乌拉圭' },
                'switzerland': { script: 'Switzerland.js', registeredAs: '瑞士' },
                'ch': { script: 'Switzerland.js', registeredAs: '瑞士' },
                '瑞士': { script: 'Switzerland.js', registeredAs: '瑞士' },
                'uk': { script: 'United_Kingdom.js', registeredAs: '英国' },
                'unitedkingdom': { script: 'United_Kingdom.js', registeredAs: '英国' },
                'gbr': { script: 'United_Kingdom.js', registeredAs: '英国' },
                'britain': { script: 'United_Kingdom.js', registeredAs: '英国' },
                '英国': { script: 'United_Kingdom.js', registeredAs: '英国' },
                'ireland': { script: 'Ireland.js', registeredAs: '爱尔兰' },
                'irl': { script: 'Ireland.js', registeredAs: '爱尔兰' },
                '爱尔兰': { script: 'Ireland.js', registeredAs: '爱尔兰' },
                'france': { script: 'France.js', registeredAs: '法国' },
                'fra': { script: 'France.js', registeredAs: '法国' },
                '法国': { script: 'France.js', registeredAs: '法国' },
                'germany': { script: 'Germany.js', registeredAs: '德国' },
                'deu': { script: 'Germany.js', registeredAs: '德国' },
                '德国': { script: 'Germany.js', registeredAs: '德国' },
                'spain': { script: 'Spain.js', registeredAs: '西班牙' },
                'esp': { script: 'Spain.js', registeredAs: '西班牙' },
                '西班牙': { script: 'Spain.js', registeredAs: '西班牙' },
                'italy': { script: 'Italy.js', registeredAs: '意大利' },
                'ita': { script: 'Italy.js', registeredAs: '意大利' },
                '意大利': { script: 'Italy.js', registeredAs: '意大利' },
                'japan': { script: 'Japan.js', registeredAs: '日本' },
                'jpn': { script: 'Japan.js', registeredAs: '日本' },
                '日本': { script: 'Japan.js', registeredAs: '日本' },
                'brazil': { script: 'Brazil.js', registeredAs: '巴西' },
                'bra': { script: 'Brazil.js', registeredAs: '巴西' },
                '巴西': { script: 'Brazil.js', registeredAs: '巴西' },
                'india': { script: 'India.js', registeredAs: '印度' },
                'ind': { script: 'India.js', registeredAs: '印度' },
                '印度': { script: 'India.js', registeredAs: '印度' },
                'australia': { script: 'Australia.js', registeredAs: '澳大利亚' },
                'aus': { script: 'Australia.js', registeredAs: '澳大利亚' },
                '澳大利亚': { script: 'Australia.js', registeredAs: '澳大利亚' },
                'canada': { script: 'Canada.js', registeredAs: '加拿大' },
                'can': { script: 'Canada.js', registeredAs: '加拿大' },
                '加拿大': { script: 'Canada.js', registeredAs: '加拿大' },
                'mexico': { script: 'Mexico.js', registeredAs: '墨西哥' },
                'mex': { script: 'Mexico.js', registeredAs: '墨西哥' },
                '墨西哥': { script: 'Mexico.js', registeredAs: '墨西哥' },
                'russia': { script: 'Russia.js', registeredAs: '俄罗斯' },
                'rus': { script: 'Russia.js', registeredAs: '俄罗斯' },
                '俄罗斯': { script: 'Russia.js', registeredAs: '俄罗斯' },
                'southkorea': { script: 'South_Korea.js', registeredAs: '韩国' },
                'korea': { script: 'South_Korea.js', registeredAs: '韩国' },
                '韩国': { script: 'South_Korea.js', registeredAs: '韩国' },
                'indonesia': { script: 'Indonesia.js', registeredAs: '印度尼西亚' },
                'idn': { script: 'Indonesia.js', registeredAs: '印度尼西亚' },
                '印度尼西亚': { script: 'Indonesia.js', registeredAs: '印度尼西亚' },
                'netherlands': { script: 'The_Netherlands.js', registeredAs: '荷兰' },
                'nld': { script: 'The_Netherlands.js', registeredAs: '荷兰' },
                '荷兰': { script: 'The_Netherlands.js', registeredAs: '荷兰' },
                'poland': { script: 'Poland.js', registeredAs: '波兰' },
                'pol': { script: 'Poland.js', registeredAs: '波兰' },
                '波兰': { script: 'Poland.js', registeredAs: '波兰' },
                'argentina': { script: 'Argentina.js', registeredAs: '阿根廷' },
                'arg': { script: 'Argentina.js', registeredAs: '阿根廷' },
                '阿根廷': { script: 'Argentina.js', registeredAs: '阿根廷' },
                'southafrica': { script: 'South_Africa.js', registeredAs: '南非' },
                'zaf': { script: 'South_Africa.js', registeredAs: '南非' },
                '南非': { script: 'South_Africa.js', registeredAs: '南非' },
                'turkey': { script: 'Turkey.js', registeredAs: '土耳其' },
                'tur': { script: 'Turkey.js', registeredAs: '土耳其' },
                '土耳其': { script: 'Turkey.js', registeredAs: '土耳其' },
                'saudiarabia': { script: 'Saudi_Arabia.js', registeredAs: '沙特' },
                'sau': { script: 'Saudi_Arabia.js', registeredAs: '沙特' },
                '沙特': { script: 'Saudi_Arabia.js', registeredAs: '沙特' },
                'thailand': { script: 'Thailand.js', registeredAs: '泰国' },
                'tha': { script: 'Thailand.js', registeredAs: '泰国' },
                '泰国': { script: 'Thailand.js', registeredAs: '泰国' },
                'vietnam': { script: 'Vietnam.js', registeredAs: '越南' },
                'vnm': { script: 'Vietnam.js', registeredAs: '越南' },
                '越南': { script: 'Vietnam.js', registeredAs: '越南' },
                'sweden': { script: 'Sweden.js', registeredAs: '瑞典' },
                'swe': { script: 'Sweden.js', registeredAs: '瑞典' },
                '瑞典': { script: 'Sweden.js', registeredAs: '瑞典' },
                'norway': { script: 'Norway.js', registeredAs: '挪威' },
                'nor': { script: 'Norway.js', registeredAs: '挪威' },
                '挪威': { script: 'Norway.js', registeredAs: '挪威' },
                'finland': { script: 'Finland.js', registeredAs: '芬兰' },
                'fin': { script: 'Finland.js', registeredAs: '芬兰' },
                '芬兰': { script: 'Finland.js', registeredAs: '芬兰' },
                'portugal': { script: 'Portugal.js', registeredAs: '葡萄牙' },
                'prt': { script: 'Portugal.js', registeredAs: '葡萄牙' },
                '葡萄牙': { script: 'Portugal.js', registeredAs: '葡萄牙' },
                'greece': { script: 'Greece.js', registeredAs: '希腊' },
                'grc': { script: 'Greece.js', registeredAs: '希腊' },
                '希腊': { script: 'Greece.js', registeredAs: '希腊' },
                'belgium': { script: 'Belgium.js', registeredAs: '比利时' },
                'bel': { script: 'Belgium.js', registeredAs: '比利时' },
                '比利时': { script: 'Belgium.js', registeredAs: '比利时' },
                'austria': { script: 'Austria.js', registeredAs: '奥地利' },
                'aut': { script: 'Austria.js', registeredAs: '奥地利' },
                '奥地利': { script: 'Austria.js', registeredAs: '奥地利' },
                'newzealand': { script: 'New_Zealand.js', registeredAs: '新西兰' },
                'nzl': { script: 'New_Zealand.js', registeredAs: '新西兰' },
                '新西兰': { script: 'New_Zealand.js', registeredAs: '新西兰' },
                'philippines': { script: 'Philippines.js', registeredAs: '菲律宾' },
                'phl': { script: 'Philippines.js', registeredAs: '菲律宾' },
                '菲律宾': { script: 'Philippines.js', registeredAs: '菲律宾' },
                'malaysia': { script: 'Malaysia.js', registeredAs: '马来西亚' },
                'mys': { script: 'Malaysia.js', registeredAs: '马来西亚' },
                '马来西亚': { script: 'Malaysia.js', registeredAs: '马来西亚' },
                'colombia': { script: 'Colombia.js', registeredAs: '哥伦比亚' },
                'col': { script: 'Colombia.js', registeredAs: '哥伦比亚' },
                '哥伦比亚': { script: 'Colombia.js', registeredAs: '哥伦比亚' },
                'chile': { script: 'Chile.js', registeredAs: '智利' },
                'chl': { script: 'Chile.js', registeredAs: '智利' },
                '智利': { script: 'Chile.js', registeredAs: '智利' },
                'peru': { script: 'Peru.js', registeredAs: '秘鲁' },
                'per': { script: 'Peru.js', registeredAs: '秘鲁' },
                '秘鲁': { script: 'Peru.js', registeredAs: '秘鲁' },
                'egypt': { script: 'Egypt.js', registeredAs: '埃及' },
                'egy': { script: 'Egypt.js', registeredAs: '埃及' },
                '埃及': { script: 'Egypt.js', registeredAs: '埃及' },
                'ukraine': { script: 'Ukraine.js', registeredAs: '乌克兰' },
                'ukr': { script: 'Ukraine.js', registeredAs: '乌克兰' },
                '乌克兰': { script: 'Ukraine.js', registeredAs: '乌克兰' },
                'romania': { script: 'Romania.js', registeredAs: '罗马尼亚' },
                'rou': { script: 'Romania.js', registeredAs: '罗马尼亚' },
                '罗马尼亚': { script: 'Romania.js', registeredAs: '罗马尼亚' },
                'hungary': { script: 'Hungary.js', registeredAs: '匈牙利' },
                'hun': { script: 'Hungary.js', registeredAs: '匈牙利' },
                '匈牙利': { script: 'Hungary.js', registeredAs: '匈牙利' },
                'czechia': { script: 'Czechia.js', registeredAs: '捷克' },
                'czechrepublic': { script: 'Czechia.js', registeredAs: '捷克' },
                '捷克': { script: 'Czechia.js', registeredAs: '捷克' },
                'denmark': { script: 'Denmark.js', registeredAs: '丹麦' },
                'dnk': { script: 'Denmark.js', registeredAs: '丹麦' },
                '丹麦': { script: 'Denmark.js', registeredAs: '丹麦' },
                'pakistan': { script: 'Pakistan.js', registeredAs: '巴基斯坦' },
                'pak': { script: 'Pakistan.js', registeredAs: '巴基斯坦' },
                '巴基斯坦': { script: 'Pakistan.js', registeredAs: '巴基斯坦' },
                'bangladesh': { script: 'Bangladesh.js', registeredAs: '孟加拉' },
                'bgd': { script: 'Bangladesh.js', registeredAs: '孟加拉' },
                '孟加拉': { script: 'Bangladesh.js', registeredAs: '孟加拉' },
                'nigeria': { script: 'Nigeria.js', registeredAs: '尼日利亚' },
                'nga': { script: 'Nigeria.js', registeredAs: '尼日利亚' },
                '尼日利亚': { script: 'Nigeria.js', registeredAs: '尼日利亚' },
                'kenya': { script: 'Kenya.js', registeredAs: '肯尼亚' },
                'ken': { script: 'Kenya.js', registeredAs: '肯尼亚' },
                '肯尼亚': { script: 'Kenya.js', registeredAs: '肯尼亚' },
                'morocco': { script: 'Morocco.js', registeredAs: '摩洛哥' },
                'mar': { script: 'Morocco.js', registeredAs: '摩洛哥' },
                '摩洛哥': { script: 'Morocco.js', registeredAs: '摩洛哥' },
                'iran': { script: 'Islamic_Republic_of_Iran.js', registeredAs: '伊朗' },
                'irn': { script: 'Islamic_Republic_of_Iran.js', registeredAs: '伊朗' },
                '伊朗': { script: 'Islamic_Republic_of_Iran.js', registeredAs: '伊朗' },
                'iraq': { script: 'Iraq.js', registeredAs: '伊拉克' },
                'irq': { script: 'Iraq.js', registeredAs: '伊拉克' },
                '伊拉克': { script: 'Iraq.js', registeredAs: '伊拉克' },
                'kazakhstan': { script: 'Kazakhstan.js', registeredAs: '哈萨克斯坦' },
                'kaz': { script: 'Kazakhstan.js', registeredAs: '哈萨克斯坦' },
                '哈萨克斯坦': { script: 'Kazakhstan.js', registeredAs: '哈萨克斯坦' },
                'algeria': { script: 'Algeria.js', registeredAs: '阿尔及利亚' },
                'dza': { script: 'Algeria.js', registeredAs: '阿尔及利亚' },
                '阿尔及利亚': { script: 'Algeria.js', registeredAs: '阿尔及利亚' },
                'ethiopia': { script: 'Ethiopia.js', registeredAs: '埃塞俄比亚' },
                'eth': { script: 'Ethiopia.js', registeredAs: '埃塞俄比亚' },
                '埃塞俄比亚': { script: 'Ethiopia.js', registeredAs: '埃塞俄比亚' },
                'tanzania': { script: 'Tanzania.js', registeredAs: '坦桑尼亚' },
                'tza': { script: 'Tanzania.js', registeredAs: '坦桑尼亚' },
                '坦桑尼亚': { script: 'Tanzania.js', registeredAs: '坦桑尼亚' },
                'venezuela': { script: 'Venezuela.js', registeredAs: '委内瑞拉' },
                'ven': { script: 'Venezuela.js', registeredAs: '委内瑞拉' },
                '委内瑞拉': { script: 'Venezuela.js', registeredAs: '委内瑞拉' },
                'ecuador': { script: 'Ecuador.js', registeredAs: '厄瓜多尔' },
                'ecu': { script: 'Ecuador.js', registeredAs: '厄瓜多尔' },
                '厄瓜多尔': { script: 'Ecuador.js', registeredAs: '厄瓜多尔' },
                'myanmar': { script: 'Myanmar.js', registeredAs: '缅甸' },
                'mmr': { script: 'Myanmar.js', registeredAs: '缅甸' },
                '缅甸': { script: 'Myanmar.js', registeredAs: '缅甸' },
                'cambodia': { script: 'Cambodia.js', registeredAs: '柬埔寨' },
                'khm': { script: 'Cambodia.js', registeredAs: '柬埔寨' },
                '柬埔寨': { script: 'Cambodia.js', registeredAs: '柬埔寨' },
                'srilanka': { script: 'Sri_Lanka.js', registeredAs: '斯里兰卡' },
                'lka': { script: 'Sri_Lanka.js', registeredAs: '斯里兰卡' },
                '斯里兰卡': { script: 'Sri_Lanka.js', registeredAs: '斯里兰卡' },
                'nepal': { script: 'Nepal.js', registeredAs: '尼泊尔' },
                'npl': { script: 'Nepal.js', registeredAs: '尼泊尔' },
                '尼泊尔': { script: 'Nepal.js', registeredAs: '尼泊尔' },
                'mongolia': { script: 'Mongolia.js', registeredAs: '蒙古' },
                'mng': { script: 'Mongolia.js', registeredAs: '蒙古' },
                '蒙古': { script: 'Mongolia.js', registeredAs: '蒙古' },
                'israel': { script: 'Israel.js', registeredAs: '以色列' },
                'isr': { script: 'Israel.js', registeredAs: '以色列' },
                '以色列': { script: 'Israel.js', registeredAs: '以色列' },
                'singapore': { script: 'Singapore.js', registeredAs: '新加坡' },
                'sgp': { script: 'Singapore.js', registeredAs: '新加坡' },
                '新加坡': { script: 'Singapore.js', registeredAs: '新加坡' },
                'croatia': { script: 'Croatia.js', registeredAs: '克罗地亚' },
                'hrv': { script: 'Croatia.js', registeredAs: '克罗地亚' },
                '克罗地亚': { script: 'Croatia.js', registeredAs: '克罗地亚' },
                'slovakia': { script: 'Slovakia.js', registeredAs: '斯洛伐克' },
                'svk': { script: 'Slovakia.js', registeredAs: '斯洛伐克' },
                '斯洛伐克': { script: 'Slovakia.js', registeredAs: '斯洛伐克' },
                'slovenia': { script: 'Slovenia.js', registeredAs: '斯洛文尼亚' },
                'svn': { script: 'Slovenia.js', registeredAs: '斯洛文尼亚' },
                '斯洛文尼亚': { script: 'Slovenia.js', registeredAs: '斯洛文尼亚' },
                'bulgaria': { script: 'Bulgaria.js', registeredAs: '保加利亚' },
                'bgr': { script: 'Bulgaria.js', registeredAs: '保加利亚' },
                '保加利亚': { script: 'Bulgaria.js', registeredAs: '保加利亚' },
                'serbia': { script: 'Serbia.js', registeredAs: '塞尔维亚' },
                'srb': { script: 'Serbia.js', registeredAs: '塞尔维亚' },
                '塞尔维亚': { script: 'Serbia.js', registeredAs: '塞尔维亚' },
                'lithuania': { script: 'Lithuania.js', registeredAs: '立陶宛' },
                'ltu': { script: 'Lithuania.js', registeredAs: '立陶宛' },
                '立陶宛': { script: 'Lithuania.js', registeredAs: '立陶宛' },
                'latvia': { script: 'Latvia.js', registeredAs: '拉脱维亚' },
                'lva': { script: 'Latvia.js', registeredAs: '拉脱维亚' },
                '拉脱维亚': { script: 'Latvia.js', registeredAs: '拉脱维亚' },
                'estonia': { script: 'Estonia.js', registeredAs: '爱沙尼亚' },
                'est': { script: 'Estonia.js', registeredAs: '爱沙尼亚' },
                '爱沙尼亚': { script: 'Estonia.js', registeredAs: '爱沙尼亚' },
                'belarus': { script: 'Belarus.js', registeredAs: '白俄罗斯' },
                'blr': { script: 'Belarus.js', registeredAs: '白俄罗斯' },
                '白俄罗斯': { script: 'Belarus.js', registeredAs: '白俄罗斯' },
                'uzbekistan': { script: 'Uzbekistan.js', registeredAs: '乌兹别克斯坦' },
                'uzb': { script: 'Uzbekistan.js', registeredAs: '乌兹别克斯坦' },
                '乌兹别克斯坦': { script: 'Uzbekistan.js', registeredAs: '乌兹别克斯坦' },
                'southsudan': { script: 'South_Sudan.js', registeredAs: '南苏丹' },
                'ssd': { script: 'South_Sudan.js', registeredAs: '南苏丹' },
                '南苏丹': { script: 'South_Sudan.js', registeredAs: '南苏丹' },
                'cameroon': { script: 'Cameroon.js', registeredAs: 'Cameroon' },
                'cmr': { script: 'Cameroon.js', registeredAs: 'Cameroon' },
                '喀麦隆': { script: 'Cameroon.js', registeredAs: 'Cameroon' },
                'senegal': { script: 'Senegal.js', registeredAs: '塞内加尔' },
                'sen': { script: 'Senegal.js', registeredAs: '塞内加尔' },
                '塞内加尔': { script: 'Senegal.js', registeredAs: '塞内加尔' },
                'ghana': { script: 'Ghana.js', registeredAs: '加纳' },
                'gha': { script: 'Ghana.js', registeredAs: '加纳' },
                '加纳': { script: 'Ghana.js', registeredAs: '加纳' },
                'madagascar': { script: 'Madagascar.js', registeredAs: '马达加斯加' },
                'mdg': { script: 'Madagascar.js', registeredAs: '马达加斯加' },
                '马达加斯加': { script: 'Madagascar.js', registeredAs: '马达加斯加' },
                'tunisia': { script: 'Tunisia.js', registeredAs: '突尼斯' },
                'tun': { script: 'Tunisia.js', registeredAs: '突尼斯' },
                '突尼斯': { script: 'Tunisia.js', registeredAs: '突尼斯' },
                'libya': { script: 'Libya.js', registeredAs: '利比亚' },
                'lby': { script: 'Libya.js', registeredAs: '利比亚' },
                '利比亚': { script: 'Libya.js', registeredAs: '利比亚' },
                'syria': { script: 'Syria.js', registeredAs: '叙利亚' },
                'syr': { script: 'Syria.js', registeredAs: '叙利亚' },
                '叙利亚': { script: 'Syria.js', registeredAs: '叙利亚' },
                'jordan': { script: 'Jordan.js', registeredAs: '约旦' },
                'jor': { script: 'Jordan.js', registeredAs: '约旦' },
                '约旦': { script: 'Jordan.js', registeredAs: '约旦' },
                'lebanon': { script: 'Lebanon.js', registeredAs: '黎巴嫩' },
                'lbn': { script: 'Lebanon.js', registeredAs: '黎巴嫩' },
                '黎巴嫩': { script: 'Lebanon.js', registeredAs: '黎巴嫩' },
                'oman': { script: 'Oman.js', registeredAs: '阿曼' },
                'omn': { script: 'Oman.js', registeredAs: '阿曼' },
                '阿曼': { script: 'Oman.js', registeredAs: '阿曼' },
                'kuwait': { script: 'Kuwait.js', registeredAs: '科威特' },
                'kwt': { script: 'Kuwait.js', registeredAs: '科威特' },
                '科威特': { script: 'Kuwait.js', registeredAs: '科威特' },
                'qatar': { script: 'Qatar.js', registeredAs: '卡塔尔' },
                'qat': { script: 'Qatar.js', registeredAs: '卡塔尔' },
                '卡塔尔': { script: 'Qatar.js', registeredAs: '卡塔尔' },
                'bahrain': { script: 'Bahrain.js', registeredAs: '巴林' },
                'bhr': { script: 'Bahrain.js', registeredAs: '巴林' },
                '巴林': { script: 'Bahrain.js', registeredAs: '巴林' },
                'yemen': { script: 'Yemen.js', registeredAs: '也门' },
                'yem': { script: 'Yemen.js', registeredAs: '也门' },
                '也门': { script: 'Yemen.js', registeredAs: '也门' },
                'afghanistan': { script: 'Afghanistan.js', registeredAs: '阿富汗' },
                'afg': { script: 'Afghanistan.js', registeredAs: '阿富汗' },
                '阿富汗': { script: 'Afghanistan.js', registeredAs: '阿富汗' },
                'georgia': { script: 'Georgia.js', registeredAs: '格鲁吉亚' },
                'geo': { script: 'Georgia.js', registeredAs: '格鲁吉亚' },
                '格鲁吉亚': { script: 'Georgia.js', registeredAs: '格鲁吉亚' },
                'armenia': { script: 'Armenia.js', registeredAs: '亚美尼亚' },
                'arm': { script: 'Armenia.js', registeredAs: '亚美尼亚' },
                '亚美尼亚': { script: 'Armenia.js', registeredAs: '亚美尼亚' },
                'azerbaijan': { script: 'Azerbaijan.js', registeredAs: '阿塞拜疆' },
                'aze': { script: 'Azerbaijan.js', registeredAs: '阿塞拜疆' },
                '阿塞拜疆': { script: 'Azerbaijan.js', registeredAs: '阿塞拜疆' },
                'turkmenistan': { script: 'Turkmenistan.js', registeredAs: '土库曼斯坦' },
                'tkm': { script: 'Turkmenistan.js', registeredAs: '土库曼斯坦' },
                '土库曼斯坦': { script: 'Turkmenistan.js', registeredAs: '土库曼斯坦' },
                'tajikistan': { script: 'Tajikistan.js', registeredAs: '塔吉克斯坦' },
                'tjk': { script: 'Tajikistan.js', registeredAs: '塔吉克斯坦' },
                '塔吉克斯坦': { script: 'Tajikistan.js', registeredAs: '塔吉克斯坦' },
                'kyrgyzstan': { script: 'Kyrgyzstan.js', registeredAs: '吉尔吉斯斯坦' },
                'kgz': { script: 'Kyrgyzstan.js', registeredAs: '吉尔吉斯斯坦' },
                '吉尔吉斯斯坦': { script: 'Kyrgyzstan.js', registeredAs: '吉尔吉斯斯坦' },
                'cyprus': { script: 'Cyprus.js', registeredAs: '塞浦路斯' },
                'cyp': { script: 'Cyprus.js', registeredAs: '塞浦路斯' },
                '塞浦路斯': { script: 'Cyprus.js', registeredAs: '塞浦路斯' },
                'bosnia': { script: 'Bosnia_and_Herzegovina.js', registeredAs: '波黑' },
                'bosniaandherzegovina': { script: 'Bosnia_and_Herzegovina.js', registeredAs: '波黑' },
                '波黑': { script: 'Bosnia_and_Herzegovina.js', registeredAs: '波黑' },
                'albania': { script: 'Albania.js', registeredAs: '阿尔巴尼亚' },
                'alb': { script: 'Albania.js', registeredAs: '阿尔巴尼亚' },
                '阿尔巴尼亚': { script: 'Albania.js', registeredAs: '阿尔巴尼亚' },
                'northmacedonia': { script: 'Macedonia.js', registeredAs: '北马其顿' },
                'macedonia': { script: 'Macedonia.js', registeredAs: '北马其顿' },
                '北马其顿': { script: 'Macedonia.js', registeredAs: '北马其顿' },
                'montenegro': { script: 'Montenegro.js', registeredAs: '黑山' },
                'mne': { script: 'Montenegro.js', registeredAs: '黑山' },
                '黑山': { script: 'Montenegro.js', registeredAs: '黑山' },
                'kosovo': { script: 'Republic_of_Kosovo.js', registeredAs: '科索沃' },
                '科索沃': { script: 'Republic_of_Kosovo.js', registeredAs: '科索沃' },
                'luxembourg': { script: 'Luxemburg.js', registeredAs: '卢森堡' },
                'lux': { script: 'Luxemburg.js', registeredAs: '卢森堡' },
                '卢森堡': { script: 'Luxemburg.js', registeredAs: '卢森堡' },
                'malta': { script: 'Malta.js', registeredAs: '马耳他' },
                'mlt': { script: 'Malta.js', registeredAs: '马耳他' },
                '马耳他': { script: 'Malta.js', registeredAs: '马耳他' },
                'paraguay': { script: 'Paraguay.js', registeredAs: '巴拉圭' },
                'pry': { script: 'Paraguay.js', registeredAs: '巴拉圭' },
                '巴拉圭': { script: 'Paraguay.js', registeredAs: '巴拉圭' },
                'bolivia': { script: 'Bolivia.js', registeredAs: '玻利维亚' },
                'bol': { script: 'Bolivia.js', registeredAs: '玻利维亚' },
                '玻利维亚': { script: 'Bolivia.js', registeredAs: '玻利维亚' },
                'cuba': { script: 'Cuba.js', registeredAs: '古巴' },
                'cub': { script: 'Cuba.js', registeredAs: '古巴' },
                '古巴': { script: 'Cuba.js', registeredAs: '古巴' },
                'dominicanrep': { script: 'Dominican_Republic.js', registeredAs: '多米尼加' },
                '多米尼加': { script: 'Dominican_Republic.js', registeredAs: '多米尼加' },
                'guatemala': { script: 'Guatemala.js', registeredAs: '危地马拉' },
                'gtm': { script: 'Guatemala.js', registeredAs: '危地马拉' },
                '危地马拉': { script: 'Guatemala.js', registeredAs: '危地马拉' },
                'honduras': { script: 'Honduras.js', registeredAs: '洪都拉斯' },
                'hnd': { script: 'Honduras.js', registeredAs: '洪都拉斯' },
                '洪都拉斯': { script: 'Honduras.js', registeredAs: '洪都拉斯' },
                'elsalvador': { script: 'El_Salvador.js', registeredAs: '萨尔瓦多' },
                '萨尔瓦多': { script: 'El_Salvador.js', registeredAs: '萨尔瓦多' },
                'nicaragua': { script: 'Nicaragua.js', registeredAs: '尼加拉瓜' },
                'nic': { script: 'Nicaragua.js', registeredAs: '尼加拉瓜' },
                '尼加拉瓜': { script: 'Nicaragua.js', registeredAs: '尼加拉瓜' },
                'costarica': { script: 'Costa_Rica.js', registeredAs: '哥斯达黎加' },
                'cri': { script: 'Costa_Rica.js', registeredAs: '哥斯达黎加' },
                '哥斯达黎加': { script: 'Costa_Rica.js', registeredAs: '哥斯达黎加' },
                'panama': { script: 'Panama.js', registeredAs: '巴拿马' },
                'pan': { script: 'Panama.js', registeredAs: '巴拿马' },
                '巴拿马': { script: 'Panama.js', registeredAs: '巴拿马' },
                'jamaica': { script: 'Jamaica.js', registeredAs: '牙买加' },
                'jam': { script: 'Jamaica.js', registeredAs: '牙买加' },
                '牙买加': { script: 'Jamaica.js', registeredAs: '牙买加' },
                'haiti': { script: 'Haiti.js', registeredAs: '海地' },
                'hti': { script: 'Haiti.js', registeredAs: '海地' },
                '海地': { script: 'Haiti.js', registeredAs: '海地' },
                'belize': { script: 'Belize.js', registeredAs: '伯利兹' },
                'blz': { script: 'Belize.js', registeredAs: '伯利兹' },
                '伯利兹': { script: 'Belize.js', registeredAs: '伯利兹' },
                'guyana': { script: 'Guyana.js', registeredAs: '圭亚那' },
                'guy': { script: 'Guyana.js', registeredAs: '圭亚那' },
                '圭亚那': { script: 'Guyana.js', registeredAs: '圭亚那' },
                'suriname': { script: 'Suriname.js', registeredAs: '苏里南' },
                'sur': { script: 'Suriname.js', registeredAs: '苏里南' },
                '苏里南': { script: 'Suriname.js', registeredAs: '苏里南' },
                'fiji': { script: 'Fiji.js', registeredAs: '斐济' },
                'fji': { script: 'Fiji.js', registeredAs: '斐济' },
                '斐济': { script: 'Fiji.js', registeredAs: '斐济' },
                'papuanewguinea': { script: 'Papua_New_Guinea.js', registeredAs: '巴布亚新几内亚' },
                'png': { script: 'Papua_New_Guinea.js', registeredAs: '巴布亚新几内亚' },
                '巴布亚新几内亚': { script: 'Papua_New_Guinea.js', registeredAs: '巴布亚新几内亚' },
                'solomonislands': { script: 'Solomon_Islands.js', registeredAs: '所罗门群岛' },
                '所罗门群岛': { script: 'Solomon_Islands.js', registeredAs: '所罗门群岛' },
                'brunei': { script: 'Brunei.js', registeredAs: '文莱' },
                'brn': { script: 'Brunei.js', registeredAs: '文莱' },
                '文莱': { script: 'Brunei.js', registeredAs: '文莱' },
                'bhutan': { script: 'Bhutan.js', registeredAs: '不丹' },
                'btn': { script: 'Bhutan.js', registeredAs: '不丹' },
                '不丹': { script: 'Bhutan.js', registeredAs: '不丹' },
                'laos': { script: 'Laos.js', registeredAs: '老挝' },
                'lao': { script: 'Laos.js', registeredAs: '老挝' },
                '老挝': { script: 'Laos.js', registeredAs: '老挝' },
                'timorleste': { script: 'East_Timor.js', registeredAs: '东帝汶' },
                'tls': { script: 'East_Timor.js', registeredAs: '东帝汶' },
                '东帝汶': { script: 'East_Timor.js', registeredAs: '东帝汶' },
                'uae': { script: 'United_Arab_Emirates.js', registeredAs: '阿联酋' },
                'unitedarabemirates': { script: 'United_Arab_Emirates.js', registeredAs: '阿联酋' },
                '阿联酋': { script: 'United_Arab_Emirates.js', registeredAs: '阿联酋' },
                'moldova': { script: 'Moldova.js', registeredAs: '摩尔多瓦' },
                'mda': { script: 'Moldova.js', registeredAs: '摩尔多瓦' },
                '摩尔多瓦': { script: 'Moldova.js', registeredAs: '摩尔多瓦' },
              };
              const PROVINCE_ALIAS = {
                'beijing': 'beijing', '北京': 'beijing',
                'shanghai': 'shanghai', '上海': 'shanghai',
                'tianjin': 'tianjin', '天津': 'tianjin',
                'chongqing': 'chongqing', '重庆': 'chongqing',
                'guangdong': 'guangdong', '广东': 'guangdong',
                'zhejiang': 'zhejiang', '浙江': 'zhejiang',
                'jiangsu': 'jiangsu', '江苏': 'jiangsu',
                'shandong': 'shandong', '山东': 'shandong',
                'henan': 'henan', '河南': 'henan',
                'sichuan': 'sichuan', '四川': 'sichuan',
                'hubei': 'hubei', '湖北': 'hubei',
                'hunan': 'hunan', '湖南': 'hunan',
                'fujian': 'fujian', '福建': 'fujian',
                'anhui': 'anhui', '安徽': 'anhui',
                'liaoning': 'liaoning', '辽宁': 'liaoning',
                'hebei': 'hebei', '河北': 'hebei',
                'shanxi': 'shanxi', '山西': 'shanxi',
                'heilongjiang': 'heilongjiang', '黑龙江': 'heilongjiang',
                'jilin': 'jilin', '吉林': 'jilin',
                'jiangxi': 'jiangxi', '江西': 'jiangxi',
                'yunnan': 'yunnan', '云南': 'yunnan',
                'guangxi': 'guangxi', '广西': 'guangxi',
                'guizhou': 'guizhou', '贵州': 'guizhou',
                'gansu': 'gansu', '甘肃': 'gansu',
                'xinjiang': 'xinjiang', '新疆': 'xinjiang',
                'neimenggu': 'neimenggu', '内蒙古': 'neimenggu',
                'shaanxi': 'shanxi1', '陕西': 'shanxi1', 'shanxi1': 'shanxi1',
                'xizang': 'xizang', '西藏': 'xizang',
                'qinghai': 'qinghai', '青海': 'qinghai',
                'ningxia': 'ningxia', '宁夏': 'ningxia',
                'hainan': 'hainan', '海南': 'hainan',
                'xianggang': 'xianggang', '香港': 'xianggang',
                'aomen': 'aomen', '澳门': 'aomen'
              };
              const COUNTRY_ALIAS = {
                'uk': 'United Kingdom', 'gbr': 'United Kingdom', 'britain': 'United Kingdom', 'unitedkingdom': 'United Kingdom', '英国': 'United Kingdom',
                'uae': 'United Arab Emirates', 'unitedarabemirates': 'United Arab Emirates', '阿联酋': 'United Arab Emirates',
                'southkorea': 'Korea', 'korea': 'Korea', 'kor': 'Korea', '韩国': 'Korea',
                'northkorea': 'Dem. Rep. Korea', 'dprk': 'Dem. Rep. Korea', 'prk': 'Dem. Rep. Korea', '朝鲜': 'Dem. Rep. Korea',
                'czechia': 'Czech Rep.', 'czechrepublic': 'Czech Rep.', 'cze': 'Czech Rep.', '捷克': 'Czech Rep.',
                'laos': 'Lao PDR', 'lao': 'Lao PDR', 'la': 'Lao PDR', '老挝': 'Lao PDR',
                'ivorycoast': "Côte d'Ivoire", 'cotedivoire': "Côte d'Ivoire", 'civ': "Côte d'Ivoire", '科特迪瓦': "Côte d'Ivoire",
                'drc': 'Dem. Rep. Congo', 'democraticrepublicofcongo': 'Dem. Rep. Congo', 'cod': 'Dem. Rep. Congo', '刚果金': 'Dem. Rep. Congo',
                'republicofcongo': 'Congo', 'congo': 'Congo', 'cog': 'Congo', '刚果': 'Congo',
                'bosnia': 'Bosnia and Herz.', 'bosniaandherzegovina': 'Bosnia and Herz.', 'bih': 'Bosnia and Herz.', '波黑': 'Bosnia and Herz.',
                'tanzania': 'Tanzania', 'tza': 'Tanzania', '坦桑尼亚': 'Tanzania',
                'russia': 'Russia', 'rus': 'Russia', '俄罗斯': 'Russia',
                'japan': 'Japan', 'jpn': 'Japan', 'jp': 'Japan', '日本': 'Japan',
                'germany': 'Germany', 'deu': 'Germany', 'de': 'Germany', '德国': 'Germany',
                'france': 'France', 'fra': 'France', 'fr': 'France', '法国': 'France',
                'india': 'India', 'ind': 'India', 'in': 'India', '印度': 'India',
                'brazil': 'Brazil', 'bra': 'Brazil', 'br': 'Brazil', '巴西': 'Brazil',
                'canada': 'Canada', 'can': 'Canada', 'ca': 'Canada', '加拿大': 'Canada',
                'australia': 'Australia', 'aus': 'Australia', 'au': 'Australia', '澳大利亚': 'Australia',
                'italy': 'Italy', 'ita': 'Italy', 'it': 'Italy', '意大利': 'Italy',
                'spain': 'Spain', 'esp': 'Spain', 'es': 'Spain', '西班牙': 'Spain',
                'mexico': 'Mexico', 'mex': 'Mexico', 'mx': 'Mexico', '墨西哥': 'Mexico',
                'indonesia': 'Indonesia', 'idn': 'Indonesia', 'id': 'Indonesia', '印度尼西亚': 'Indonesia',
                'netherlands': 'Netherlands', 'nld': 'Netherlands', 'nl': 'Netherlands', '荷兰': 'Netherlands',
                'turkey': 'Turkey', 'tur': 'Turkey', 'tr': 'Turkey', '土耳其': 'Turkey',
                'saudiarabia': 'Saudi Arabia', 'sau': 'Saudi Arabia', 'sa': 'Saudi Arabia', '沙特': 'Saudi Arabia',
                'switzerland': 'Switzerland', 'che': 'Switzerland', 'ch': 'Switzerland', '瑞士': 'Switzerland',
                'iceland': 'Iceland', 'isl': 'Iceland', 'is': 'Iceland', '冰岛': 'Iceland',
                'argentina': 'Argentina', 'arg': 'Argentina', 'ar': 'Argentina', '阿根廷': 'Argentina',
                'southafrica': 'South Africa', 'zaf': 'South Africa', 'za': 'South Africa', '南非': 'South Africa',
                'egypt': 'Egypt', 'egy': 'Egypt', 'eg': 'Egypt', '埃及': 'Egypt',
                'poland': 'Poland', 'pol': 'Poland', 'pl': 'Poland', '波兰': 'Poland',
                'thailand': 'Thailand', 'tha': 'Thailand', 'th': 'Thailand', '泰国': 'Thailand',
                'vietnam': 'Vietnam', 'vnm': 'Vietnam', 'vn': 'Vietnam', '越南': 'Vietnam',
                'nigeria': 'Nigeria', 'nga': 'Nigeria', 'ng': 'Nigeria', '尼日利亚': 'Nigeria',
                'bangladesh': 'Bangladesh', 'bgd': 'Bangladesh', 'bd': 'Bangladesh', '孟加拉': 'Bangladesh',
                'pakistan': 'Pakistan', 'pak': 'Pakistan', 'pk': 'Pakistan', '巴基斯坦': 'Pakistan',
                'philippines': 'Philippines', 'phl': 'Philippines', 'ph': 'Philippines', '菲律宾': 'Philippines',
                'malaysia': 'Malaysia', 'mys': 'Malaysia', 'my': 'Malaysia', '马来西亚': 'Malaysia',
                'iran': 'Iran', 'irn': 'Iran', 'ir': 'Iran', '伊朗': 'Iran',
                'iraq': 'Iraq', 'irq': 'Iraq', 'iq': 'Iraq', '伊拉克': 'Iraq',
                'ukraine': 'Ukraine', 'ukr': 'Ukraine', 'ua': 'Ukraine', '乌克兰': 'Ukraine',
                'colombia': 'Colombia', 'col': 'Colombia', 'co': 'Colombia', '哥伦比亚': 'Colombia',
                'peru': 'Peru', 'per': 'Peru', 'pe': 'Peru', '秘鲁': 'Peru',
                'chile': 'Chile', 'chl': 'Chile', 'cl': 'Chile', '智利': 'Chile',
                'greece': 'Greece', 'grc': 'Greece', 'gr': 'Greece', '希腊': 'Greece',
                'portugal': 'Portugal', 'prt': 'Portugal', 'pt': 'Portugal', '葡萄牙': 'Portugal',
                'sweden': 'Sweden', 'swe': 'Sweden', 'se': 'Sweden', '瑞典': 'Sweden',
                'norway': 'Norway', 'nor': 'Norway', 'no': 'Norway', '挪威': 'Norway',
                'finland': 'Finland', 'fin': 'Finland', 'fi': 'Finland', '芬兰': 'Finland',
                'ireland': 'Ireland', 'irl': 'Ireland', 'ie': 'Ireland', '爱尔兰': 'Ireland',
                'newzealand': 'New Zealand', 'nzl': 'New Zealand', 'nz': 'New Zealand', '新西兰': 'New Zealand',
                'singapore': 'Singapore', 'sgp': 'Singapore', 'sg': 'Singapore', '新加坡': 'Singapore',
                'israel': 'Israel', 'isr': 'Israel', 'il': 'Israel', '以色列': 'Israel',
                'southsudan': 'S. Sudan', 'ssd': 'S. Sudan', 'ss': 'S. Sudan', '南苏丹': 'S. Sudan',
                'myanmar': 'Myanmar', 'mmr': 'Myanmar', 'mm': 'Myanmar', '缅甸': 'Myanmar',
                'cambodia': 'Cambodia', 'khm': 'Cambodia', 'kh': 'Cambodia', '柬埔寨': 'Cambodia',
                'srilanka': 'Sri Lanka', 'lka': 'Sri Lanka', 'lk': 'Sri Lanka', '斯里兰卡': 'Sri Lanka',
                'belgium': 'Belgium', 'bel': 'Belgium', 'be': 'Belgium', '比利时': 'Belgium',
                'austria': 'Austria', 'aut': 'Austria', 'at': 'Austria', '奥地利': 'Austria',
                'hungary': 'Hungary', 'hun': 'Hungary', 'hu': 'Hungary', '匈牙利': 'Hungary',
                'romania': 'Romania', 'rou': 'Romania', 'ro': 'Romania', '罗马尼亚': 'Romania',
                'kazakhstan': 'Kazakhstan', 'kaz': 'Kazakhstan', 'kz': 'Kazakhstan', '哈萨克斯坦': 'Kazakhstan',
                'cuba': 'Cuba', 'cub': 'Cuba', 'cu': 'Cuba', '古巴': 'Cuba',
                'venezuela': 'Venezuela', 'ven': 'Venezuela', 've': 'Venezuela', '委内瑞拉': 'Venezuela',
                'ecuador': 'Ecuador', 'ecu': 'Ecuador', 'ec': 'Ecuador', '厄瓜多尔': 'Ecuador',
                'morocco': 'Morocco', 'mar': 'Morocco', 'ma': 'Morocco', '摩洛哥': 'Morocco',
                'algeria': 'Algeria', 'dza': 'Algeria', 'dz': 'Algeria', '阿尔及利亚': 'Algeria',
                'kenya': 'Kenya', 'ken': 'Kenya', 'ke': 'Kenya', '肯尼亚': 'Kenya',
                'ethiopia': 'Ethiopia', 'eth': 'Ethiopia', 'et': 'Ethiopia', '埃塞俄比亚': 'Ethiopia',
                'ghana': 'Ghana', 'gha': 'Ghana', 'gh': 'Ghana', '加纳': 'Ghana',
                'tunisia': 'Tunisia', 'tun': 'Tunisia', 'tn': 'Tunisia', '突尼斯': 'Tunisia',
                'sudan': 'Sudan', 'sdn': 'Sudan', 'sd': 'Sudan', '苏丹': 'Sudan',
                'libya': 'Libya', 'lby': 'Libya', 'ly': 'Libya', '利比亚': 'Libya',
                'syria': 'Syria', 'syr': 'Syria', 'sy': 'Syria', '叙利亚': 'Syria',
                'jordan': 'Jordan', 'jor': 'Jordan', 'jo': 'Jordan', '约旦': 'Jordan',
                'lebanon': 'Lebanon', 'lbn': 'Lebanon', 'lb': 'Lebanon', '黎巴嫩': 'Lebanon',
                'palestine': 'Palestine', 'pse': 'Palestine', 'ps': 'Palestine', '巴勒斯坦': 'Palestine',
                'oman': 'Oman', 'omn': 'Oman', 'om': 'Oman', '阿曼': 'Oman',
                'kuwait': 'Kuwait', 'kwt': 'Kuwait', 'kw': 'Kuwait', '科威特': 'Kuwait',
                'qatar': 'Qatar', 'qat': 'Qatar', 'qa': 'Qatar', '卡塔尔': 'Qatar',
                'bahrain': 'Bahrain', 'bhr': 'Bahrain', 'bh': 'Bahrain', '巴林': 'Bahrain',
                'yemen': 'Yemen', 'yem': 'Yemen', 'ye': 'Yemen', '也门': 'Yemen',
                'afghanistan': 'Afghanistan', 'afg': 'Afghanistan', 'af': 'Afghanistan', '阿富汗': 'Afghanistan',
                'uzbekistan': 'Uzbekistan', 'uzb': 'Uzbekistan', 'uz': 'Uzbekistan', '乌兹别克斯坦': 'Uzbekistan',
                'pakistan': 'Pakistan', 'pak': 'Pakistan', 'pk': 'Pakistan', '巴基斯坦': 'Pakistan',
                'nepal': 'Nepal', 'npl': 'Nepal', 'np': 'Nepal', '尼泊尔': 'Nepal',
                'mongolia': 'Mongolia', 'mng': 'Mongolia', 'mn': 'Mongolia', '蒙古': 'Mongolia',
                'georgia': 'Georgia', 'geo': 'Georgia', 'ge': 'Georgia', '格鲁吉亚': 'Georgia',
                'armenia': 'Armenia', 'arm': 'Armenia', 'am': 'Armenia', '亚美尼亚': 'Armenia',
                'azerbaijan': 'Azerbaijan', 'aze': 'Azerbaijan', 'az': 'Azerbaijan', '阿塞拜疆': 'Azerbaijan',
                'turkmenistan': 'Turkmenistan', 'tkm': 'Turkmenistan', 'tm': 'Turkmenistan', '土库曼斯坦': 'Turkmenistan',
                'tajikistan': 'Tajikistan', 'tjk': 'Tajikistan', 'tj': 'Tajikistan', '塔吉克斯坦': 'Tajikistan',
                'kyrgyzstan': 'Kyrgyzstan', 'kgz': 'Kyrgyzstan', 'kg': 'Kyrgyzstan', '吉尔吉斯斯坦': 'Kyrgyzstan',
                'denmark': 'Denmark', 'dnk': 'Denmark', 'dk': 'Denmark', '丹麦': 'Denmark',
                'croatia': 'Croatia', 'hrv': 'Croatia', 'hr': 'Croatia', '克罗地亚': 'Croatia',
                'slovakia': 'Slovakia', 'svk': 'Slovakia', 'sk': 'Slovakia', '斯洛伐克': 'Slovakia',
                'slovenia': 'Slovenia', 'svn': 'Slovenia', 'si': 'Slovenia', '斯洛文尼亚': 'Slovenia',
                'serbia': 'Serbia', 'srb': 'Serbia', 'rs': 'Serbia', '塞尔维亚': 'Serbia',
                'bulgaria': 'Bulgaria', 'bgr': 'Bulgaria', 'bg': 'Bulgaria', '保加利亚': 'Bulgaria',
                'belarus': 'Belarus', 'blr': 'Belarus', 'by': 'Belarus', '白俄罗斯': 'Belarus',
                'moldova': 'Moldova', 'mda': 'Moldova', 'md': 'Moldova', '摩尔多瓦': 'Moldova',
                'lithuania': 'Lithuania', 'ltu': 'Lithuania', 'lt': 'Lithuania', '立陶宛': 'Lithuania',
                'latvia': 'Latvia', 'lva': 'Latvia', 'lv': 'Latvia', '拉脱维亚': 'Latvia',
                'estonia': 'Estonia', 'est': 'Estonia', 'ee': 'Estonia', '爱沙尼亚': 'Estonia',
                'albania': 'Albania', 'alb': 'Albania', 'al': 'Albania', '阿尔巴尼亚': 'Albania',
                'macedonia': 'Macedonia', 'mkd': 'Macedonia', 'mk': 'Macedonia', '北马其顿': 'Macedonia',
                'montenegro': 'Montenegro', 'mne': 'Montenegro', 'me': 'Montenegro', '黑山': 'Montenegro',
                'cyprus': 'Cyprus', 'cyp': 'Cyprus', 'cy': 'Cyprus', '塞浦路斯': 'Cyprus',
                'luxembourg': 'Luxembourg', 'lux': 'Luxembourg', 'lu': 'Luxembourg', '卢森堡': 'Luxembourg',
                'malta': 'Malta', 'mlt': 'Malta', 'mt': 'Malta', '马耳他': 'Malta',
                'iceland': 'Iceland', 'isl': 'Iceland', 'is': 'Iceland', '冰岛': 'Iceland',
                'uruguay': 'Uruguay', 'ury': 'Uruguay', 'uy': 'Uruguay', '乌拉圭': 'Uruguay',
                'paraguay': 'Paraguay', 'pry': 'Paraguay', 'py': 'Paraguay', '巴拉圭': 'Paraguay',
                'bolivia': 'Bolivia', 'bol': 'Bolivia', 'bo': 'Bolivia', '玻利维亚': 'Bolivia',
                'guatemala': 'Guatemala', 'gtm': 'Guatemala', 'gt': 'Guatemala', '危地马拉': 'Guatemala',
                'honduras': 'Honduras', 'hnd': 'Honduras', 'hn': 'Honduras', '洪都拉斯': 'Honduras',
                'elsalvador': 'El Salvador', 'slv': 'El Salvador', 'sv': 'El Salvador', '萨尔瓦多': 'El Salvador',
                'nicaragua': 'Nicaragua', 'nic': 'Nicaragua', 'ni': 'Nicaragua', '尼加拉瓜': 'Nicaragua',
                'costarica': 'Costa Rica', 'cri': 'Costa Rica', 'cr': 'Costa Rica', '哥斯达黎加': 'Costa Rica',
                'panama': 'Panama', 'pan': 'Panama', 'pa': 'Panama', '巴拿马': 'Panama',
                'cuba': 'Cuba', 'cub': 'Cuba', 'cu': 'Cuba', '古巴': 'Cuba',
                'jamaica': 'Jamaica', 'jam': 'Jamaica', 'jm': 'Jamaica', '牙买加': 'Jamaica',
                'haiti': 'Haiti', 'hti': 'Haiti', 'ht': 'Haiti', '海地': 'Haiti',
                'dominicanrep': 'Dominican Rep.', 'dom': 'Dominican Rep.', 'do': 'Dominican Rep.', '多米尼加': 'Dominican Rep.',
                'puertorico': 'Puerto Rico', 'pri': 'Puerto Rico', 'pr': 'Puerto Rico', '波多黎各': 'Puerto Rico',
                'cameroon': 'Cameroon', 'cmr': 'Cameroon', 'cm': 'Cameroon', '喀麦隆': 'Cameroon',
                'senegal': 'Senegal', 'sen': 'Senegal', 'sn': 'Senegal', '塞内加尔': 'Senegal',
                'cotedivoire': "Côte d'Ivoire", 'ivorycoast': "Côte d'Ivoire", 'civ': "Côte d'Ivoire",
                'mali': 'Mali', 'mli': 'Mali', 'ml': 'Mali', '马里': 'Mali',
                'niger': 'Niger', 'ner': 'Niger', 'ne': 'Niger', '尼日尔': 'Niger',
                'chad': 'Chad', 'tcd': 'Chad', 'td': 'Chad', '乍得': 'Chad',
                'sudan': 'Sudan', 'sdn': 'Sudan', 'sd': 'Sudan', '苏丹': 'Sudan',
                'madagascar': 'Madagascar', 'mdg': 'Madagascar', 'mg': 'Madagascar', '马达加斯加': 'Madagascar',
                'zimbabwe': 'Zimbabwe', 'zwe': 'Zimbabwe', 'zw': 'Zimbabwe', '津巴布韦': 'Zimbabwe',
                'mozambique': 'Mozambique', 'moz': 'Mozambique', 'mz': 'Mozambique', '莫桑比克': 'Mozambique',
                'zambia': 'Zambia', 'zmb': 'Zambia', 'zm': 'Zambia', '赞比亚': 'Zambia',
                'angola': 'Angola', 'ago': 'Angola', 'ao': 'Angola', '安哥拉': 'Angola',
                'botswana': 'Botswana', 'bwa': 'Botswana', 'bw': 'Botswana', '博茨瓦纳': 'Botswana',
                'namibia': 'Namibia', 'nam': 'Namibia', 'na': 'Namibia', '纳米比亚': 'Namibia',
                'lesotho': 'Lesotho', 'lso': 'Lesotho', 'ls': 'Lesotho', '莱索托': 'Lesotho',
                'swaziland': 'Swaziland', 'swz': 'Swaziland', 'sz': 'Swaziland', '斯威士兰': 'Swaziland',
                'liberia': 'Liberia', 'lbr': 'Liberia', 'lr': 'Liberia', '利比里亚': 'Liberia',
                'sierraleone': 'Sierra Leone', 'sle': 'Sierra Leone', 'sl': 'Sierra Leone', '塞拉利昂': 'Sierra Leone',
                'guinea': 'Guinea', 'gin': 'Guinea', 'gn': 'Guinea', '几内亚': 'Guinea',
                'guineabissau': 'Guinea-Bissau', 'gnb': 'Guinea-Bissau', 'gw': 'Guinea-Bissau', '几内亚比绍': 'Guinea-Bissau',
                'gambia': 'Gambia', 'gmb': 'Gambia', 'gm': 'Gambia', '冈比亚': 'Gambia',
                'benin': 'Benin', 'ben': 'Benin', 'bj': 'Benin', '贝宁': 'Benin',
                'togo': 'Togo', 'tgo': 'Togo', 'tg': 'Togo', '多哥': 'Togo',
                'burkinafaso': 'Burkina Faso', 'bfa': 'Burkina Faso', 'bf': 'Burkina Faso', '布基纳法索': 'Burkina Faso',
                'mauritania': 'Mauritania', 'mrt': 'Mauritania', 'mr': 'Mauritania', '毛里塔尼亚': 'Mauritania',
                'malawi': 'Malawi', 'mwi': 'Malawi', 'mw': 'Malawi', '马拉维': 'Malawi',
                'rwanda': 'Rwanda', 'rwa': 'Rwanda', 'rw': 'Rwanda', '卢旺达': 'Rwanda',
                'uganda': 'Uganda', 'uga': 'Uganda', 'ug': 'Uganda', '乌干达': 'Uganda',
                'somalia': 'Somalia', 'som': 'Somalia', 'so': 'Somalia', '索马里': 'Somalia',
                'djibouti': 'Djibouti', 'dji': 'Djibouti', 'dj': 'Djibouti', '吉布提': 'Djibouti',
                'eritrea': 'Eritrea', 'eri': 'Eritrea', 'er': 'Eritrea', '厄立特里亚': 'Eritrea',
                'centralafricanrep': 'Central African Rep.', 'caf': 'Central African Rep.', 'cf': 'Central African Rep.', '中非': 'Central African Rep.',
                'gabon': 'Gabon', 'gab': 'Gabon', 'ga': 'Gabon', '加蓬': 'Gabon',
                'equatorialguinea': 'Eq. Guinea', 'gnq': 'Eq. Guinea', 'gq': 'Eq. Guinea', '赤道几内亚': 'Eq. Guinea',
                'republicofcongo': 'Congo', 'cog': 'Congo', 'cg': 'Congo', '刚果': 'Congo',
                'democraticrepublicofcongo': 'Dem. Rep. Congo', 'cod': 'Dem. Rep. Congo', 'cd': 'Dem. Rep. Congo', '刚果金': 'Dem. Rep. Congo',
                'southsudan': 'S. Sudan', 'ssd': 'S. Sudan', 'ss': 'S. Sudan', '南苏丹': 'S. Sudan',
                'mauritius': 'Mauritius', 'mus': 'Mauritius', 'mu': 'Mauritius', '毛里求斯': 'Mauritius',
                'seychelles': 'Seychelles', 'syc': 'Seychelles', 'sc': 'Seychelles', '塞舌尔': 'Seychelles',
                'comoros': 'Comoros', 'com': 'Comoros', 'km': 'Comoros', '科摩罗': 'Comoros',
                'capeverde': 'Cape Verde', 'cpv': 'Cape Verde', 'cv': 'Cape Verde', '佛得角': 'Cape Verde',
                'saotomeandprincipe': 'São Tomé and Principe', 'stp': 'São Tomé and Principe', 'st': 'São Tomé and Principe', '圣多美': 'São Tomé and Principe',
                'westernsahara': 'W. Sahara', 'esh': 'W. Sahara', 'eh': 'W. Sahara', '西撒哈拉': 'W. Sahara',
                'antiguaandbarbuda': 'Antigua and Barb.', 'atg': 'Antigua and Barb.', 'ag': 'Antigua and Barb.', '安提瓜': 'Antigua and Barb.',
                'dominica': 'Dominica', 'dma': 'Dominica', 'dm': 'Dominica', '多米尼克': 'Dominica',
                'saintlucia': 'Saint Lucia', 'lca': 'Saint Lucia', 'lc': 'Saint Lucia', '圣卢西亚': 'Saint Lucia',
                'saintvincentandthegrenadines': 'St. Vin. and Gren.', 'vct': 'St. Vin. and Gren.', 'vc': 'St. Vin. and Gren.', '圣文森特': 'St. Vin. and Gren.',
                'grenada': 'Grenada', 'grd': 'Grenada', 'gd': 'Grenada', '格林纳达': 'Grenada',
                'barbados': 'Barbados', 'brb': 'Barbados', 'bb': 'Barbados', '巴巴多斯': 'Barbados',
                'trinidadandtobago': 'Trinidad and Tobago', 'tto': 'Trinidad and Tobago', 'tt': 'Trinidad and Tobago', '特立尼达': 'Trinidad and Tobago',
                'belize': 'Belize', 'blz': 'Belize', 'bz': 'Belize', '伯利兹': 'Belize',
                'guyana': 'Guyana', 'guy': 'Guyana', 'gy': 'Guyana', '圭亚那': 'Guyana',
                'suriname': 'Suriname', 'sur': 'Suriname', 'sr': 'Suriname', '苏里南': 'Suriname',
                'ecuador': 'Ecuador', 'ecu': 'Ecuador', 'ec': 'Ecuador', '厄瓜多尔': 'Ecuador',
                'fiji': 'Fiji', 'fji': 'Fiji', 'fj': 'Fiji', '斐济': 'Fiji',
                'papuanewguinea': 'Papua New Guinea', 'png': 'Papua New Guinea', 'pg': 'Papua New Guinea', '巴布亚新几内亚': 'Papua New Guinea',
                'solomonis': 'Solomon Is.', 'slb': 'Solomon Is.', 'sb': 'Solomon Is.', '所罗门群岛': 'Solomon Is.',
                'bahamas': 'Bahamas', 'bhs': 'Bahamas', 'bs': 'Bahamas', '巴哈马': 'Bahamas',
                'gambia': 'Gambia', 'gmb': 'Gambia', 'gm': 'Gambia', '冈比亚': 'Gambia',
                'netherlands': 'Netherlands', 'nld': 'Netherlands', 'nl': 'Netherlands', '荷兰': 'Netherlands',
                'micronesia': 'Micronesia', 'fsm': 'Micronesia', 'fm': 'Micronesia', '密克罗尼西亚': 'Micronesia',
                'luxembourg': 'Luxembourg', 'lux': 'Luxembourg', 'lu': 'Luxembourg', '卢森堡': 'Luxembourg',
                'newzealand': 'New Zealand', 'nzl': 'New Zealand', 'nz': 'New Zealand', '新西兰': 'New Zealand',
                'timorleste': 'Timor-Leste', 'tls': 'Timor-Leste', 'tl': 'Timor-Leste', '东帝汶': 'Timor-Leste',
                'brunei': 'Brunei', 'brn': 'Brunei', 'bn': 'Brunei', '文莱': 'Brunei',
                'bhutan': 'Bhutan', 'btn': 'Bhutan', 'bt': 'Bhutan', '不丹': 'Bhutan'
              };

              async function fetchJson(urls) {
                const list = Array.isArray(urls) ? urls : [urls];
                for (const url of list) {
                  try {
                    const r = await fetch(url);
                    if (!r.ok) continue;
                    const j = await r.json();
                    if (j) return j;
                  } catch (_) { console.warn('Map fetch failed:', url); }
                }
                return null;
              }

              const loadedScripts = new Set();
              function loadScript(url) {
                if (loadedScripts.has(url)) return Promise.resolve();
                return new Promise((resolve, reject) => {
                  const script = document.createElement('script');
                  script.src = url;
                  script.onload = () => { loadedScripts.add(url); resolve(); };
                  script.onerror = () => reject(new Error('Script load failed: ' + url));
                  document.head.appendChild(script);
                });
              }

              let worldCache = null;
              async function getWorldGeo() {
                if (worldCache) return worldCache;
                worldCache = await fetchJson([
                  COUNTRIES_CDN + '/new-world.geojson',
                  ECHARTS_GEO + '/world.json',
                  CHINA_CDN + '/world.json'
                ]);
                return worldCache;
              }

              try {
                for (const mapName of missingMaps) {
                  const clean = (mapName + '').toLowerCase().replace(/_svg$|_map$/g, '').trim();
                  const norm = clean.replace(/[^a-z0-9\u4e00-\u9fa5]/g, '');
                  const n = norm.replace(/[^a-z0-9]/g, '');
                  let geoJson = null;

                  if (PROVINCE_ALIAS[norm] || PROVINCE_ALIAS[mapName]) {
                    const province = PROVINCE_ALIAS[norm] || PROVINCE_ALIAS[mapName];
                    geoJson = await fetchJson([CHINA_CDN + '/province/' + province + '.json']);
                  } else if (norm === 'hk' || norm === 'hongkong' || norm === '香港') {
                    geoJson = await fetchJson([ECHARTS_GEO + '/HK.json', CHINA_CDN + '/province/xianggang.json']);
                  } else if (COUNTRY_MAPS[norm] || COUNTRY_MAPS[n]) {
                    const sub = COUNTRY_MAPS[norm] || COUNTRY_MAPS[n];
                    try {
                      await loadScript(COUNTRIES_JS + '/' + sub.script);
                      const registered = echarts.getMap(sub.registeredAs);
                      if (registered) geoJson = registered;
                    } catch (e) { console.warn('Subdivision map load failed:', mapName, e); }
                  }
                  if (!geoJson) {
                    const world = await getWorldGeo();
                    if (world && world.features) {
                      const exactName = COUNTRY_ALIAS[norm] || COUNTRY_ALIAS[n] || COUNTRY_ALIAS[mapName];
                      const feature = world.features.find(f => {
                      if (!f || !f.properties) return false;
                        const p = f.properties;
                        const name = (p.name || p.NAME || p.admin || '').trim();
                        if (!name) return false;
                        if (exactName && name === exactName) return true;
                        const fname = name.toLowerCase().replace(/[^a-z0-9]/g, '');
                        if (fname === n) return true;
                        if (n.length >= 2 && (fname.includes(n) || n.includes(fname))) return true;
                        if (n.length <= 4 && fname.startsWith(n)) return true;
                        return false;
                    });
                    if (feature) {
                        const f = JSON.parse(JSON.stringify(feature));
                        if (f.properties && mapName && f.properties.name !== mapName) {
                          f.properties.name = mapName;
                        }
                        geoJson = { type: 'FeatureCollection', features: [f] };
                      }
                    }
                  }
                  const canRegister = geoJson && !(Array.isArray(geoJson.features) && geoJson.features.length === 0);
                  if (canRegister) {
                    echarts.registerMap(mapName, geoJson);
                  } else if (geoJson === null && (COUNTRY_MAPS[norm] || COUNTRY_MAPS[n])) {
                    console.warn('Map fetch failed for:', mapName);
                  }
                }
              } catch (e) {
                console.error("Map load error:", e);
              }
            }

            opt.toolbox = opt.toolbox || { feature: {} };
            opt.toolbox.feature = opt.toolbox.feature || {};
            delete opt.toolbox.feature.saveAsImage;
            var hasOtherFeature = Object.keys(opt.toolbox.feature).some(function(k) {
              var v = opt.toolbox.feature[k];
              return v !== undefined && v !== null && v !== false;
            });
            if (!hasOtherFeature) opt.toolbox.show = false;

            if (seq !== renderSeq) return;
            clearError();
            try {
              originalSetOption(opt, true);
            } catch (err) {
              if (err && err.message && err.message.includes('regions')) {
                const mapRefs = [];
                if (opt.series) (Array.isArray(opt.series) ? opt.series : [opt.series]).forEach(s => { if (s.map) mapRefs.push(s.map); });
                if (opt.geo) (Array.isArray(opt.geo) ? opt.geo : [opt.geo]).forEach(g => { if (g.map) mapRefs.push(g.map); });
                const unloaded = [...new Set(mapRefs)].filter(m => !echarts.getMap(m));
                throw new Error('Map failed to load' + (unloaded.length ? ': ' + unloaded.join(', ') + '. Check map name (e.g. "world", "USA", "china", "Iceland").' : ''));
              }
              throw err;
            }
          }

          function showError(error) {
            console.error("Error executing chart code:", error);
            const el = document.getElementById('chart-error');
            el.innerHTML =
              '<div style="color: #ef4444; padding: 20px; font-family: sans-serif; height: 100%; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; background: rgba(239, 68, 68, 0.05);">' +
              '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom: 16px; opacity: 0.5;"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path></svg>' +
              '<h3 style="margin: 0 0 8px 0; font-size: 18px;">Sandbox Execution Error</h3>' +
              '<pre style="margin: 0; padding: 12px; background: rgba(0,0,0,0.05); border-radius: 6px; max-width: 80%; overflow: auto; font-size: 12px; text-align: left; white-space: pre-wrap;"></pre></div>';
            el.querySelector('pre').textContent = (error && error.message) ? error.message : String(error);
            el.style.display = 'block';
          }
          
          window.addEventListener('resize', () => {
            if (myChart) myChart.resize();
          });

          // Signal parent that iframe is ready
          window.parent.postMessage({ type: 'iframeReady' }, '*');
        </script>
      </body>
    </html>
`;
