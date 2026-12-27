// Your-data.

import { V } from './_vars.js';
import { $, S, esc, offerDownload, renderFindForm, resetProfileCaches, save, setProfile } from './core.js';
import { invalidate } from './ledger.js';

    // =====================================================================================================
  // Your data (Build 49): export everything to a file, import it back, erase it, and optionally keep the
  // charts, life ledger and worksheet notes in the person's own claude.ai account so they follow them to other
  // devices. The account copy lives in the artifact store's private per-viewer area (data/users/<id>/), which
  // nobody else, the page's owner included, can read. This browser stays the working copy; the account copy is
  // merged in item by item (newest edit wins, deletions travel as tombstones).
  // Spliced into the app scope at /* @@VAULT@@ */. State lives in `var` so save() can call in before this runs.
  // =====================================================================================================
  var VAULT = { db: null, uid: null, ref: null, unsub: null, timer: 0, state: 'off', msg: '', last: null, applying: false, lastRemote: 0 };
  const VAULT_DOC = 'graha';
  const vaultId = (pre) => pre + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  function vaultEnsureIds() {
    if (!Array.isArray(S.natals)) S.natals = [];
    if (!Array.isArray(S.ledger)) S.ledger = [];
    if (!S.ws || typeof S.ws !== 'object') S.ws = {};
    if (!Array.isArray(S.vaultDel)) S.vaultDel = [];
    for (const p of S.natals) if (!p.id) p.id = vaultId('p');
    for (const e of S.ledger) if (!e.id) e.id = vaultId('e');
  }
  // a short fingerprint of an item without its edit stamp (FNV-1a), to notice edits made since the last sync
  const vHash = (o) => { const c = Object.assign({}, o); delete c.upd; const t = JSON.stringify(c); let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36) + t.length.toString(36); };
  // what travels: profiles, ledger events, worksheet notes (keyed by profile id), and tombstones
  function vaultSnapshot() {
    vaultEnsureIds();
    return { natals: S.natals.map((p) => Object.assign({}, p)), ledger: S.ledger.map((e) => Object.assign({}, e)), ws: Object.assign({}, S.ws), del: S.vaultDel.slice() };
  }
  // stamp items edited since the last sync and turn vanished items into tombstones
  function vaultStamp() {
    const now = Date.now(), last = VAULT.last || S.vaultLast || { natals: {}, ledger: {}, ws: {} };
    const seen = { natals: new Set(), ledger: new Set() };
    for (const kind of ['natals', 'ledger']) for (const it of S[kind]) { seen[kind].add(it.id); if (last[kind][it.id] !== vHash(it)) it.upd = now; }
    for (const k of Object.keys(S.ws)) { const w = S.ws[k]; if (w && last.ws[k] !== vHash(w)) w.upd = now; }
    for (const kind of ['natals', 'ledger']) for (const id of Object.keys(last[kind])) if (!seen[kind].has(id) && !S.vaultDel.some((d) => d.id === id)) S.vaultDel.push({ id, kind, upd: now });
    // tombstones older than a year have done their job
    S.vaultDel = S.vaultDel.filter((d) => now - d.upd < 366 * 864e5);
  }
  function vaultRemember() {
    const last = { natals: {}, ledger: {}, ws: {} };
    for (const p of S.natals) last.natals[p.id] = vHash(p);
    for (const e of S.ledger) last.ledger[e.id] = vHash(e);
    for (const k of Object.keys(S.ws)) if (S.ws[k]) last.ws[k] = vHash(S.ws[k]);
    VAULT.last = last; S.vaultLast = last;
  }
  // merge another copy (the account's, or an imported file) into this browser's. Newest edit wins per item.
  function vaultMerge(other) {
    if (!other || typeof other !== 'object') return { added: 0, updated: 0 };
    vaultEnsureIds();
    let added = 0, updated = 0;
    const dels = new Map(); for (const d of S.vaultDel.concat(Array.isArray(other.del) ? other.del : [])) if (d && d.id && (!dels.has(d.id) || dels.get(d.id).upd < d.upd)) dels.set(d.id, d);
    for (const kind of ['natals', 'ledger']) {
      const mine = S[kind], byId = new Map(mine.map((x) => [x.id, x]));
      for (const it of Array.isArray(other[kind]) ? other[kind] : []) {
        if (!it || typeof it !== 'object' || !it.id || !vaultValid(kind, it)) continue;
        const d = dels.get(it.id); if (d && d.upd >= (it.upd || 0)) continue;
        const cur = byId.get(it.id);
        if (!cur) { mine.push(it); byId.set(it.id, it); added++; }
        else if ((it.upd || 0) > (cur.upd || 0) && vHash(it) !== vHash(cur)) { Object.keys(cur).forEach((k) => delete cur[k]); Object.assign(cur, it); updated++; }
      }
      // apply deletions that are newer than the local item
      for (let i = mine.length - 1; i >= 0; i--) { const d = dels.get(mine[i].id); if (d && d.upd >= (mine[i].upd || 0)) mine.splice(i, 1); }
    }
    if (other.ws && typeof other.ws === 'object') for (const [k, w] of Object.entries(other.ws)) { if (!w || typeof w !== 'object') continue; const cur = S.ws[k]; if (!cur || (w.upd || 0) > (cur.upd || 0)) { S.ws[k] = { text: String(w.text || '').slice(0, 20000), pins: Array.isArray(w.pins) ? w.pins.slice(0, 200) : [], upd: w.upd || 0 }; } }
    S.vaultDel = [...dels.values()];
    if (!(S.natalIdx >= 0 && S.natalIdx < S.natals.length)) S.natalIdx = 0;
    setProfile(S.natalIdx);
    return { added, updated };
  }
  function vaultValid(kind, it) {
    if (kind === 'natals') return [it.y, it.m, it.d, it.h, it.mi, it.lat, it.lon].every((x) => Number.isFinite(+x)) && typeof it.tz === 'string' && (() => { try { new Intl.DateTimeFormat('en', { timeZone: it.tz }); return true; } catch (e) { return false; } })();
    if (kind === 'ledger') return /^\d{4}-\d{2}-\d{2}$/.test(String(it.date || '')) && typeof it.title === 'string';
    return false;
  }
  function vaultAfterChange() {
    resetProfileCaches();
    try { localStorage.setItem('graha-gati:v2', JSON.stringify(S)); } catch (e) { /* storage full or blocked */ }
    renderFindForm(); invalidate(); vaultRenderSettings();
  }

  // ---------- the account copy ----------
  async function vaultConnect(first) {
    VAULT.state = 'connecting'; VAULT.msg = ''; vaultRenderSettings();
    let db = null, user = null;
    try { if (window.claude && typeof window.claude.use === 'function') { db = await window.claude.use('db'); user = await window.claude.use('user'); } } catch (e) { db = null; }
    const uid = user ? await user.id() : null;
    if (!db || !uid) { VAULT.state = 'unavailable'; VAULT.msg = 'Saving to your account works when this page is opened on claude.ai while you are signed in. Your charts stay in this browser.'; vaultRenderSettings(); return false; }
    VAULT.db = db; VAULT.uid = uid;
    try { VAULT.ref = db.doc(`data/users/${uid}/${VAULT_DOC}`); } catch (e) { VAULT.state = 'error'; VAULT.msg = 'The account store could not be reached.'; vaultRenderSettings(); return false; }
    try {
      const snap = await VAULT.ref.get();
      if (snap.exists) { const r = vaultMerge(snap.data()); VAULT.lastRemote = (snap.data() || {}).upd || 0; if (first && (r.added || r.updated)) VAULT.msg = `Brought in ${r.added} item${r.added === 1 ? '' : 's'} from your account${r.updated ? ` and updated ${r.updated}` : ''}.`; }
      vaultStamp(); await vaultPush(true);
      if (VAULT.unsub) VAULT.unsub();
      VAULT.unsub = VAULT.ref.onSnapshot((s) => {
        if (!s.exists || s.metadata.hasPendingWrites) return;
        const d = s.data() || {}; if (!(d.upd > VAULT.lastRemote) || d.from === VAULT.tab) return;
        VAULT.lastRemote = d.upd; VAULT.applying = true;
        try { const r = vaultMerge(d); vaultRemember(); if (r.added || r.updated) { VAULT.msg = 'Updated from another device.'; vaultAfterChange(); } } finally { VAULT.applying = false; }
      }, (err) => { VAULT.state = err && err.code === 'revoked' ? 'unavailable' : 'error'; VAULT.msg = 'The live link to your account stopped. Changes stay in this browser.'; vaultRenderSettings(); });
      VAULT.state = 'on'; vaultAfterChange();
      return true;
    } catch (e) { VAULT.state = 'error'; VAULT.msg = 'Your account copy could not be read just now. Your charts are safe in this browser; try again later.'; vaultRenderSettings(); return false; }
  }
  async function vaultPush(force) {
    if (!VAULT.ref) return;
    const snap = vaultSnapshot(); const body = Object.assign({ v: 1, upd: Date.now(), from: VAULT.tab }, snap);
    const size = JSON.stringify(body).length;
    if (size > 250000) { VAULT.state = 'error'; VAULT.msg = 'Too much to keep in the account copy (over 250 KB). Export a file instead, or trim the worksheet notes.'; vaultRenderSettings(); return; }
    if (!force && VAULT.sent === vHash(snap)) return;
    try { await VAULT.ref.set(body); VAULT.lastRemote = body.upd; VAULT.sent = vHash(snap); vaultRemember(); if (VAULT.state !== 'on') { VAULT.state = 'on'; vaultRenderSettings(); } }
    catch (e) { VAULT.state = 'error'; VAULT.msg = e && e.code === 'quota_exceeded' ? 'The account store is full.' : 'Saving to your account failed just now; it will try again with the next change.'; vaultRenderSettings(); }
  }
  // called from save(): batch changes into one write a few seconds later
  function vaultSchedule() {
    if (!VAULT || !S.sync || VAULT.applying || VAULT.state !== 'on') return;
    clearTimeout(VAULT.timer);
    VAULT.timer = setTimeout(() => { vaultStamp(); vaultPush(false); }, 2500);
  }
  function vaultForget() { /* deletions are detected on the next save and travel as tombstones */ }
  async function vaultDeleteRemote() { if (VAULT.ref) { try { await VAULT.ref.delete(); } catch (e) { /* ignore */ } } }

  // ---------- export, import, erase ----------
  const VAULT_SETTINGS = ['lang', 'level', 'terms', 'names', 'deg', 'theme', 'chartStyle', 'ayan', 'node', 'nodeAsp', 'sunrise', 'masa', 'dashaYear', 'houseSys', 'avLists', 'karakas', 'shani', 'shaniRef', 'clock', 'region'];
  function vaultExportText() {
    vaultEnsureIds();
    const settings = {}; for (const k of VAULT_SETTINGS) if (S[k] != null) settings[k] = S[k];
    return JSON.stringify({ app: 'graha-gati', format: 1, exported: new Date().toISOString(), note: 'Birth details, life events and notes. Keep this file private.', natals: S.natals, ledger: S.ledger, ws: S.ws, settings }, null, 1);
  }
  function vaultImport(text) {
    let o; try { o = JSON.parse(text); } catch (e) { return { error: 'That file is not a Graha Gati export (it is not readable JSON).' }; }
    if (!o || o.app !== 'graha-gati') return { error: 'That file is not a Graha Gati export.' };
    const before = S.natals.length + S.ledger.length;
    const r = vaultMerge({ natals: o.natals, ledger: o.ledger, ws: o.ws });
    vaultEnsureIds();
    return { added: r.added, updated: r.updated, total: S.natals.length + S.ledger.length - before };
  }
  async function vaultErase(alsoAccount) {
    V.ERASING = true;
    if (alsoAccount) await vaultDeleteRemote();
    if (VAULT.unsub) VAULT.unsub();
    try { localStorage.removeItem('graha-gati:v2'); sessionStorage.clear(); } catch (e) { /* ignore */ }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
    location.reload();
  }

  // ---------- the Settings section ----------
  function vaultRenderSettings() {
    const box = $('setDataBody'); if (!box) return;
    vaultEnsureIds();
    const nNotes = Object.values(S.ws).filter((w) => w && (w.text || (w.pins && w.pins.length))).length;
    const st_ = { off: 'Off', connecting: 'Connecting…', on: 'On: kept in your claude.ai account', unavailable: 'Not available here', error: 'On, with a problem' }[S.sync ? VAULT.state : 'off'];
    box.innerHTML = `<p class="hint">${S.natals.length} chart${S.natals.length === 1 ? '' : 's'}, ${S.ledger.length} life event${S.ledger.length === 1 ? '' : 's'} and notes on ${nNotes} chart${nNotes === 1 ? '' : 's'}, kept until you close this tab.</p>
      <div class="set-row"><span>Keep a copy in my claude.ai account</span><div class="seg sm" role="group" aria-label="Keep a copy in my account"><button type="button" data-vault-sync="off" aria-pressed="${!S.sync}">Off</button><button type="button" data-vault-sync="on" aria-pressed="${!!S.sync}">On</button></div></div>
      <p class="hint" id="vaultStatus">${esc(st_)}${VAULT.msg ? `. ${esc(VAULT.msg)}` : ''}${S.sync ? '' : ' The copy is private to you: it sits in your own area of this page\'s store, which no one else can read, not even the page\'s owner. Your charts, life events and notes then follow you to any device where you open this page on claude.ai.'}</p>
      ${S.sync && VAULT.state === 'on' ? '' : ''}
      <div class="btnrow"><button type="button" class="btn" data-vault-export>Export everything (.json)</button><label class="btn quiet" for="vaultFile">Import a file</label><input type="file" id="vaultFile" accept="application/json,.json" hidden></div>
      <div class="btnrow" style="margin-top:8px"><button type="button" class="btn quiet danger" data-vault-erase>Erase everything in this browser…</button></div>
      <div id="vaultOut"></div>`;
  }

