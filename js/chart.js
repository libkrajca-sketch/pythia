// Pythia – graf (TradingView Lightweight Charts v4)
import { COL, DUR, PAR, MARKERS, PATTERNS, CHART, LEVELS, VPROFILE, RSIV, FIB } from './config.js';
import { nearLevels } from './analysis.js';

const nfAxis = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });

/* ---------- Patterny: vlastní vykreslování (series primitive) ---------- */
// Kreslí výplň, hrany, název, bod průrazu, cíl formace a tečky na vrcholech.
function createPatternsPrimitive() {
  let chart = null, series = null, requestUpdate = null, items = [], lastIdx = 0, boxes = [], targetIds = new Set();
  // Popisek bez překrývání: když místo zabírá jiný popisek, posune se o řádek výš (max 3×), jinak se vynechá
  function label(ctx, text, x, y, color, below) {
    ctx.font = `600 ${PATTERNS.fontPx}px Manrope, sans-serif`;
    const w = ctx.measureText(text).width, h = PATTERNS.fontPx + 3;
    for (let k = 0; k < 4; k++) {
      const yy = below ? y + k * h : y - k * h, top = below ? yy : yy - h;
      const hit = boxes.some(b => x < b.x + b.w && x + w > b.x && top < b.y + b.h && top + h > b.y);
      if (!hit) { boxes.push({ x, y: top, w, h }); ctx.fillStyle = color; ctx.textBaseline = below ? 'top' : 'bottom'; ctx.fillText(text, x, yy); return; }
    }
  }
  const X = i => chart.timeScale().logicalToCoordinate(i);
  const Y = p => series.priceToCoordinate(p);
  const rgba = a => `rgba(${PATTERNS.rgb},${a})`;

  function drawItem(ctx, p) {
    const faded = !p.forming && p.end < lastIdx - PATTERNS.freshBars;
    const a = faded ? PATTERNS.fadedAlpha : 1;
    ctx.lineWidth = PATTERNS.width; ctx.strokeStyle = rgba(0.9 * a); ctx.fillStyle = rgba(PATTERNS.fillAlpha * a);
    const pt = (i, v) => [X(i), Y(v)];
    let labelAt = null;

    if (p.kind === 'two') {
      const [u1, u2, l1, l2] = [pt(p.up[0], p.up[1]), pt(p.up[2], p.up[3]), pt(p.lo[0], p.lo[1]), pt(p.lo[2], p.lo[3])];
      if ([u1, u2, l1, l2].some(q => q[0] == null || q[1] == null)) return;
      ctx.beginPath(); ctx.moveTo(...u1); ctx.lineTo(...u2); ctx.lineTo(...l2); ctx.lineTo(...l1); ctx.closePath(); ctx.fill();   // 1) výplň
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(...u1); ctx.lineTo(...u2); ctx.moveTo(...l1); ctx.lineTo(...l2); ctx.stroke();                  // hrany
      labelAt = [u1[0], Math.min(u1[1], u2[1]) - 8];
    } else if (p.kind === 'double') {
      const [k1, k2] = [pt(p.peaks[0][0], p.peaks[0][1]), pt(p.peaks[1][0], p.peaks[1][1])];
      const [n1, n2] = [pt(p.neck[0], p.neck[1]), pt(p.neck[2], p.neck[3])];
      if ([k1, k2, n1, n2].some(q => q[0] == null || q[1] == null)) return;
      ctx.beginPath(); ctx.moveTo(...k1); ctx.lineTo(...k2); ctx.lineTo(k2[0], n1[1]); ctx.lineTo(n1[0], n1[1]); ctx.closePath(); ctx.fill();
      ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(...k1); ctx.lineTo(...k2); ctx.stroke();
      ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(...n1); ctx.lineTo(...n2); ctx.stroke(); ctx.setLineDash([]);     // neckline
      ctx.fillStyle = rgba(a); [k1, k2].forEach(q => { ctx.beginPath(); ctx.arc(q[0], q[1], 3, 0, Math.PI * 2); ctx.fill(); }); // 6) tečky
      labelAt = [k1[0], Math.min(k1[1], k2[1]) - 8];
    }

    // 2) název přímo u formace
    if (labelAt && PATTERNS.showNames) {
      label(ctx, p.forming ? p.name + ' · tvoří se' : p.name, labelAt[0], labelAt[1], rgba(0.85 * a), false);
    }

    // 3) bod průrazu + šipka, 4) cíl podle výšky formace
    if (p.brk) {
      const [bx, by] = pt(p.brk.i, p.brk.p);
      if (bx != null && by != null) {
        const c = p.dir > 0 ? '34,197,94' : '239,68,68';
        ctx.fillStyle = `rgba(${c},${a})`; ctx.strokeStyle = rgba(a); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(bx, by, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        const d = p.dir > 0 ? -1 : 1;                                                                                    // šipka ve směru průrazu
        ctx.beginPath(); ctx.moveTo(bx, by + d * 9); ctx.lineTo(bx - 5, by + d * 15); ctx.lineTo(bx + 5, by + d * 15); ctx.closePath();
        ctx.fillStyle = `rgba(${c},${a})`; ctx.fill();
        if (p.target && PATTERNS.showTargets && targetIds.has(p)) {
          const ty = Y(p.target), tx2 = X(p.brk.i + PATTERNS.targetBars);
          if (ty != null && tx2 != null) {
            ctx.strokeStyle = `rgba(${c},0.9)`; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
            ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, ty); ctx.lineTo(tx2, ty); ctx.stroke(); ctx.setLineDash([]);
            label(ctx, 'Cíl ~' + nfAxis.format(p.target), bx + 6, ty + (p.dir > 0 ? -3 : 3), `rgba(${c},1)`, p.dir < 0);
          }
        }
      }
    }
  }

  const renderer = {
    draw(target) {
      if (!chart || !series || !items.length) return;
      target.useMediaCoordinateSpace(({ context: ctx }) => { ctx.save(); boxes = []; items.forEach(p => drawItem(ctx, p)); ctx.restore(); });
    }
  };
  const view = { renderer: () => renderer, zOrder: () => 'top' };

  return {
    attached(param) { chart = param.chart; series = param.series; requestUpdate = param.requestUpdate; },
    detached() { chart = series = null; },
    updateAllViews() {},
    paneViews() { return [view]; },
    set(list, last) {
      // nejnovější vpředu, aby měly přednost při umisťování popisků; cíl jen u maxTargets nejnovějších průrazů
      items = list.slice().sort((a, b) => b.end - a.end); lastIdx = last;
      targetIds = new Set(items.filter(p => p.brk && p.target && !p.forming && p.end >= last - PATTERNS.freshBars).slice(0, PATTERNS.maxTargets));
      requestUpdate && requestUpdate();
    }
  };
}

