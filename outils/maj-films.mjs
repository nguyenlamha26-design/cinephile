// Mise à jour quotidienne du catalogue avec TMDB (lancée par .github/workflows/publier.yml).
//   TMDB_KEY=… node outils/maj-films.mjs [films.json précédent]
// Écrit films.json. Sans clé, ou si TMDB ne répond pas, garde le catalogue précédent : le site ne casse jamais.
//  - 1000 films de départ (outils/base.json) : affiche, résumé, notes, acteurs, bande-annonce, plateformes au Canada ;
//  - nouveautés : films en salle, populaires ou récents assez votés, et suites des sagas déjà présentes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url)), sortie = path.join(ici, '..', 'films.json');
const lire = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const base = lire(path.join(ici, 'base.json'));
const avant = lire(process.argv[2] || sortie);
// Point de départ : catalogue précédent, complété par les films de base qui n'y seraient pas.
const films = new Map(base.films.map((f) => [f.id, f]));
for (const f of avant?.films || []) films.set(f.id, { ...films.get(f.id), ...f });
const ecrire = (o) => fs.writeFileSync(sortie, JSON.stringify(o));
const garder = (raison) => { console.log(`::warning::${raison} Catalogue précédent conservé.`); ecrire({ maj: avant?.maj || null, source: avant?.source || base.source, films: [...films.values()] }); };

const CLE = (process.env.TMDB_KEY || '').trim();
const PAYS = 'CA', MAX = 3000, VOTES_MIN = 300;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
async function tmdb(chemin, params = {}, essai = 0) {
  const u = new URL('https://api.themoviedb.org/3' + chemin);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const jeton = CLE.length > 40; // « Read Access Token » (long) ou « API Key » (32 caractères) : les deux marchent
  if (!jeton) u.searchParams.set('api_key', CLE);
  const r = await fetch(u, { headers: jeton ? { Authorization: 'Bearer ' + CLE } : {}, signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (r?.ok) return r.json();
  if (r?.status === 404) return null;
  if (r?.status === 401) throw new Error('Clé TMDB refusée.');
  if (essai >= 4) throw new Error(`TMDB ne répond pas (${r?.status || 'réseau'}).`);
  await attendre(Number(r?.headers.get('retry-after') || 0) * 1000 || 1000 * 2 ** essai);
  return tmdb(chemin, params, essai + 1);
}
const enParallele = async (liste, n, f) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < liste.length) await f(liste[i++]); })); };

const GENRES = { 'Science Fiction': 'Sci-Fi' };
function fiche(d, ancien = {}) {
  const sortieCA = d.release_date || '';
  const video = (d.videos?.results || []).filter((v) => v.site === 'YouTube' && v.type === 'Trailer').sort((a, b) => (b.official - a.official) || (b.size - a.size))[0];
  const offres = d['watch/providers']?.results?.[PAYS] || {};
  const noms = (l) => [...new Set((l || []).sort((a, b) => a.display_priority - b.display_priority).map((p) => p.provider_name))];
  const cast = (d.credits?.cast || []).slice(0, 8).map((c) => c.name);
  const dir = (d.credits?.crew || []).filter((c) => c.job === 'Director').map((c) => c.name);
  const alt = new Set(ancien.alt || []);
  for (const t of d.translations?.translations || []) if (['fr', 'vi', 'es'].includes(t.iso_639_1) && t.data?.title) alt.add(t.data.title);
  if (d.original_title && d.original_title !== d.title) alt.add(d.original_title);
  alt.delete(d.title);
  return {
    id: d.id, t: d.title, y: +sortieCA.slice(0, 4) || ancien.y, d: sortieCA || undefined, r: d.runtime || ancien.r,
    g: d.genres?.length ? d.genres.map((g) => GENRES[g.name] || g.name) : ancien.g || [],
    s: ancien.s, c: d.belongs_to_collection?.id, cn: d.belongs_to_collection?.name?.replace(/ Collection$/, ''),
    dir: dir.length ? dir.slice(0, 3) : ancien.dir || [], cast: cast.length ? cast : ancien.cast || [],
    l: d.original_language, alt: alt.size ? [...alt].slice(0, 6) : undefined, f: ancien.f, i: d.imdb_id || ancien.i,
    p: d.poster_path || undefined, b: d.backdrop_path || undefined, ov: d.overview || undefined, tag: d.tagline || undefined,
    v: d.vote_count ? Math.round(d.vote_average * 10) / 10 : undefined, n: d.vote_count || undefined, pop: Math.round(d.popularity * 10) / 10,
    tr: video?.key, w: noms([...(offres.flatrate || []), ...(offres.free || []), ...(offres.ads || [])]), wr: noms([...(offres.rent || []), ...(offres.buy || [])]).slice(0, 6), wl: offres.link,
    a: ancien.a,
  };
}

