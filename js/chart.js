// Pythia – graf (TradingView Lightweight Charts v4)
import { COL, DUR, PAR, MARKERS, PATTERNS, CHART } from './config.js';
import { nearLevels } from './analysis.js';

export function createChartView(el) {
  if (!window.LightweightCharts) { el.innerHTML = '<p class="note" style="padding:20px">Knihovnu grafu se nepodařilo načíst.</p>'; return null; }
  const chart = LightweightCharts.createChart(el, {
    autoSize: true,
    layout: { background: { type: 'solid', color: '#0d1220' }, textColor: '#8d97aa', fontFamily: 'Manrope, sans-serif' },
    grid: { vertLines: { color: '#161e2d' }, horzLines: { color: '#161e2d' } },
    rightPriceScale: { borderColor: '#232c3d' }, timeScale: { borderColor: '#232c3d' }, crosshair: { mode: 0 },
    handleScroll: { vertTouchDrag: false } // na mobilu svislý tah prstem posouvá stránku, ne graf
  });
  const cs = chart.addCandlestickSeries({ upColor: '#22c55e', downColor: '#ef4444', borderVisible: false, wickUpColor: '#22c55e', wickDownColor: '#ef4444' });
  const vol = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: '', lastValueVisible: false, priceLineVisible: false });
  vol.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
  const lo = { lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
  const s50 = chart.addLineSeries({ ...lo, color: '#f7931a' }), s200 = chart.addLineSeries({ ...lo, color: '#a78bfa' });
  let lvLines = [], planLines = [], tradeLines = [], tradeMarks = [], patSeries = [], A = null, candles = [], tf = '1d', show = {};

  const ohlc = ({ time, open, high, low, close }) => ({ time, open, high, low, close });

  function markers() {
    const M = MARKERS, lastT = candles[candles.length - 1].time, recent = lastT - DUR[tf] * M.recentBars;
    const label = e => {
      if (e.layer === 'fund' && M.fundAlwaysLabel) return true;
      if (e.kind === 'forming') return true;
      return e.t >= recent ? e.imp >= M.recentMinImp : e.imp >= M.oldMinImp;
    };
    const ev = A.ev.filter(e => show[e.layer] && !(M.hidePivots && e.kind === 'pivot')).map(e => ({
      time: e.t, position: e.dir > 0 ? 'belowBar' : 'aboveBar', shape: e.dir > 0 ? 'arrowUp' : e.dir < 0 ? 'arrowDown' : 'circle',
      color: COL[e.layer], size: label(e) ? 1 : 0.6, text: label(e) ? e.short.replace('★ ', '★') : ''
    }));
    const tm = show.trd ? tradeMarks : [];
    cs.setMarkers([...ev, ...tm].sort((a, b) => a.time - b.time));
  }
  function levels() {
    lvLines.forEach(l => cs.removePriceLine(l)); lvLines = [];
    if (!show.lvl) return;
    const { above, below } = nearLevels(A, candles[candles.length - 1].close);
    [...above.slice(0, 2), ...below.slice(0, 2)].forEach(l => lvLines.push(cs.createPriceLine({ price: l.p, color: 'rgba(247,147,26,.8)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '' })));
  }
  function patterns() {
    patSeries.forEach(s => chart.removeSeries(s)); patSeries = [];
    if (!show.pat) return;
    const since = candles[candles.length - 1].time - DUR[tf] * PATTERNS.recentBars;
    A.pats.filter(p => p.strong && p.segs.some(g => g.t2 >= since)).forEach(p => {
      p.segs.forEach(g => {
        if (g.t2 <= g.t1) return;
        const s = chart.addLineSeries({ color: PATTERNS.color, lineWidth: PATTERNS.width, lineStyle: g.dash || p.forming ? 2 : 0, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null });
        s.setData([{ time: g.t1, value: g.v1 }, { time: g.t2, value: g.v2 }]); patSeries.push(s);
      });
    });
  }

  return {
    render(c, analysis, timeframe, visibility) {
      candles = c; A = analysis; tf = timeframe; show = visibility;
      chart.applyOptions({ timeScale: { timeVisible: tf === '4h', secondsVisible: false } });
      cs.setData(c.map(ohlc));
      vol.setData(c.map(x => ({ time: x.time, value: x.volume, color: x.close >= x.open ? 'rgba(34,197,94,.28)' : 'rgba(239,68,68,.28)' })));
      s50.setData(c.map((x, i) => A.m50[i] == null ? null : { time: x.time, value: A.m50[i] }).filter(Boolean));
      s200.setData(c.map((x, i) => A.m200[i] == null ? null : { time: x.time, value: A.m200[i] }).filter(Boolean));
      planLines.forEach(l => cs.removePriceLine(l)); planLines = [];
      markers(); levels(); patterns();
      const d = DUR[tf], narrow = el.clientWidth < 600 ? CHART.mobileViewFactor : 1; chart.timeScale().setVisibleRange({ from: c[c.length - 1].time - d * Math.round(PAR[tf].view * narrow), to: c[c.length - 1].time + d * 5 });
    },
    update(bar) { cs.update(ohlc(bar)); },
    refresh(layer) { if (!A) return; if (layer === 'lvl') levels(); else if (layer === 'pat') patterns(); else markers(); },
    showPlan(x) {
      planLines.forEach(l => cs.removePriceLine(l));
      planLines = [[x.entry, '#e8ecf3', 'Vstup'], [x.sl, '#ef4444', 'SL'], [x.tp1, '#22c55e', 'TP1'], [x.tp2, '#22c55e', 'TP2']]
        .map(([price, color, title]) => cs.createPriceLine({ price, color, lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title }));
    },
    // Obchody z deníku: čáry pro aktivní, značky vstupů a výstupů
    setTrades(list) {
      tradeLines.forEach(l => cs.removePriceLine(l)); tradeLines = [];
      if (!candles.length) return;
      const first = candles[0].time, dur = DUR[tf], snap = t => { let lo = 0, hi = candles.length - 1; if (t < first) return null; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (candles[m].time <= t) lo = m; else hi = m - 1; } return candles[lo].time; };
      tradeMarks = [];
      list.forEach(t => {
        const ot = t.openedAt && snap(t.openedAt), ct = t.closedAt && t.status === 'closed' && snap(t.closedAt);
        if (ot) tradeMarks.push({ time: ot, position: t.L ? 'belowBar' : 'aboveBar', shape: t.L ? 'arrowUp' : 'arrowDown', color: '#f7931a', text: (t.L ? 'Long ' : 'Short ') + 'vstup' });
        if (ct) tradeMarks.push({ time: ct, position: 'aboveBar', shape: 'square', color: t.pnl >= 0 ? '#22c55e' : '#ef4444', text: (t.pnl >= 0 ? '+' : '') + Math.round(t.pnl) + ' $' });
        if (show.trd && (t.status === 'open' || t.status === 'pending')) {
          tradeLines.push(cs.createPriceLine({ price: t.entry, color: '#f7931a', lineWidth: 1, lineStyle: t.status === 'pending' ? 2 : 0, axisLabelVisible: true, title: (t.L ? 'Long' : 'Short') + (t.status === 'pending' ? ' čeká' : '') }));
          tradeLines.push(cs.createPriceLine({ price: t.sl, color: '#ef4444', lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: 'SL' }));
          tradeLines.push(cs.createPriceLine({ price: t.target === 'tp2' ? t.tp2 : t.tp1, color: '#22c55e', lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: 'Cíl' }));
        }
      });
      markers();
    },
    focus(t) { const d = DUR[tf]; chart.timeScale().setVisibleRange({ from: t - d * 60, to: t + d * 30 }); }
  };
}
