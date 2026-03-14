"use client";

import React, { useEffect, useRef, useImperativeHandle, forwardRef, useState, useMemo } from "react";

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
      if (event.data?.type === 'iframeReady') {
        setIsReady(true);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    if (isReady && iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage({ 
        type: 'render', 
        code, 
        theme,
        palette,
        backgroundColor,
        fontFamily
      }, '*');
    }
  }, [isReady, code, theme, palette, backgroundColor, fontFamily]);

  useEffect(() => {
    if (isReady && iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage({
        type: 'updateCustomizations',
        palette,
        backgroundColor,
        fontFamily
      }, '*');
    }
  }, [isReady, palette, backgroundColor, fontFamily]);

  const html = useMemo(() => `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; }
          #chart-container { width: 100%; height: 100%; }
          ::-webkit-scrollbar { width: 8px; height: 8px; }
          ::-webkit-scrollbar-track { background: transparent; }
          ::-webkit-scrollbar-thumb { background: rgba(156, 163, 175, 0.5); border-radius: 4px; }
          ::-webkit-scrollbar-thumb:hover { background: rgba(107, 114, 128, 0.8); }
        </style>
        <script src="https://cdn.jsdelivr.net/npm/echarts@5.5.0/dist/echarts.min.js"></script>
        <script src="https://cdn.jsdelivr.net/npm/echarts-gl@2.0.9/dist/echarts-gl.min.js"></script>
        <script src="https://cdn.jsdelivr.net/npm/echarts-wordcloud@2.1.0/dist/echarts-wordcloud.min.js"></script>
        <script src="https://code.jquery.com/jquery-3.7.1.min.js"></script>
      </head>
      <body>
        <div id="chart-container"></div>
        <script>
          let myChart = null;
          let currentOption = null;
          let lastData = null;
          let isInternalSetOption = false;
          let originalSetOption = null;
          
          window.addEventListener('message', function(event) {
            const data = event.data;
            if (!data || !data.type) return;
            
            if (data.type === 'render' || data.type === 'updateCustomizations') {
              lastData = Object.assign({}, lastData, data);
            }
            
            if (data.type === 'render') {
              if (myChart) {
                myChart.dispose();
              }
              
              const dom = document.getElementById('chart-container');
              myChart = echarts.init(dom, data.theme === 'dark' ? 'dark' : null, { renderer: 'canvas' });
              originalSetOption = myChart.setOption.bind(myChart);
              
              myChart.setOption = function(opt, notMerge) {
                if (isInternalSetOption) {
                  originalSetOption(opt, notMerge);
                } else {
                  currentOption = opt;
                  isInternalSetOption = true;
                  applyCustomizationsAndRender(lastData).then(() => {
                    isInternalSetOption = false;
                  }).catch(err => {
                    isInternalSetOption = false;
                    showError(err);
                  });
                }
              };
              
              try {
                if (typeof data.code === 'string') {
                  let codeStr = data.code.trim();
                  if (codeStr.startsWith('{') && codeStr.endsWith('}')) {
                    codeStr = 'return ' + codeStr + ';';
                  } else {
                    codeStr = codeStr + '\\nif (typeof option !== "undefined") return option; return null;';
                  }
                  
                  const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
                  const fn = new AsyncFunction('myChart', 'echarts', '$', 'theme', codeStr);
                  
                  fn(myChart, echarts, $, data.theme).then(option => {
                    if (option) {
                      myChart.setOption(option, true);
                    }
                  }).catch(showError);
                  
                } else if (typeof data.code === 'object') {
                  myChart.setOption(data.code, true);
                }
              } catch (error) {
                showError(error);
              }
            } else if (data.type === 'updateCustomizations') {
              if (myChart && currentOption) {
                isInternalSetOption = true;
                applyCustomizationsAndRender(lastData).then(() => {
                  isInternalSetOption = false;
                }).catch(err => {
                  isInternalSetOption = false;
                  showError(err);
                });
              }
            } else if (data.action === 'export') {
              if (myChart) {
                const url = myChart.getDataURL({
                  type: data.type,
                  pixelRatio: 2,
                  backgroundColor: data.bgColor
                });
                const link = document.createElement("a");
                link.download = "chart." + (data.type === 'jpeg' ? 'jpg' : 'png');
                link.href = url;
                link.click();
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
          
          async function applyCustomizationsAndRender(data) {
            const opt = Object.assign({}, currentOption);
            
            if (data.palette && data.palette.length > 0) {
              opt.color = data.palette;
              if (opt.series) {
                opt.series = (Array.isArray(opt.series) ? opt.series : [opt.series]).map(s => {
                  const newS = Object.assign({}, s);
                  delete newS.color;
                  if (newS.itemStyle) { newS.itemStyle = Object.assign({}, newS.itemStyle); delete newS.itemStyle.color; }
                  if (newS.lineStyle) { newS.lineStyle = Object.assign({}, newS.lineStyle); delete newS.lineStyle.color; }
                  if (newS.areaStyle) { newS.areaStyle = Object.assign({}, newS.areaStyle); delete newS.areaStyle.color; }
                  if (Array.isArray(newS.data)) {
                    newS.data = newS.data.map(d => {
                      if (d && typeof d === 'object') {
                        const newD = Object.assign({}, d);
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
            
            opt.backgroundColor = data.backgroundColor || 'transparent';
            document.body.style.backgroundColor = opt.backgroundColor;
            
            if (data.fontFamily) {
              opt.textStyle = Object.assign({}, opt.textStyle || {}, { fontFamily: data.fontFamily });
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
              try {
                const res = await fetch('https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson');
                const worldGeoJson = await res.json();
                missingMaps.forEach(mapName => {
                  const cleanName = mapName.toLowerCase().replace(/_svg$/, '').replace(/_map$/, '').replace(/[^a-z0-9]/g, '');
                  if (cleanName === 'world') {
                    echarts.registerMap(mapName, worldGeoJson);
                  } else if (cleanName === 'iceland') {
                    const feature = worldGeoJson.features.find(f => f.properties.ISO_A3 === 'ISL');
                    echarts.registerMap(mapName, { type: 'FeatureCollection', features: feature ? [feature] : [] });
                  } else {
                    const feature = worldGeoJson.features.find(f => {
                      if (!f || !f.properties) return false;
                      const name = (f.properties.ADMIN || f.properties.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                      const isoA3 = (f.properties.ISO_A3 || '').toLowerCase();
                      return name === cleanName || isoA3 === cleanName ||
                             (cleanName === 'usa' && name === 'unitedstatesofamerica') ||
                             (cleanName === 'us' && name === 'unitedstatesofamerica') ||
                             (cleanName === 'uk' && name === 'unitedkingdom') ||
                             (cleanName === 'china' && name === 'china');
                    });
                    if (feature) {
                      echarts.registerMap(mapName, { type: 'FeatureCollection', features: [feature] });
                    } else {
                      echarts.registerMap(mapName, { type: 'FeatureCollection', features: [] });
                    }
                  }
                });
              } catch (e) {
                console.error("Map load error", e);
              }
            }

            originalSetOption(opt, true);
          }

          function showError(error) {
            console.error("Error executing chart code:", error);
            document.getElementById('chart-container').innerHTML = 
              '<div style="color: #ef4444; padding: 20px; font-family: sans-serif; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; background: rgba(239, 68, 68, 0.05);">' + 
              '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom: 16px; opacity: 0.5;"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path></svg>' +
              '<h3 style="margin: 0 0 8px 0; font-size: 18px;">Sandbox Execution Error</h3>' +
              '<pre style="margin: 0; padding: 12px; background: rgba(0,0,0,0.05); border-radius: 6px; max-width: 80%; overflow: auto; font-size: 12px; text-align: left;">' + error.message + '</pre></div>';
          }
          
          window.addEventListener('resize', () => {
            if (myChart) myChart.resize();
          });

          // Signal parent that iframe is ready
          window.parent.postMessage({ type: 'iframeReady' }, '*');
        </script>
      </body>
    </html>
  `, []);

  return (
    <iframe
      ref={iframeRef}
      srcDoc={html}
      style={{ width: '100%', height: '100%', border: 'none', display: isReady ? 'block' : 'none' }}
      sandbox="allow-scripts allow-same-origin"
    />
  );
});

ChartSandbox.displayName = 'ChartSandbox';
export default ChartSandbox;