export function init() {
  VAULT.tab = vaultId('t');
  vaultEnsureIds();
  if (S.sync) setTimeout(() => vaultConnect(false), 400);
  document.addEventListener('click', async (e) => {
    const t = e.target;
    const sy = t.closest('[data-vault-sync]');
    if (sy) {
      const on = sy.dataset.vaultSync === 'on';
      if (on && !S.sync) { S.sync = true; save(); vaultConnect(true); }
      else if (!on && S.sync) {
        S.sync = false; if (VAULT.unsub) VAULT.unsub(); VAULT.unsub = null;
        const del = VAULT.ref && window.confirm('Turn off saving to your account. Also delete the copy already in your account? (OK deletes it; Cancel keeps it for later.)');
        if (del) await vaultDeleteRemote();
        VAULT.ref = null; VAULT.state = 'off'; VAULT.msg = del ? 'The account copy was deleted.' : ''; save(); vaultRenderSettings();
      }
      return;
    }
    if (t.closest('[data-vault-export]')) { offerDownload(`graha-gati-${new Date().toISOString().slice(0, 10)}.json`, vaultExportText(), 'application/json', $('vaultOut')); return; }
    if (t.closest('[data-vault-erase]')) {
      const out = $('vaultOut'); if (!out) return;
      out.innerHTML = `<div class="vault-erase"><p><b>Erase every chart, life event, note and setting in this browser?</b> This cannot be undone. Export first if you may want them back.</p><div class="btnrow"><button type="button" class="btn danger" data-vault-erase-go="local">Erase this browser</button>${S.sync && VAULT.ref ? '<button type="button" class="btn danger" data-vault-erase-go="all">Erase this browser and my account copy</button>' : ''}<button type="button" class="btn quiet" data-vault-erase-no>Keep everything</button></div></div>`;
      return;
    }
    const go = t.closest('[data-vault-erase-go]'); if (go) { vaultErase(go.dataset.vaultEraseGo === 'all'); return; }
    if (t.closest('[data-vault-erase-no]')) { const out = $('vaultOut'); if (out) out.innerHTML = ''; }
  });
  document.addEventListener('change', (e) => {
    if (e.target.id !== 'vaultFile' || !e.target.files || !e.target.files[0]) return;
    const f = e.target.files[0], rd = new FileReader();
    rd.onload = () => { const r = vaultImport(String(rd.result || '')), out = $('vaultOut'); if (r.error) { if (out) out.innerHTML = `<p class="hint">${esc(r.error)}</p>`; return; } save(); vaultAfterChange(); const o2 = $('vaultOut'); if (o2) o2.innerHTML = `<p class="hint">Imported: ${r.added} new item${r.added === 1 ? '' : 's'}${r.updated ? `, ${r.updated} updated` : ''}.</p>`; };
    rd.readAsText(f.slice(0, 5e6));
    e.target.value = '';
  });
  { const dl = $('settingsDlg'); if (dl) { new MutationObserver(() => { if (dl.open) vaultRenderSettings(); }).observe(dl, { attributes: true, attributeFilter: ['open'] }); vaultRenderSettings(); } }
}

export { vaultEnsureIds, vaultForget, vaultId, vaultSchedule };
