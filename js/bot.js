// Pythia – papírový bot (paper trading). Čisté funkce bez DOM a bez importů:
// běží v n8n (tools/build-n8n.mjs vloží blok do workflow pythia-bot.json), appka jen čte výsledek (paper.json).
// Pravidla v1 (Libor 6. 12. 2026):
//  • jen ve směru Pythia skóre (≥ SCORE.long Long, ≤ SCORE.short Short, mezi nic),
//  • vstup = preferovaný plán 1D s R:R ≥ PLAN.minRR a Kelly > 0 (edge čerstvého signálu nebo vlastní obchody bota),
//  • riziko = Kelly ¼, strop BOT.maxRiskPct; max 1 pozice; po stop-lossu pauza; denní a týdenní limit ztráty,
//  • výstup: BOT.partialPct % na cíli 1 + SL na vstup, zbytek na cíli 2.
// Režim 'mtf' (6. 12. 2026): směr, strategii a vstup určuje hierarchie 1W → 1D → 4H (mtfAt v analysis.js); runner předá
// pick = signál 4H (tržně), score = { bias, label }, kelly = { pct: maxRiskPct × násobek rizika }, why / note = popis z hierarchie,
// trail = { long, short } úroveň trailing stopu (po cíli 1 se SL posouvá jen ve směru zisku); obchod s tp2 = null nemá pevný cíl 2.
// Stav (st) je JSON uložený v pythia-data/paper.json. Obchody mají stejný tvar jako deník (js/trades.js).
// @n8n-start
export function botInit(B, now) {
  return { v: 1, cap0: B.cap, created: now, saved: 0, trades: [], log: [], pause: null, last: null, edge: null };
}

const _bf = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });
const busd = v => _bf.format(Math.round(v)) + ' $';
const bsgn = v => (v >= 0 ? '+' : '−') + busd(Math.abs(v));
const btp2 = t => t.tp2 == null ? 'trailing' : busd(t.tp2);
const btp1 = t => t.tp1 == null ? 'žádný (jen trailing)' : busd(t.tp1);   // strategie bez cíle 1 (Donchian): trailing od vstupu

// P&L části pozice včetně poplatků (feePct za stranu v %)
export function botPnl(t, exit, qty, feePct) {
  const gross = (t.L ? exit - t.entry : t.entry - exit) * qty;
  return gross - (t.entry + exit) * qty * feePct / 100;
}
export const botEquity = st => st.cap0 + st.trades.filter(t => t.status === 'closed').reduce((a, t) => a + t.pnl, 0);
// Skluz (B.slipPct): tržní vstup a stop (stop-market) se plní o slipPct % hůř; když 15min svíčka otevře už za stopem (gap), plní se na open.
// Limitní vstup a cíle bez skluzu. Stejný model jako backtest (slipPx / stopPx v analysis.js).
const bslip = (px, buy, B) => px * (1 + (buy ? 1 : -1) * (B.slipPct || 0) / 100);
const bstop = (t, b, B) => bslip(b.open != null ? (t.L ? Math.min(t.sl, b.open) : Math.max(t.sl, b.open)) : t.sl, !t.L, B);
export const botActive = st => st.trades.filter(t => t.status === 'open' || t.status === 'pending');

