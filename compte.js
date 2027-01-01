// Bibliothèque (films vus, notes, liste à voir) et compte en ligne « pseudo + code ».
// Tout est d'abord écrit dans le navigateur ; avec un compte, seuls les films modifiés partent vers Supabase
// (supabase.sql), où la version la plus récente de chaque film gagne. Sans compte, rien ne quitte l'appareil.
window.Biblio = (() => {
  'use strict';
  // Clé publique, faite pour le navigateur : la table n'est accessible qu'à travers les fonctions cine_*.
  const SB = { url: 'https://zcqrcxnudltzxeuuaidl.supabase.co', cle: 'sb_publishable_QkfPwvBMJ1iA__2I-u6hJg_0mdyRDll' };
  const P = 'cinephile:';
  const memoire = {};
  const lire = (k, d) => { try { const v = localStorage.getItem(P + k); return v == null ? (memoire[k] ?? d) : JSON.parse(v); } catch { return memoire[k] ?? d; } };
  const ecrire = (k, v) => { memoire[k] = v; try { if (v == null) localStorage.removeItem(P + k); else localStorage.setItem(P + k, JSON.stringify(v)); } catch { /* stockage plein ou bloqué : la mémoire suffit pour cette visite */ } };

  // Entrée : { s: 'seen' | 'want', r: 0.5 à 5, n: avis, d: 'AAAA-MM-JJ', t/y/z: titre hors catalogue (z: 1 pour une série), m: date de modification, x: 1 si retirée }
  const propre = (e) => {
    if (!e || typeof e !== 'object') return null;
    const o = { m: Number(e.m) || 0 };
    if (e.x) return { ...o, x: 1 };
    if (e.s !== 'seen' && e.s !== 'want') return null;
    o.s = e.s;
    if (e.r >= 0.5 && e.r <= 5) o.r = Math.round(e.r * 2) / 2;
    if (typeof e.n === 'string' && e.n.trim()) o.n = e.n.slice(0, 1000);
    if (/^\d{4}-\d\d-\d\d$/.test(e.d)) o.d = e.d;
    if (typeof e.t === 'string') { o.t = e.t.slice(0, 120); if (e.z) o.z = 1; if (e.y >= 1880 && e.y <= 2100) o.y = Math.round(e.y); }
    return o;
  };
  const nettoyer = (films) => { const o = {}; for (const [k, e] of Object.entries(films || {})) if (/^(\d{1,9}|x[a-z0-9]{4,20})$/.test(k)) { const p = propre(e); if (p) o[k] = p; } return o; };

  let films = nettoyer(lire('films', {})), attente = new Set(lire('attente', [])), compte = lire('compte', null);
  let etat = '', minuterie = 0, envoi = null;
  const ecouteurs = new Set(), prevenir = (quoi) => ecouteurs.forEach((f) => f(quoi));
  const garder = () => { ecrire('films', films); ecrire('attente', compte ? [...attente] : null); };
  const fusionner = (autres) => { let n = 0; for (const [k, e] of Object.entries(nettoyer(autres))) if (!films[k] || e.m > films[k].m) { films[k] = e; n++; } return n; };

  async function rpc(nom, corps, keepalive = false) {
    let r;
    try { r = await fetch(`${SB.url}/rest/v1/rpc/${nom}`, { method: 'POST', keepalive, headers: { apikey: SB.cle, 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: keepalive ? undefined : AbortSignal.timeout(15000) }); } catch { return { ok: false, err: 'net' }; }
    if (r.status === 404) return { ok: false, err: 'setup' };
    try { return r.ok ? await r.json() : { ok: false, err: 'net' }; } catch { return { ok: false, err: 'net' }; }
  }
  function expirer() { compte = null; ecrire('compte', null); etat = 'auth'; prevenir('compte'); }

  // Envoie les films en attente. Un film modifié pendant l'envoi reste en attente pour le suivant.
  async function envoyer(keepalive = false) {
    if (!compte) return { ok: true };
    if (envoi) { await envoi; return envoyer(keepalive); }
    if (!attente.size) return { ok: true };
    clearTimeout(minuterie); minuterie = 0;
    const qui = compte, lot = {}; for (const k of attente) if (films[k]) lot[k] = films[k];
    const tache = (async () => {
      const res = await rpc('cine_save', { p_user: qui.u, p_tok: qui.tok, p_data: { films: lot } }, keepalive);
      if (compte !== qui) return res;
      if (res.ok) {
        for (const k of [...attente]) if (!films[k] || films[k].m === lot[k]?.m) attente.delete(k);
        const n = fusionner(res.data?.films); etat = ''; garder(); prevenir(n ? 'films' : 'etat');
      } else if (res.err === 'auth') expirer(); else { etat = res.err; prevenir('etat'); }
      return res;
    })();
    envoi = tache; const res = await tache; envoi = null;
    if (res.ok && attente.size) programmer();
    return res;
  }
  const programmer = () => { if (!compte) return; clearTimeout(minuterie); minuterie = setTimeout(() => envoyer(), 1200); };
  const toucher = (k) => { if (compte) attente.add(k); };

  async function actualiser() {
    if (!compte) return;
    const qui = compte, res = await rpc('cine_load', { p_user: qui.u, p_tok: qui.tok });
    if (compte !== qui) return;
    if (!res.ok) { if (res.err === 'auth') expirer(); else { etat = res.err; prevenir('etat'); } return; }
    const n = fusionner(res.data?.films); etat = ''; garder(); prevenir(n ? 'films' : 'etat');
    await envoyer();
  }
  function entrer(res) {
    // Un autre compte avait laissé ses films sur cet appareil : on ne les mélange pas avec ceux-ci.
    const proprio = lire('proprio', null); if (proprio && proprio !== res.user) { films = {}; attente.clear(); }
    compte = { u: res.user, tok: res.tok }; ecrire('compte', compte); ecrire('proprio', res.user); etat = '';
    fusionner(res.data?.films); attente = new Set(Object.keys(films)); garder(); prevenir('compte'); return envoyer();
  }

  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (attente.size) envoyer(true); } else actualiser(); });
  addEventListener('online', () => envoyer());
  // Deux onglets ouverts : le second suit le premier.
  addEventListener('storage', (e) => {
    if (e.key === P + 'films') { fusionner(lire('films', {})); prevenir('films'); }
    if (e.key === P + 'compte') { compte = lire('compte', null); if (!compte) { films = nettoyer(lire('films', {})); attente.clear(); } prevenir('compte'); }
  });
  setTimeout(actualiser, 0);

  return {
    get compte() { return compte?.u || null; }, get etat() { return etat; }, get enAttente() { return attente.size; },
    ecouter: (f) => ecouteurs.add(f),
    lire: (id) => { const e = films[id]; return e && !e.x ? e : null; },
    tout: () => Object.entries(films).filter(([, e]) => !e.x).map(([id, e]) => ({ id, ...e })),
    poser(id, champs) { const e = propre({ ...(this.lire(id) || {}), ...champs, m: Date.now() }); if (!e) return; films[id] = e; toucher(String(id)); garder(); programmer(); prevenir('films'); },
    poserPlusieurs(liste) { const m = Date.now(); for (const [id, champs] of liste) { const e = propre({ ...(this.lire(id) || {}), ...champs, m }); if (e) { films[id] = e; toucher(String(id)); } } garder(); programmer(); prevenir('films'); },
    retirer(id) { films[id] = { x: 1, m: Date.now() }; toucher(String(id)); garder(); programmer(); prevenir('films'); },
    nouvelId: () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    async creer(u, code) { const r = await rpc('cine_register', { p_user: u, p_code: code }); if (r.ok) await entrer(r); return r; },
    async connecter(u, code) { const r = await rpc('cine_login', { p_user: u, p_code: code }); if (r.ok) await entrer(r); return r; },
    // Sans force, refuse de partir si des films n'ont pas pu être enregistrés en ligne.
    async quitter(force = false) {
      if (!force) { const r = await envoyer(); if (!r.ok || attente.size) return { ok: false, err: 'net' }; }
      const a = compte; compte = null; films = {}; attente.clear(); etat = '';
      ecrire('compte', null); ecrire('proprio', null); garder(); prevenir('compte');
      if (a) rpc('cine_logout', { p_user: a.u, p_tok: a.tok }); return { ok: true };
    },
    async supprimer(code) { const r = await rpc('cine_delete', { p_user: compte?.u, p_code: code }); if (r.ok) { compte = null; attente.clear(); ecrire('compte', null); ecrire('proprio', null); garder(); prevenir('compte'); } return r; },
  };
})();