/* ---------- Pozadí: zóny úrovní a volume profile (kreslí se pod svíčky) ---------- */
function createBackdropPrimitive() {
  let chart = null, series = null, requestUpdate = null, zones = [], candles = [], vpOn = false;
  const Y = p => series.priceToCoordinate(p);
  function drawZones(ctx, w) {
    zones.forEach(z => {
      const y1 = Y(z.hi), y2 = Y(z.lo); if (y1 == null || y2 == null) return;
      ctx.fillStyle = `rgba(${LEVELS.zoneRgb},${z.a})`; ctx.fillRect(0, Math.min(y1, y2), w, Math.max(1, Math.abs(y2 - y1)));
    });
  }
  // objem rozdělený rovnoměrně mezi low a high každé viditelné svíčky
  function drawVP(ctx, w) {
    const r = chart.timeScale().getVisibleLogicalRange(); if (!r || !candles.length) return;
    const a = Math.max(0, Math.floor(r.from)), b = Math.min(candles.length - 1, Math.ceil(r.to)); if (b - a < 5) return;
    const vis = candles.slice(a, b + 1), lo = Math.min(...vis.map(c => c.low)), hi = Math.max(...vis.map(c => c.high)), N = VPROFILE.bins, step = (hi - lo) / N;
    if (!(step > 0)) return;
    const bins = new Array(N).fill(0);
    vis.forEach(c => {
      const i1 = Math.min(N - 1, Math.floor((c.low - lo) / step)), i2 = Math.min(N - 1, Math.floor((c.high - lo) / step)), v = c.volume / (i2 - i1 + 1);
      for (let k = i1; k <= i2; k++) bins[k] += v;
    });
    const mx = Math.max(...bins), poc = bins.indexOf(mx), maxW = w * VPROFILE.widthPct;
    bins.forEach((v, k) => {
      const y1 = Y(lo + (k + 1) * step), y2 = Y(lo + k * step); if (y1 == null || y2 == null) return;
      const bw = v / mx * maxW;
      ctx.fillStyle = k === poc ? VPROFILE.poc : `rgba(${VPROFILE.rgb},${VPROFILE.alpha})`;
      ctx.fillRect(w - bw, Math.min(y1, y2) + 0.5, bw, Math.max(1, Math.abs(y2 - y1) - 1));
    });
  }
  const renderer = {
    draw(target) {
      if (!chart || !series) return;
      target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => { ctx.save(); drawZones(ctx, mediaSize.width); if (vpOn) drawVP(ctx, mediaSize.width); ctx.restore(); });
    }
  };
  const view = { renderer: () => renderer, zOrder: () => 'bottom' };
  return {
    attached(param) {
      chart = param.chart; series = param.series; requestUpdate = param.requestUpdate;
      chart.timeScale().subscribeVisibleLogicalRangeChange(() => vpOn && requestUpdate && requestUpdate());
    },
    detached() { chart = series = null; },
    updateAllViews() {},
    paneViews() { return [view]; },
    set(z, c, vp) { zones = z; candles = c; vpOn = vp; requestUpdate && requestUpdate(); }
  };
}

