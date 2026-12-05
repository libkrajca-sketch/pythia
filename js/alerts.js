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

  // Zavolat po každé analýze / ticku. První průchod jen označí staré události jako viděné.
  function check(A, price, tf) {
    const P = st.prefs;
    A.ev.forEach(e => {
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
    check, askPermission,
    prefs: () => st.prefs,
    setPref: (k, v) => { st.prefs[k] = v; save(st); },
    history: () => st.history,
    resetPrime: () => { primed = false; }
  };
}
