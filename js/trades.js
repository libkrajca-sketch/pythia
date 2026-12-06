// Pythia – deník obchodů. Ukládá se v zařízení (localStorage), každé zařízení má svůj deník.
// Stavy: pending (čeká na limitní vstup) → open → closed (tp / sl / manual) | cancelled
import { TRADES } from './config.js';

const KEY = 'pythia.trades';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } };
const save = list => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {} };

// už realizovaný zisk z částečných uzavření
export const realized = t => (t.parts || []).reduce((a, x) => a + x.pnl, 0);

export function pnlOf(t, exit) {
  const gross = (t.L ? exit - t.entry : t.entry - exit) * t.qty;
  const fees = (t.entry + exit) * t.qty * TRADES.feePct / 100;
  return gross - fees;
}

// Statistiky z libovolného seznamu obchodů (deník i papírový bot)
export function statsOf(list) {
  const done = list.filter(t => t.status === 'closed' && t.pnl != null), wins = done.filter(t => t.pnl > 0);
  const pnl = done.reduce((a, t) => a + t.pnl, 0), rs = done.filter(t => t.r != null), losses = done.filter(t => t.pnl <= 0);
  const gw = wins.reduce((a, t) => a + t.pnl, 0), gl = -losses.reduce((a, t) => a + t.pnl, 0);
  // křivka: kumulativní P&L podle data uzavření, max. propad od vrcholu, nejdelší série ztrát
  let cum = 0, peak = 0, dd = 0, streak = 0, maxStreak = 0;
  const curve = done.slice().sort((a, b) => a.closedAt - b.closedAt).map(t => {
    cum += t.pnl; peak = Math.max(peak, cum); dd = Math.max(dd, peak - cum);
    streak = t.pnl <= 0 ? streak + 1 : 0; maxStreak = Math.max(maxStreak, streak);
    return { t: t.closedAt, v: cum };
  });
  return { count: done.length, wins: wins.length, winRate: done.length ? wins.length / done.length : null, pnl, avgR: rs.length ? rs.reduce((a, t) => a + t.r, 0) / rs.length : null,
    pf: gl > 0 ? gw / gl : null, avgWin: wins.length ? gw / wins.length : null, avgLoss: losses.length ? -gl / losses.length : null, maxDD: dd, maxStreak, curve };
}