/* ---------- Fibonacci: úrovně návratu a extenze posledního pohybu (od začátku pohybu doprava) ---------- */
function createFibPrimitive() {
  let chart = null, series = null, requestUpdate = null, F = null, cut = 0;
  const nf2 = v => String(v).replace('.', ',');
  const renderer = {
    draw(target) {
      if (!chart || !series || !F) return;
      target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
        ctx.save(); ctx.font = `600 ${FIB.fontPx}px Manrope, sans-serif`; ctx.textBaseline = 'bottom';
        let x0 = chart.timeScale().logicalToCoordinate(F.i0); if (x0 == null || x0 < 0) x0 = 0;
        const w = mediaSize.width;
        ctx.beginPath(); ctx.rect(0, 0, w, mediaSize.height * (1 - cut)); ctx.clip();   // nekreslit do RSI pásma
        const line = (p, a, dash, txt) => {
          const y = series.priceToCoordinate(p); if (y == null) return;
          ctx.strokeStyle = `rgba(${FIB.rgb},${a})`; ctx.lineWidth = 1; ctx.setLineDash(dash);
          ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(w, y); ctx.stroke();
          ctx.fillStyle = `rgba(${FIB.rgb},${Math.min(1, a + 0.35)})`; ctx.fillText(txt, x0 + 4, y - 1);
        };
        // návraty čárkovaně, extenze řidčeji (konce pohybu jsou vidět na svíčkách, nekreslí se)
        F.lv.forEach(l => line(l.p, l.ext ? FIB.extAlpha : FIB.alpha, l.ext ? [2, 5] : [6, 4], (l.ext ? 'ext ' : 'fib ') + nf2(l.r) + ' · ' + nfAxis.format(l.p)));
        ctx.restore();
      });
    }
  };
  const view = { renderer: () => renderer, zOrder: () => 'bottom' };
  return {
    attached(param) { chart = param.chart; series = param.series; requestUpdate = param.requestUpdate; },
    detached() { chart = series = null; },
    updateAllViews() {},
    paneViews() { return [view]; },
    set(f, bottom = 0) { F = f; cut = bottom; requestUpdate && requestUpdate(); }
  };
}

