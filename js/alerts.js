// Pythia – upozornění v appce (kostra). Push na telefon mimo appku řeší n8n -> Telegram (n8n/pythia-alerts.json).
import { ALERTS } from './config.js';
import { nearLevels, dotyk } from './analysis.js';

const KEY = 'pythia.alerts';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };

export function createAlerts(onFire) {
  const st = load();
  st.prefs = { ...ALERTS, ...(st.prefs || {}) };
  st.seen = st.seen || {};
  st.history = st.history || [];
  st.price = st.price || [];
  if (!st.v2) { st.history = st.history.filter(h => !/BTC ETF|ETF za/.test(h.title)); st.v2 = true; save(st); }  // úklid: hromadná ETF upozornění z 6. 12. 2026   // cenové alarmy [{id, p, up}] – up = cena musí vystoupat na p, jinak klesnout
  for (const k in st.seen) if (st.seen[k] < Date.now() - 45 * 864e5) delete st.seen[k];
  let lastPrice = null, primed = false;

  const fire = (key, title, body) => {
    if (st.seen[key]) return;
    st.seen[key] = Date.now();
    if (!primed) return; // první průchod jen označí staré věci jako viděné
    const item = { at: Date.now(), title, body };
    st.history.unshift(item); st.history = st.history.slice(0, 30);
    save(st);
    onFire(item);
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Pythia: ' + title, { body }); } catch (e) {}
  };

  const push = (title, body) => {
    const item = { at: Date.now(), title, body };
    st.history.unshift(item); st.history = st.history.slice(0, 30); save(st); onFire(item);
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Pythia: ' + title, { body }); } catch (e) {}
  };
  // Cenové alarmy: jednorázové, po zásahu se smažou. Kontrolují se i při prvním průchodu (zásah, když byla appka zavřená, se ohlásí).
  function checkPrice(price, lo = price, hi = price) {
    const hit = st.price.filter(a => a.up ? hi >= a.p : lo <= a.p);
    if (!hit.length) return false;
    st.price = st.price.filter(a => !hit.includes(a));
    hit.forEach(a => push('Cenový alarm ' + Math.round(a.p).toLocaleString('cs-CZ') + ' $', 'BTC ' + (a.up ? 'vystoupal na' : 'klesl na') + ' ' + Math.round(a.p).toLocaleString('cs-CZ') + ' $' + (a.note ? ' – ' + a.note : '') + '.'));
    save(st); return true;
  }
  function addPrice(p, price, note) {
    if (!(p > 0) || !(price > 0) || Math.abs(p / price - 1) < 0.0005) return null;
    const a = { id: Date.now().toString(36), p, up: p > price, note: note || '', at: Date.now() };
    st.price.push(a); st.price.sort((x, y) => y.p - x.p); save(st); return a;
  }

  // Zavolat po každé analýze / ticku. První průchod jen označí staré události jako viděné.
  function check(A, price, tf) {
    const P = st.prefs;
    const old = Date.now() / 1000 - (st.prefs.maxAgeDays ?? ALERTS.maxAgeDays ?? 2) * 86400;
    A.ev.forEach(e => {
      if ((e.ot || e.t) < old) return;   // staré události (např. dočtená historie ETF / zpráv) nehlásit
      const key = tf + ':' + e.t + ':' + e.layer + ':' + e.title;
      if (e.layer === 'fund' && P.fund && e.imp >= 3) fire(key, e.title, e.txt || '');
      else if (e.kind === 'forming' && P.forming) fire(key, e.title, e.txt || '');
      else if (e.layer === 'tech' && P.strong && e.imp >= P.minImp && e.kind !== 'forming') fire(key, e.title, e.txt || '');
    });
    if (P.level && lastPrice != null) {
      const { above, below } = nearLevels(A, lastPrice);
      const up = above[0], dn = below[0];
      if (up && price > up.p) fire(tf + ':lvl-up:' + Math.round(up.p) + ':' + new Date().toDateString(), 'Cena prorazila úroveň ' + Math.round(up.p).toLocaleString('cs-CZ') + ' $', 'Úroveň s ' + dotyk(up.n) + ', timeframe ' + tf.toUpperCase() + '.');
      if (dn && price < dn.p) fire(tf + ':lvl-dn:' + Math.round(dn.p) + ':' + new Date().toDateString(), 'Cena spadla pod úroveň ' + Math.round(dn.p).toLocaleString('cs-CZ') + ' $', 'Úroveň s ' + dotyk(dn.n) + ', timeframe ' + tf.toUpperCase() + '.');
    }
    lastPrice = price;
    if (!primed) { primed = true; save(st); }
  }

  async function askPermission() {
    try { if (!('Notification' in window)) return 'nepodporováno'; return await Notification.requestPermission(); }
    catch (e) { return 'zablokováno'; }
  }

  return {
    check, askPermission, checkPrice, addPrice,
    prices: () => st.price,
    removePrice: id => { st.price = st.price.filter(a => a.id !== id); save(st); },
    prefs: () => st.prefs,
    setPref: (k, v) => { st.prefs[k] = v; save(st); },
    history: () => st.history,
    resetPrime: () => { primed = false; }
  };
}