// Jeden krok bota. m = { bars: 15min svíčky (rostoucí čas), price, score: {score, bias, label}, pick: preferovaný plán nebo null,
// kelly: {pct, src} nebo null, tf }. Vrací { st, msgs, changed }. Nic nemaže – jen mění stav obchodů.
export function botStep(st, m, B, now) {
  const msgs = [], side = t => (t.L ? 'Long' : 'Short'), log = (txt) => { st.log.unshift({ t: now, txt }); st.log = st.log.slice(0, B.maxLog); };
  let changed = false;
  const say = (txt) => { msgs.push('<b>Pythia · paper bot</b>\n' + txt); log(txt.replace(/<[^>]+>/g, '')); changed = true; };
  const close = (t, price, reason, at) => {
    const rest = botPnl(t, price, t.qty, B.feePct), done = (t.parts || []).reduce((a, x) => a + x.pnl, 0);
    Object.assign(t, { status: 'closed', exit: price, closedAt: at, reason, pnl: rest + done, updatedAt: now * 1000 });
    t.r = t.risk ? t.pnl / t.risk : null;
    say((t.pnl >= 0 ? '✅ ' : '❌ ') + side(t) + ' uzavřen (' + reason + ') za ' + busd(price) + '\nP&L ' + bsgn(t.pnl) + ' · ' + (t.r == null ? '' : t.r.toFixed(2).replace('.', ',') + ' R') + '\nKapitál ' + busd(botEquity(st)));
  };

  // 1) vyhodnotit aktivní obchody na uzavřených 15min svíčkách + aktuální ceně (při zásahu SL i cíle v jedné svíčce konzervativně SL)
  const closed = m.bars.filter(b => b.time + 900 <= now);
  for (const t of botActive(st)) {
    const from = t.scanFrom || t.createdAt;
    const bars = closed.filter(b => b.time >= from).concat([{ time: now, high: m.price, low: m.price, point: true }]);
    for (const b of bars) {
      if (t.status === 'pending') {
        if (!b.point && b.time < t.createdAt) continue;                 // svíčka začala dřív než příkaz
        if (!(t.L ? b.low <= t.entry : b.high >= t.entry)) continue;
        // gap: svíčka otevřela už za limitem → plnění na open (lepší cena), riziko se přepočte (stejně jako backtest)
        if (!b.point && b.open != null && (t.L ? b.open < t.entry : b.open > t.entry)) Object.assign(t, { entry: b.open, risk: t.qty * Math.abs(b.open - t.sl) });
        Object.assign(t, { status: 'open', openedAt: Math.max(b.time, t.createdAt), updatedAt: now * 1000 });
        say('📥 ' + side(t) + ' otevřen limitem za ' + busd(t.entry) + '\nSL ' + busd(t.sl) + ' · cíl 1 ' + btp1(t) + ' · cíl 2 ' + btp2(t));
        // ve svíčce naplnění jen kontrola SL (pořadí uvnitř svíčky neznáme); gap přes stop = plnění na open
        if (t.L ? b.low <= t.sl : b.high >= t.sl) { close(t, bstop(t, b, B), 'stop-loss', b.time); break; }
        continue;
      }
      if (t.L ? b.low <= t.sl : b.high >= t.sl) { close(t, bstop(t, b, B), (t.tp1 == null ? (t.L ? t.sl > t.sl0 : t.sl < t.sl0) : t.tp1Done) ? (t.sl === t.entry ? 'breakeven' : 'trailing stop') : 'stop-loss', b.time); break; }
      if (!t.tp1Done && t.tp1 != null && (t.L ? b.high >= t.tp1 : b.low <= t.tp1)) {
        const q = t.qty * B.partialPct / 100, pnl = botPnl(t, t.tp1, q, B.feePct);
        t.parts = [...(t.parts || []), { qty: q, price: t.tp1, pnl, at: b.time }];
        Object.assign(t, { qty: t.qty - q, tp1Done: true, sl: t.entry, updatedAt: now * 1000 });
        say('🎯 ' + side(t) + ': cíl 1 ' + busd(t.tp1) + ' – zavřeno ' + B.partialPct + ' % (' + bsgn(pnl) + '), SL posunut na vstup ' + busd(t.entry));
      }
      if (t.tp1Done && t.tp2 != null && (t.L ? b.high >= t.tp2 : b.low <= t.tp2)) { close(t, t.tp2, 'cíl 2', b.time); break; }
    }
    // trailing stop po cíli 1 (úroveň z uzavřené 4H svíčky, jen ve směru zisku)
    const tl = m.trail && t.status === 'open' && (t.tp1Done || t.tp1 == null) ? (t.L ? m.trail.long : m.trail.short) : null;
    if (tl != null && (t.L ? tl > t.sl && tl < m.price : tl < t.sl && tl > m.price)) {
      const big = Math.abs(tl - t.sl) / t.entry > 0.005;
      Object.assign(t, { sl: tl, updatedAt: now * 1000 }); changed = true;
      if (big) say('↗️ ' + side(t) + ': trailing stop posunut na ' + busd(tl));
    }
    if (t.status === 'open' || t.status === 'pending') {
      const last = closed.length ? closed[closed.length - 1].time + 900 : from;
      if (last !== t.scanFrom) t.scanFrom = last;
    }
  }

  // 2) limity a pauzy
  const eq = botEquity(st), lossIn = s => st.trades.filter(t => t.status === 'closed' && t.closedAt > now - s).reduce((a, t) => a + t.pnl, 0);
  const lastSL = st.trades.filter(t => t.status === 'closed' && t.reason === 'stop-loss').sort((a, b) => b.closedAt - a.closedAt)[0];
  let pause = null;
  if (!B.enabled) pause = 'bot vypnutý (BOT.enabled)';
  else if (eq <= st.cap0 * (1 - B.maxDDPct / 100)) pause = 'propad kapitálu ≥ ' + B.maxDDPct + ' % – kill-switch';
  else if (lossIn(7 * 86400) <= -st.cap0 * B.weekLossPct / 100) pause = 'týdenní limit ztráty ' + B.weekLossPct + ' %';
  else if (lossIn(86400) <= -st.cap0 * B.dayLossPct / 100) pause = 'denní limit ztráty ' + B.dayLossPct + ' %';
  else if (lastSL && lastSL.closedAt > now - B.cooldownH * 3600) pause = 'po stop-lossu (' + B.cooldownH + ' h)';
  if (pause !== st.pause) { if (pause) say('⏸ Pauza: ' + pause); else if (st.pause) say('▶️ Pauza skončila, bot znovu hledá vstup.'); st.pause = pause; changed = true; }

  // 3) čekající limitní příkaz: zrušit, když plán zmizel nebo se otočil; jinak posunout na aktuální úrovně
  const p = m.pick, k = m.kelly;
  const valid = p && k && k.pct > 0 && m.score && m.score.bias === (p.L ? 1 : -1) && !pause;
  for (const t of st.trades.filter(x => x.status === 'pending')) {
    if (!valid || p.L !== t.L) {
      const rsn = pause ? pause : !p ? 'plán zmizel' : p.L !== t.L ? 'skóre se otočilo' : 'bez edge';
      Object.assign(t, { status: 'cancelled', closedAt: now, reason: 'zrušeno – ' + rsn, updatedAt: now * 1000 });
      say('🚫 ' + side(t) + ' limit ' + busd(t.entry) + ' zrušen (' + rsn + ')');
    } else if (Math.abs(p.entry / t.entry - 1) > 0.001 || Math.abs(p.sl / t.sl - 1) > 0.001 || (p.tp1 != null && t.tp1 != null && Math.abs(p.tp1 / t.tp1 - 1) > 0.001)) {
      const moved = Math.abs(p.entry / t.entry - 1) > 0.005;
      Object.assign(t, size(p, eq, k, B), { entry: p.entry, sl: p.sl, tp1: p.tp1, tp2: p.tp2 ?? null, updatedAt: now * 1000 });
      changed = true;
      if (moved) say('↔️ ' + side(t) + ' limit posunut na ' + busd(t.entry) + ' (SL ' + busd(t.sl) + ', cíl 1 ' + btp1(t) + ')');
    }
  }

  // 4) nový vstup
  let why = null;
  if (botActive(st).length >= B.maxOpen) why = 'pozice už běží';
  else if (pause) why = 'pauza – ' + pause;
  else if (m.why && !p) why = m.why;
  else if (!m.score || !m.score.bias) why = 'skóre neutrální (' + (m.score ? m.score.score : '—') + ')';
  else if (!p) why = 'plán ve směru skóre má slabé R:R';
  else if (!k) why = 'málo dat pro Kellyho (žádný čerstvý signál s edge)';
  else if (!(k.pct > 0)) why = 'bez edge (Kelly 0) – ' + k.src;
  else if (p.L ? !(p.sl < p.entry && (p.tp1 == null || p.entry < p.tp1)) : !(p.sl > p.entry && (p.tp1 == null || p.entry > p.tp1))) why = 'nesmyslné úrovně plánu';
  if (!why) {
    const market = p.how === 'tržně teď', entry = market ? bslip(m.price, p.L, B) : p.entry;
    const t = { id: 'b' + now.toString(36), bot: true, createdAt: now, tf: m.tf, L: p.L, entry, sl: p.sl, sl0: p.sl, tp1: p.tp1 ?? null, tp2: p.tp2,
      target: 'tp2', status: market ? 'open' : 'pending', openedAt: market ? now : null, exit: null, closedAt: null, reason: null, pnl: null, r: null,
      note: m.note || ('skóre ' + m.score.score + ' · Kelly ' + k.pct.toFixed(2).replace('.', ',') + ' % (' + k.src + ')'), scanFrom: now, updatedAt: now * 1000 };
    Object.assign(t, size({ ...p, entry }, eq, k, B));
    st.trades.unshift(t);
    say((market ? '🟢 ' + side(t) + ' otevřen tržně za ' : '🕓 ' + side(t) + ' limitní příkaz na ') + busd(t.entry) +
      '\nSL ' + busd(t.sl) + ' · cíl 1 ' + btp1(t) + ' · cíl 2 ' + btp2(t) +
      '\nRiziko ' + busd(t.risk) + ' (' + t.riskPct.toFixed(2).replace('.', ',') + ' % z ' + busd(eq) + ') · ' + t.qty.toFixed(5).replace('.', ',') + ' BTC' +
      (m.note ? '\n' + m.note : '\nSkóre ' + m.score.score + ' · ' + k.src));
  }

  st.trades = st.trades.slice(0, B.maxHistory);
  const prevKey = st.last ? [st.last.mode, st.last.label, st.last.why].join('|') : '';
  st.last = { t: now, mode: m.mode || 'score', price: m.price, score: m.score ? m.score.score : null, label: m.score ? m.score.label : null, why: why || 'vstup zadán', equity: botEquity(st) };
  // uložit i při změně režimu / důvodu (aby karta v appce ukazovala aktuální rozhodnutí), jinak heartbeat
  if (changed || prevKey !== [st.last.mode, st.last.label, st.last.why].join('|') || now - (st.saved || 0) >= B.heartbeatH * 3600) { st.saved = now; changed = true; }
  return { st, msgs, changed };
}

// Velikost pozice: riziko = min(Kelly, strop) % kapitálu; hodnota pozice max. maxLev × kapitál
function size(p, eq, k, B) {
  const riskPct = Math.min(k.pct, B.maxRiskPct), d = Math.abs(p.entry - p.sl);
  let qty = eq * riskPct / 100 / d;
  qty = Math.min(qty, eq * B.maxLev / p.entry);
  return { qty, risk: qty * d, riskPct: qty * d / eq * 100 };
}
// @n8n-end