/* ---------- Graf ---------- */
export function createChartView(el) {
  if (!window.LightweightCharts) { el.innerHTML = '<p class="note" style="padding:20px">Knihovnu grafu se nepodařilo načíst.</p>'; return null; }
  const chart = LightweightCharts.createChart(el, {
    autoSize: true,
    layout: { background: { type: 'solid', color: '#0d1220' }, textColor: '#8d97aa', fontFamily: 'Manrope, sans-serif' },
    grid: { vertLines: { color: '#161e2d' }, horzLines: { color: '#161e2d' } },
    rightPriceScale: { borderColor: '#232c3d' }, timeScale: { borderColor: '#232c3d' }, crosshair: { mode: 0 },
    localization: { priceFormatter: p => nfAxis.format(p) },   // osa 100 000 místo 100000.00
    handleScroll: { vertTouchDrag: false }                      // na mobilu svislý tah prstem posouvá stránku, ne graf
  });
  const cs = chart.addCandlestickSeries({ upColor: '#22c55e', downColor: '#ef4444', borderVisible: false, wickUpColor: '#22c55e', wickDownColor: '#ef4444', priceFormat: { type: 'price', precision: 0, minMove: 1 } });
  const vol = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: '', lastValueVisible: false, priceLineVisible: false });
  vol.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
  const lo = { lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
  const s50 = chart.addLineSeries({ ...lo, color: '#f7931a' }), s200 = chart.addLineSeries({ ...lo, color: '#a78bfa' });
  // RSI ve spodním pásmu grafu: vlastní skrytá osa s pevným rozsahem 0–100, svíčky se při zapnutém RSI zvednou nad pásmo
  const rsiS = chart.addLineSeries({ priceScaleId: 'rsi', color: RSIV.color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
    autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) });
  rsiS.priceScale().applyOptions({ scaleMargins: { top: 1 - RSIV.height, bottom: 0.02 } });
  let rsiLines = [];
  const pp = createPatternsPrimitive(); cs.attachPrimitive(pp);
  const fp = createFibPrimitive(); cs.attachPrimitive(fp);
  const bp = createBackdropPrimitive(); cs.attachPrimitive(bp);
  let lvLines = [], planLines = [], tradeLines = [], tradeMarks = [], alarmLines = [], A = null, candles = [], tf = '1d', show = {}, clickCb = null;
  // klik / ťuknutí do grafu → čas svíčky a cena v místě ťuknutí
  chart.subscribeClick(prm => {
    if (!clickCb || !prm.point || prm.time == null) return;
    const price = cs.coordinateToPrice(prm.point.y);
    clickCb({ t: prm.time, price: price == null ? null : price });
  });

  const ohlc = ({ time, open, high, low, close }) => ({ time, open, high, low, close });

  function markers() {
    const M = MARKERS, lastT = candles[candles.length - 1].time, recent = lastT - DUR[tf] * M.recentBars;
    const label = e => {
      if (e.layer === 'fund' && M.fundAlwaysLabel) return true;
      return e.t >= recent ? e.imp >= M.recentMinImp : e.imp >= M.oldMinImp;
    };
    // patterny kreslí primitive (název + bod průrazu), takže jejich značky se při zapnutých patternech nezobrazují
    const ev = A.ev.filter(e => show[e.layer] && !(M.hidePivots && e.kind === 'pivot') && !(show.pat && (e.kind === 'pattern' || e.kind === 'forming'))).map(e => ({
      time: e.t, position: e.dir > 0 ? 'belowBar' : 'aboveBar', shape: e.dir > 0 ? 'arrowUp' : e.dir < 0 ? 'arrowDown' : 'circle',
      color: COL[e.layer], size: label(e) ? 1 : 0.6, text: label(e) ? e.short.replace('★ ', '★') : ''
    }));
    const tm = show.trd ? tradeMarks : [];
    cs.setMarkers([...ev, ...tm].sort((a, b) => a.time - b.time));
  }
  // Úrovně: R1/R2 nad cenou, S1/S2 pod cenou; síla (počet dotyků) = tloušťka čáry
  function levels() {
    lvLines.forEach(l => cs.removePriceLine(l)); lvLines = [];
    if (!show.lvl) return;
    const { above, below } = nearLevels(A, candles[candles.length - 1].close);
    const w = n => n >= LEVELS.strongTouches ? 3 : n >= LEVELS.midTouches ? 2 : 1;
    // úroveň z týdenního grafu = „·1W“, kulaté číslo = tečkovaně a „○“
    const add = (l, code) => lvLines.push(cs.createPriceLine({ price: l.p, color: LEVELS.color, lineWidth: l.round ? 1 : w(l.n), lineStyle: l.round ? 1 : 2, axisLabelVisible: true, title: code + (l.src ? '·1W' : l.round ? ' ○' : '') + (l.fib ? ' +fib' : '') }));
    above.slice(0, 2).forEach((l, k) => add(l, 'R' + (k + 1)));
    below.slice(0, 2).forEach((l, k) => add(l, 'S' + (k + 1)));
    // swingy (neprolomený vrchol / dno) – jen opora plánu: tenká šedá tečkovaná „sw“, 2 nad a 2 pod cenou, a jen bližší než R2 / S2
    const p = candles[candles.length - 1].close, sw = A.swings || [];
    const up = sw.filter(l => l.p > p && (!above[1] || l.p < above[1].p)).sort((a, b) => a.p - b.p).slice(0, 2);
    const dn = sw.filter(l => l.p < p && (!below[1] || l.p > below[1].p)).sort((a, b) => b.p - a.p).slice(0, 2);
    [...up, ...dn].forEach(l => lvLines.push(cs.createPriceLine({ price: l.p, color: LEVELS.swingColor, lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: 'sw' + (l.fib ? ' +fib' : '') })));
  }
  // zóny kolem úrovní R1/R2/S1/S2 (kulatá čísla bez zóny) + volume profile
  function backdrop() {
    let z = [];
    if (show.lvl) {
      const { above, below } = nearLevels(A, candles[candles.length - 1].close), hw = (PAR[tf].cl) / 2;
      // „+fib“ sytost zóny nemění – shoda s fib návratem v historii nezlepšila držení úrovně (tools/fib-rsi-lab.mjs)
      z = [...above.slice(0, 2), ...below.slice(0, 2)].filter(l => !l.round).map(l => ({ lo: l.p * (1 - hw), hi: l.p * (1 + hw), a: LEVELS.zoneAlpha[l.n >= LEVELS.strongTouches ? 2 : l.n >= LEVELS.midTouches ? 1 : 0] }));
    }
    bp.set(z, candles, !!show.vp);
  }
  function rsiPane() {
    const on = !!show.rsi && A.rsi, R = PAR[tf].rsi || { ob: 70, os: 30 };
    rsiLines.forEach(l => rsiS.removePriceLine(l)); rsiLines = [];
    rsiS.applyOptions({ visible: !!on });
    cs.priceScale().applyOptions({ scaleMargins: { top: 0.1, bottom: on ? RSIV.height + 0.06 : 0.1 } });
    vol.priceScale().applyOptions({ scaleMargins: on ? { top: 0.66, bottom: RSIV.height + 0.02 } : { top: 0.84, bottom: 0 } });
    if (!on) { rsiS.setData([]); return; }
    rsiS.setData(candles.map((x, i) => A.rsi[i] == null ? null : { time: x.time, value: A.rsi[i] }).filter(Boolean));
    rsiLines = [[R.ob, 'RSI ' + R.ob], [50, ''], [R.os, 'RSI ' + R.os]].map(([price, title]) => rsiS.createPriceLine({ price, color: RSIV.guide, lineWidth: 1, lineStyle: price === 50 ? 3 : 2, axisLabelVisible: false, title }));
  }
  function fibs() { fp.set(show.fib ? A.fib : null, show.rsi && A.rsi ? RSIV.height + 0.04 : 0); }
  function patterns() {
    const last = candles.length - 1;
    pp.set(show.pat ? A.pats.filter(p => p.strong && p.end >= last - PATTERNS.recentBars) : [], last);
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
      markers(); levels(); patterns(); backdrop(); rsiPane(); fibs();
      const d = DUR[tf], narrow = el.clientWidth < 600 ? CHART.mobileViewFactor : 1;
      chart.timeScale().setVisibleRange({ from: c[c.length - 1].time - d * Math.round(PAR[tf].view * narrow), to: c[c.length - 1].time + d * 5 });
    },
    update(bar) { cs.update(ohlc(bar)); },
    // přiblížení / oddálení kolem pravého okraje (f < 1 = přiblížit), home = výchozí výřez
    zoom(f) {
      const r = chart.timeScale().getVisibleLogicalRange(); if (!r) return;
      const len = Math.max(CHART.minBars, Math.min(candles.length + 20, (r.to - r.from) * f));
      chart.timeScale().setVisibleLogicalRange({ from: r.to - len, to: r.to });
    },
    home() {
      if (!candles.length) return;
      const d = DUR[tf], narrow = el.clientWidth < 600 && !el.closest('.full') ? CHART.mobileViewFactor : 1;
      chart.timeScale().setVisibleRange({ from: candles[candles.length - 1].time - d * Math.round(PAR[tf].view * narrow), to: candles[candles.length - 1].time + d * 5 });
    },
    all() { chart.timeScale().fitContent(); },
    touchPan(on) { chart.applyOptions({ handleScroll: { vertTouchDrag: !!on } }); },
    refresh(layer) { if (!A) return; if (layer === 'lvl') { levels(); backdrop(); } else if (layer === 'vp') backdrop(); else if (layer === 'rsi') { rsiPane(); fibs(); } else if (layer === 'fib') fibs(); else if (layer === 'pat') { patterns(); markers(); } else markers(); },
    showPlan(x) {
      planLines.forEach(l => cs.removePriceLine(l));
      planLines = [[x.entry, '#e8ecf3', 'Vstup'], [x.sl, '#ef4444', 'SL'], [x.tp1, '#22c55e', 'TP1'], [x.tp2, '#22c55e', 'TP2']]
        .map(([price, color, title]) => cs.createPriceLine({ price, color, lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title }));
    },
    // Obchody z deníku: čáry pro aktivní, značky vstupů a výstupů
    setTrades(list) {
      tradeLines.forEach(l => cs.removePriceLine(l)); tradeLines = [];
      if (!candles.length) return;
      const first = candles[0].time, snap = t => { let lo = 0, hi = candles.length - 1; if (t < first) return null; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (candles[m].time <= t) lo = m; else hi = m - 1; } return candles[lo].time; };
      tradeMarks = [];
      list.filter(t => !t.hidden).forEach(t => {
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
    onClick(cb) { clickCb = cb; },
    // cenové alarmy jako modré čárkované čáry
    setAlarms(list) {
      alarmLines.forEach(l => cs.removePriceLine(l));
      alarmLines = list.map(a => cs.createPriceLine({ price: a.p, color: CHART.alarmColor, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '⏰' }));
    },
    focus(t) { const d = DUR[tf]; chart.timeScale().setVisibleRange({ from: t - d * 60, to: t + d * 30 }); }
  };
}