if (!CLE) garder('Secret TMDB_KEY absent.');
else {
  try {
    const jour = new Date().toISOString().slice(0, 10), nouveaux = new Map();
    const proposer = (r) => { if (r && !r.adult && !films.has(r.id) && r.release_date && r.release_date <= jour) nouveaux.set(r.id, r); };
    // 1. Nouveautés : en salle au Canada, populaires, et sorties des 18 derniers mois les plus votées.
    const depuis = new Date(Date.now() - 548 * 864e5).toISOString().slice(0, 10);
    for (const page of [1, 2, 3]) {
      for (const r of (await tmdb('/movie/now_playing', { region: PAYS, page }))?.results || []) if (r.vote_count >= 50) proposer(r);
      for (const r of (await tmdb('/movie/popular', { region: PAYS, page }))?.results || []) if (r.vote_count >= VOTES_MIN) proposer(r);
      for (const r of (await tmdb('/discover/movie', { 'primary_release_date.gte': depuis, 'primary_release_date.lte': jour, sort_by: 'vote_count.desc', include_adult: false, page }))?.results || []) if (r.vote_count >= VOTES_MIN) proposer(r);
    }
    // 2. Fiches complètes de tous les films connus et des nouveautés.
    const ids = [...films.keys(), ...[...nouveaux.keys()].slice(0, Math.max(0, MAX - films.size))];
    const faits = new Map(); let perdus = 0;
    await enParallele(ids, 12, async (id) => {
      const ancien = films.get(id) || { a: jour };
      const d = await tmdb(`/movie/${id}`, { append_to_response: 'credits,videos,watch/providers,translations' });
      if (!d || d.adult) { perdus++; if (films.has(id) && !d) faits.set(id, ancien); return; }
      faits.set(id, fiche(d, ancien));
    });
    // 3. Suites manquantes des sagas choisies (ex. un nouveau James Bond).
    const sagaDe = new Map(); for (const f of faits.values()) if (f.c && f.s) sagaDe.set(f.c, f.s);
    const suites = [];
    await enParallele([...sagaDe.keys()], 8, async (c) => { for (const p of (await tmdb(`/collection/${c}`))?.parts || []) if (!faits.has(p.id) && p.release_date && p.release_date <= jour && p.vote_count >= 100) suites.push(p.id); });
    await enParallele(suites.slice(0, Math.max(0, MAX - faits.size)), 12, async (id) => { const d = await tmdb(`/movie/${id}`, { append_to_response: 'credits,videos,watch/providers,translations' }); if (d && !d.adult) faits.set(id, fiche(d, { a: jour })); });
    // 4. Un film sans saga prend celle de sa collection TMDB, si elle compte au moins deux films ici.
    const parCol = {}; for (const f of faits.values()) if (f.c) (parCol[f.c] ??= []).push(f);
    for (const f of faits.values()) { if (!f.s && f.c && parCol[f.c].length > 1) f.s = sagaDe.get(f.c) || f.cn; delete f.cn; }
    if (faits.size < base.films.length * 0.95) throw new Error(`Seulement ${faits.size} films reçus.`);
    ecrire({ maj: new Date().toISOString(), source: 'tmdb', films: [...faits.values()] });
    console.log(`${faits.size} films, dont ${faits.size - base.films.length} ajoutés depuis le départ ; ${perdus} introuvables ; ${[...faits.values()].filter((f) => f.p).length} affiches.`);
  } catch (e) { garder(e.message); }
}