export function createJournal(onChange) {
  let list = load();
  // každá změna dostane razítko updatedAt (synchronizace podle něj pozná novější verzi obchodu)
  const persist = (changed) => { (changed || []).forEach(t => t.updatedAt = Date.now()); save(list); onChange && onChange(); };

  function add(p) {
    const t = {
      id: Date.now().toString(36), createdAt: Math.floor(Date.now() / 1000), tf: p.tf,
      L: p.L, entry: p.entry, sl: p.sl, tp1: p.tp1, tp2: p.tp2, qty: p.qty, risk: p.risk,
      target: TRADES.target, status: p.market ? 'open' : 'pending', openedAt: p.market ? Math.floor(Date.now() / 1000) : null,
      exit: null, closedAt: null, reason: null, pnl: null, r: null, note: p.note || ''
    };
    list.unshift(t); persist([t]); return t;
  }
  function close(id, price, reason) {
    const t = list.find(x => x.id === id); if (!t || (t.status !== 'open' && t.status !== 'pending')) return null;
    if (t.status === 'pending') { t.status = 'cancelled'; t.closedAt = Math.floor(Date.now() / 1000); t.reason = 'zrušeno'; persist([t]); return t; }
    t.status = 'closed'; t.exit = price; t.closedAt = Math.floor(Date.now() / 1000); t.reason = reason;
    t.pnl = pnlOf(t, price) + realized(t); t.r = t.risk ? t.pnl / t.risk : null; persist([t]); return t;
  }
  // Posun stop-lossu (např. na vstup = breakeven). Jen u otevřeného obchodu a jen ve směru ochrany zisku.
  function moveSL(id, sl) {
    const t = list.find(x => x.id === id); if (!t || t.status !== 'open') return null;
    if (t.L ? sl <= t.sl : sl >= t.sl) return null;
    t.sl = sl; persist([t]); return t;
  }
  // Částečné uzavření: zavře pct % pozice za cenu, zisk se uloží do t.parts a připočte se při konečném uzavření
  function partial(id, price, pct) {
    const t = list.find(x => x.id === id); if (!t || t.status !== 'open') return null;
    const q = t.qty * pct / 100; if (!(q > 0) || q >= t.qty) return null;
    const pnl = pnlOf({ ...t, qty: q }, price);
    t.parts = [...(t.parts || []), { qty: q, price, pnl, at: Math.floor(Date.now() / 1000) }];
    t.qty -= q; persist([t]); return { t, pnl };
  }
  function remove(id) { list = list.filter(x => x.id !== id); persist(); }
  // Sloučení se seznamem z jiného zařízení: obchod se stejným id vyhraje novější updatedAt
  function merge(other) {
    const map = new Map(list.map(t => [t.id, t]));
    let changed = false;
    (other || []).forEach(o => { const m = map.get(o.id); if (!m || (o.updatedAt || 0) > (m.updatedAt || 0)) { map.set(o.id, o); changed = true; } });
    if (changed) { list = [...map.values()].sort((a, b) => b.createdAt - a.createdAt); save(list); }
    return changed;
  }
  // Skrýt / zobrazit obchod v grafu (v deníku zůstává)
  function toggleHidden(id) { const t = list.find(x => x.id === id); if (t) { t.hidden = !t.hidden; persist([t]); } return t; }

  // Projde svíčky od otevření obchodu + aktuální cenu. Vrací seznam změn pro upozornění.
  function evaluate(candles, price) {
    const changes = [];
    list.forEach(t => {
      if (t.status !== 'pending' && t.status !== 'open') return;
      const goal = t.target === 'tp2' ? t.tp2 : t.tp1;
      // jen svíčky, které začaly až po vytvoření obchodu (aktuální svíčku nahrazuje živá cena)
      const since = t.openedAt || t.createdAt;
      const bars = candles.filter(c => c.time >= since).map(c => ({ high: c.high, low: c.low, time: c.time }));
      bars.push({ high: price, low: price, time: Math.floor(Date.now() / 1000) });
      for (const b of bars) {
        if (t.status === 'pending') {
          if (b.low <= t.entry && b.high >= t.entry) { t.status = 'open'; t.openedAt = Math.max(b.time, t.createdAt); t.updatedAt = Date.now(); changes.push({ t, what: 'filled' }); }
          else continue;
        }
        const hitSL = t.L ? b.low <= t.sl : b.high >= t.sl;
        const hitTP = t.L ? b.high >= goal : b.low <= goal;
        if (hitSL) { close(t.id, t.sl, 'stop-loss'); changes.push({ t, what: 'sl' }); break; }   // při zásahu obou v jedné svíčce konzervativně SL
        if (hitTP) { close(t.id, goal, 'cíl'); changes.push({ t, what: 'tp' }); break; }
      }
    });
    if (changes.length) persist();
    return changes;
  }

  const stats = () => statsOf(list);

  function csv() {
    const head = ['id', 'vytvoreno', 'tf', 'smer', 'stav', 'vstup', 'sl', 'tp1', 'tp2', 'btc', 'riziko_usd', 'exit', 'duvod', 'pnl_usd', 'r'];
    const d = s => s ? new Date(s * 1000).toISOString().slice(0, 16).replace('T', ' ') : '';
    const rows = list.map(t => [t.id, d(t.createdAt), t.tf, t.L ? 'long' : 'short', t.status, t.entry.toFixed(2), t.sl.toFixed(2), t.tp1.toFixed(2), t.tp2.toFixed(2), t.qty.toFixed(6), t.risk.toFixed(2), t.exit?.toFixed(2) ?? '', t.reason ?? '', t.pnl?.toFixed(2) ?? '', t.r?.toFixed(2) ?? '']);
    return [head, ...rows].map(r => r.join(';')).join('\n');
  }

  return { all: () => list, active: () => list.filter(t => t.status === 'open' || t.status === 'pending'), add, close, remove, toggleHidden, moveSL, partial, merge, evaluate, stats, csv };
}
