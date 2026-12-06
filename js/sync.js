// Pythia – synchronizace deníku obchodů přes soukromý GitHub repozitář (soubor obchody.json).
// Klíč (fine-grained token jen pro repozitář pythia-data, Contents: read & write) je uložený jen v tomhle zařízení.
import { SYNC } from './config.js';

const KEY = 'pythia.ghToken';
const API = `https://api.github.com/repos/${SYNC.owner}/${SYNC.repo}/contents/${SYNC.path}`;
const enc = s => btoa(unescape(encodeURIComponent(s)));          // UTF-8 → base64
const dec = b => decodeURIComponent(escape(atob(b.replace(/\n/g, ''))));

export function createSync(journal, onStatus) {
  let token = null, sha = null, busy = false, again = false, timer = null, last = null;
  try { token = localStorage.getItem(KEY); } catch (e) {}
  const status = (state, msg) => onStatus({ state, msg, last, connected: !!token });
  const headers = () => ({ Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });

  async function pull() {
    const r = await fetch(API + '?ref=' + SYNC.branch + '&t=' + Date.now(), { headers: headers(), cache: 'no-store' });
    if (r.status === 404) { sha = null; return []; }
    if (r.status === 401 || r.status === 403) throw new Error('Klíč neplatí nebo nemá přístup k repozitáři ' + SYNC.repo + '.');
    if (!r.ok) throw new Error('GitHub odpověděl ' + r.status + '.');
    const j = await r.json(); sha = j.sha;
    return JSON.parse(dec(j.content)).trades || [];
  }
  async function push() {
    const body = { message: 'Pythia: obchody ' + new Date().toLocaleString('cs-CZ'), branch: SYNC.branch,
      content: enc(JSON.stringify({ updated: new Date().toISOString(), trades: journal.all() }, null, 2)) };
    if (sha) body.sha = sha;
    const r = await fetch(API, { method: 'PUT', headers: { ...headers(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 409 || r.status === 422) return false;      // mezitím zapsalo jiné zařízení → stáhnout a zkusit znovu
    if (!r.ok) throw new Error('Uložení selhalo (' + r.status + ').');
    sha = (await r.json()).content.sha; return true;
  }

  // Stáhnout → sloučit → nahrát, pokud se něco změnilo. Vrací true, když přibyly změny z jiného zařízení.
  async function run(forcePush) {
    if (!token) { status('off', 'Synchronizace je vypnutá.'); return false; }
    if (busy) { again = true; return false; }
    busy = true; status('busy', 'Synchronizuji…');
    let gotRemote = false;
    try {
      for (let k = 0; k < 3; k++) {
        const remote = await pull();
        gotRemote = journal.merge(remote) || gotRemote;
        const local = JSON.stringify(journal.all()), same = local === JSON.stringify(remote);
        if (same && !forcePush) break;
        if (await push()) break;
      }
      last = new Date(); status('ok', 'Synchronizováno');
    } catch (e) { status('error', e.message || 'Synchronizace selhala.'); }
    busy = false;
    if (again) { again = false; setTimeout(() => run(), 300); }
    return gotRemote;
  }

  // Přečíst jiný JSON soubor ze stejného repozitáře (např. paper.json papírového bota). Vrací null, když soubor ještě není.
  async function getFile(path) {
    if (!token) return null;
    const r = await fetch(`https://api.github.com/repos/${SYNC.owner}/${SYNC.repo}/contents/${path}?ref=${SYNC.branch}&t=${Date.now()}`, { headers: headers(), cache: 'no-store' });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('GitHub odpověděl ' + r.status + '.');
    return JSON.parse(dec((await r.json()).content));
  }

  return {
    connected: () => !!token,
    getFile,
    setToken(t) { token = (t || '').trim() || null; sha = null; try { token ? localStorage.setItem(KEY, token) : localStorage.removeItem(KEY); } catch (e) {} return run(true); },
    disconnect() { token = null; try { localStorage.removeItem(KEY); } catch (e) {} status('off', 'Synchronizace je vypnutá.'); },
    run,
    // po změně v deníku: krátké zpoždění, ať se víc změn nahraje najednou
    changed() { if (!token) return; clearTimeout(timer); timer = setTimeout(() => run(true), 1500); },
    start(onRemote) {
      const tick = async () => { if (document.visibilityState === 'visible' && await run()) onRemote(); };
      tick(); setInterval(tick, SYNC.pullEverySec * 1000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });
    }
  };
}
