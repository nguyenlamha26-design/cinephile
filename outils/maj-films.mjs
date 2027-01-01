// Mise à jour quotidienne du catalogue avec TMDB (lancée par .github/workflows/publier.yml).
//   TMDB_KEY=… node outils/maj-films.mjs [complet.json précédent]
// Écrit films.json (index léger : tout ce qui sert à chercher, trier et choisir), films.fr.json et films.vi.json (titres et affiches),
// recherche/*.json (index de la recherche par description, voir recherche.js), fiches/en|fr|vi/<id modulo LOTS>.json (résumé, bande-annonce, location… chargés à l'ouverture d'un film)
// et complet.json (tout réuni, gardé dans la branche « donnees » pour le lendemain). Sans clé, ou si TMDB ne répond pas, garde le catalogue précédent : le site ne casse jamais.
//  - 1000 films de départ (outils/base.json) : affiche, résumé, notes, acteurs, bande-annonce, plateformes au Canada ;
//  - complément jusqu'à CIBLE films : cinéma francophone et vietnamien, puis les films les plus votés au monde ;
//  - séries : les plus votées au monde (sans émissions de plateau ni journaux), numérotées SERIE + identifiant TMDB pour ne pas
//    se confondre avec les films ; elles vivent dans les mêmes fichiers, avec z: 1 ;
//  - nouveautés : films en salle, populaires ou récents assez votés, et suites des sagas déjà présentes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../recherche.js'; // définit globalThis.Recherche

const ici = path.dirname(fileURLToPath(import.meta.url)), sortie = path.join(ici, '..', 'films.json');
const lire = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const base = lire(path.join(ici, 'base.json'));
const avant = lire(process.argv[2] || path.join(ici, '..', 'complet.json'));
// Point de départ : catalogue précédent, complété par les films de base qui n'y seraient pas.
const films = new Map(base.films.map((f) => [f.id, f]));
const BANNIS = new Set([86331, ...[96444, 68005, 236338, 99071].map((id) => 500000000 + id)]); // films et séries explicites passés à travers EXCLUS : retirés et jamais repris
for (const f of avant?.films || []) if (!BANNIS.has(f.id)) films.set(f.id, { ...films.get(f.id), ...f });
const renommee = lire(path.join(ici, 'renommee.json')) || {}, renommeeSeries = lire(path.join(ici, 'renommee-series.json')) || {};
const SERIE = 500000000;
const sagas = { fr: avant?.sagasFr || {}, vi: avant?.sagasVi || {} };
const LOTS = 200;
// Autres titres utiles à la recherche : sans doublon, sans ceux écrits dans un alphabet que personne ne tapera ici.
const plat = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '');
const autres = (f) => { const vus = new Set([plat(f.t), '']), l = [f.fr?.t, f.vi?.t, ...(f.alt || [])].filter((t) => { const k = plat(t); return !vus.has(k) && vus.add(k); }).slice(0, 5); return l.length ? l : undefined; };
const ecrire = (o) => {
  const a = path.dirname(sortie);
  fs.writeFileSync(path.join(a, 'complet.json'), JSON.stringify({ ...o, sagasFr: sagas.fr, sagasVi: sagas.vi }));
  // Genres et plateformes sont numérotés : l'index reste léger avec 10 000 films.
  const genres = [], plates = [], num = (l, v) => { const i = l.indexOf(v); return i < 0 ? l.push(v) - 1 : i; };
  fs.writeFileSync(sortie, JSON.stringify({ maj: o.maj, source: o.source, lots: LOTS, genres, plates, films: o.films.map((f) => ({
    id: f.id, t: f.t, y: f.y, d: f.d, r: f.r, g: (f.g || []).map((g) => num(genres, g)), s: f.s, dir: f.dir, cast: f.cast?.slice(0, 5), alt: autres(f),
    f: f.f, p: f.p, v: f.v, n: f.n, pop: f.pop, w: f.w?.length ? f.w.map((w) => num(plates, w)) : undefined, x: f.x, z: f.z, ns: f.ns, ne: f.ne, yf: f.yf, l: f.l === 'en' ? undefined : f.l === 'cn' ? 'zh' : f.l })) }));
  fs.rmSync(path.join(a, 'fiches'), { recursive: true, force: true });
  for (const langue of ['en', 'fr', 'vi']) {
    const lots = Array.from({ length: LOTS }, () => ({}));
    for (const f of o.films) lots[f.id % LOTS][f.id] = { cast: f.cast, b: f.b, ov: f[langue]?.ov || f.ov, tag: f[langue]?.tag || f.tag, tr: f[langue]?.tr || f.tr, wr: f.wr?.length ? f.wr : undefined, wl: f.wl, i: f.i };
    fs.mkdirSync(path.join(a, 'fiches', langue), { recursive: true });
    lots.forEach((l, i) => fs.writeFileSync(path.join(a, 'fiches', langue, i + '.json'), JSON.stringify(l)));
  }
  for (const l of ['fr', 'vi']) {
    const x = Object.fromEntries(o.films.filter((f) => f[l]?.t || f[l]?.p).map((f) => [f.id, { t: f[l].t, p: f[l].p }]));
    // Aucune traduction (pas de clé) : on garde les titres de départ livrés avec le site.
    if (Object.keys(x).length || !fs.existsSync(path.join(a, `films.${l}.json`))) fs.writeFileSync(path.join(a, `films.${l}.json`), JSON.stringify({ films: x, sagas: sagas[l] }));
  }
  // Recherche par description : mêmes numéros de films que films.json.
  const R = globalThis.Recherche, poser = (n, x) => fs.writeFileSync(path.join(a, 'recherche', n + '.json'), JSON.stringify(x));
  fs.mkdirSync(path.join(a, 'recherche'), { recursive: true });
  poser('cles', R.construireCles(o.films.map((f) => f.k)));
  poser('en', R.construire(o.films.map((f) => [f.ov, f.tag].filter(Boolean).join(' ')), 'en'));
  for (const l of ['fr', 'vi']) poser(l, R.construire(o.films.map((f) => [f[l]?.ov, f[l]?.tag].filter(Boolean).join(' ')), l));
};
const garder = (raison) => { console.log(`::warning::${raison} Catalogue précédent conservé.`); ecrire({ maj: avant?.maj || null, source: avant?.source || base.source, films: [...films.values()] }); };

const CLE = (process.env.TMDB_KEY || '').trim();
const PAYS = 'CA', MAX = 12000, VOTES_MIN = 200, CIBLE = 10000, FRANCOPHONES = 700, VIETNAMIENS = 100, SERIES = 5000, MAX_SERIES = 6000;
const DETAILS = { append_to_response: 'credits,videos,watch/providers,translations,images,keywords,release_dates', include_image_language: 'fr,vi', include_video_language: 'en,fr,vi' };
// Jamais ajoutés automatiquement : films dont le contenu sexuel ou la violence extrême n'a pas sa place dans des suggestions grand public.
const EXCLUS = /^(Salò|Nymphomaniac|A Serbian Film|Love$|Caligula|Emmanuelle|The Human Centipede|Cannibal Holocaust|Irreversible|Irréversible|365 Days|The Next 365 Days|Ken Park|Shortbus|9 Songs|Antichrist)/i;
// Même chose d'après TMDB lui-même : mots-clés et classement d'âge.
const classements = (d, pays) => (d.release_dates?.results?.find((r) => r.iso_3166_1 === pays)?.release_dates || []).map((r) => r.certification);
const convient = (d) => d && !d.adult && !BANNIS.has(d.id) && (d.serie ? d.poster_path && !d.genres.some((g) => ['Talk', 'News'].includes(g.name)) : !EXCLUS.test(d.title) && !EXCLUS.test(d.original_title || '')) && !classements(d, 'US').includes('NC-17')
  && !(d.keywords?.keywords || []).some((k) => /softcore|hentai|pink film|pinku|unsimulated|sexploitation|erotic movie|erotica/i.test(k.name));
const adulte = (d) => classements(d, 'US').some((c) => ['R', 'NC-17', 'TV-MA'].includes(c)) || classements(d, 'CA').some((c) => ['14A', '18A', 'R', 'A', '14+', '16+', '18+'].includes(c)); // jamais proposé pour « soirée en famille »
// Une série TMDB remise dans la forme d'un film, pour suivre exactement le même chemin.
const DETAILS_TV = { append_to_response: 'aggregate_credits,videos,watch/providers,translations,images,keywords,content_ratings,external_ids', include_image_language: 'fr,vi', include_video_language: 'en,fr,vi' };
const GENRES_TV = { 'Action & Adventure': ['Action', 'Adventure'], 'Sci-Fi & Fantasy': ['Sci-Fi', 'Fantasy'], 'War & Politics': ['War'], Kids: ['Family'] };
function enFilm(s) {
  if (!s) return s;
  const cles = s.keywords?.results || [], g = new Set((s.genres || []).flatMap((x) => GENRES_TV[x.name] || [x.name]));
  // TMDB n'a pas ces genres pour les séries : on les déduit des mots-clés.
  for (const [genre, re] of [['Romance', /^(romance|love|falling in love|love triangle|romantic comedy|young love|first love)$/i], ['Horror', /^(horror|supernatural horror|zombie|vampire|haunted house|ghost|slasher)$/i], ['Thriller', /thriller|^suspense$/i], ['History', /^(period drama|historical drama|historical|history|costume drama)$/i], ['Music', /^(musical|music|k-pop|band|singer)$/i]]) if (cles.some((k) => re.test(k.name))) g.add(genre);
  const an = (d) => +String(d || '').slice(0, 4) || undefined, finie = ['Ended', 'Canceled'].includes(s.status);
  return { ...s, id: s.id + SERIE, title: s.name, original_title: s.original_name, release_date: s.first_air_date, runtime: s.episode_run_time?.[0] || s.last_episode_to_air?.runtime, imdb_id: s.external_ids?.imdb_id, belongs_to_collection: null,
    genres: [...g].map((name) => ({ name })), credits: { cast: s.aggregate_credits?.cast || [], crew: (s.created_by || []).map((c) => ({ job: 'Director', name: c.name })) }, keywords: { keywords: cles },
    release_dates: { results: (s.content_ratings?.results || []).map((r) => ({ iso_3166_1: r.iso_3166_1, release_dates: [{ certification: r.rating }] })) },
    translations: { translations: (s.translations?.translations || []).map((t) => ({ ...t, data: { ...t.data, title: t.data?.name } })) },
    serie: { z: 1, f: renommeeSeries[s.id], ns: s.number_of_seasons || undefined, ne: s.number_of_episodes || undefined, yf: finie ? an(s.last_air_date) : 0 } };
}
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
  const annonce = (l) => (d.videos?.results || []).filter((v) => v.site === 'YouTube' && v.type === 'Trailer' && (v.iso_639_1 || 'en') === l).sort((a, b) => (b.official - a.official) || (b.size - a.size))[0]?.key;
  // Français : titre et résumé du Québec s'ils existent, sinon ceux de France. Vietnamien : même chose, une seule version.
  const traduire = (l) => {
  const tr = (d.translations?.translations || []).filter((t) => t.iso_639_1 === l).sort((a, b) => (b.iso_3166_1 === 'CA') - (a.iso_3166_1 === 'CA'));
  const en = (c) => tr.map((t) => t.data?.[c]?.trim()).find((v) => v && /[\p{L}\p{N}]/u.test(v)); // TMDB contient des titres « vides » (une espace)
  const affiche = (d.images?.posters || []).filter((p) => p.iso_639_1 === l).sort((a, b) => b.vote_count - a.vote_count || b.vote_average - a.vote_average)[0]?.file_path;
  const titre = en('title') || (d.original_language === l ? d.original_title : undefined);
  const x = { t: titre !== d.title ? titre : undefined, ov: en('overview'), tag: en('tagline'), p: affiche !== d.poster_path ? affiche : undefined, tr: annonce(l) };
  return Object.values(x).some(Boolean) ? x : undefined;
  };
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
    l: d.original_language, alt: alt.size ? [...alt].slice(0, 6) : undefined, f: ancien.f || renommee[d.id], i: d.imdb_id || ancien.i,
    p: d.poster_path || undefined, b: d.backdrop_path || undefined, ov: d.overview || undefined, tag: d.tagline || undefined,
    v: d.vote_count ? Math.round(d.vote_average * 10) / 10 : undefined, n: d.vote_count || undefined, pop: Math.round(d.popularity * 10) / 10,
    tr: annonce('en') || annonce('fr'), fr: traduire('fr'), vi: traduire('vi'), k: d.keywords?.keywords?.length ? d.keywords.keywords.map((k) => k.name).slice(0, 30) : ancien.k, w: noms([...(offres.flatrate || []), ...(offres.free || []), ...(offres.ads || [])]), wr: noms([...(offres.rent || []), ...(offres.buy || [])]).slice(0, 6), wl: offres.link,
    a: ancien.a, x: adulte(d) ? 1 : undefined, ...d.serie,
  };
}

if (!CLE) garder('Secret TMDB_KEY absent.');
else {
  try {
    const jour = new Date().toISOString().slice(0, 10), nouveaux = new Map(), nouvellesSeries = new Set();
    const prendre = async (id) => (id > SERIE ? enFilm(await tmdb(`/tv/${id - SERIE}`, DETAILS_TV)) : tmdb(`/movie/${id}`, DETAILS));
    const nbFilms = (m) => { let n = 0; for (const id of m.keys()) if (id < SERIE) n++; return n; };
    const proposerSerie = (r, votes) => { if (r && !r.adult && !films.has(r.id + SERIE) && r.first_air_date && r.first_air_date <= jour && r.vote_count >= votes) nouvellesSeries.add(r.id + SERIE); };
    const proposer = (r) => { if (r && !r.adult && !films.has(r.id) && r.release_date && r.release_date <= jour) nouveaux.set(r.id, r); };
    // 1. Nouveautés : en salle au Canada, populaires, et sorties des 18 derniers mois les plus votées.
    const depuis = new Date(Date.now() - 548 * 864e5).toISOString().slice(0, 10);
    for (const page of [1, 2, 3]) {
      for (const r of (await tmdb('/movie/now_playing', { region: PAYS, page }))?.results || []) if (r.vote_count >= 50) proposer(r);
      for (const r of (await tmdb('/movie/popular', { region: PAYS, page }))?.results || []) if (r.vote_count >= VOTES_MIN) proposer(r);
      for (const r of (await tmdb('/discover/movie', { 'primary_release_date.gte': depuis, 'primary_release_date.lte': jour, sort_by: 'vote_count.desc', include_adult: false, page }))?.results || []) if (r.vote_count >= VOTES_MIN) proposer(r);
      for (const r of (await tmdb('/tv/on_the_air', { page }))?.results || []) proposerSerie(r, 30);
      for (const r of (await tmdb('/tv/popular', { page }))?.results || []) proposerSerie(r, 100);
      for (const r of (await tmdb('/discover/tv', { 'first_air_date.gte': depuis, 'first_air_date.lte': jour, sort_by: 'vote_count.desc', include_adult: false, without_genres: '10767|10763', page }))?.results || []) proposerSerie(r, 50);
    }
    // 2. Fiches complètes de tous les films connus et des nouveautés.
    const ids = [...films.keys(), ...[...nouveaux.keys()].slice(0, Math.max(0, MAX - nbFilms(films))), ...[...nouvellesSeries].slice(0, Math.max(0, MAX_SERIES - (films.size - nbFilms(films))))];
    const faits = new Map(); let perdus = 0;
    await enParallele(ids, 16, async (id) => {
      const ancien = films.get(id) || { a: jour };
      const d = await prendre(id);
      if (!d || d.adult) { perdus++; if (films.has(id) && !d) faits.set(id, ancien); return; }
      if (films.has(id) || convient(d)) faits.set(id, fiche(d, ancien));
    });
    // 2 bis. Complément : cinéma francophone d'abord, puis les films les plus votés, jusqu'à CIBLE films.
    const remplir = async (nombre, params, votes, serie = false) => {
      const combien = () => (serie ? faits.size - nbFilms(faits) : nbFilms(faits)), plus = serie ? SERIE : 0, but = Math.min(serie ? SERIES : CIBLE, combien() + nombre);
      for (let page = 1; combien() < but && page <= 493; page += 8) {
        const lots = []; await enParallele([0, 1, 2, 3, 4, 5, 6, 7], 8, async (k) => { lots[k] = (await tmdb(serie ? '/discover/tv' : '/discover/movie', { sort_by: 'vote_count.desc', include_adult: false, 'vote_count.gte': votes, ...(serie ? { without_genres: '10767|10763', 'first_air_date.lte': jour } : { 'with_runtime.gte': 60, 'primary_release_date.lte': jour }), page: page + k, ...params }))?.results || []; });
        const l = lots.flat(); if (!l.length) break;
        const ids = [...new Set(l.filter((r) => !r.adult && !faits.has(r.id + plus)).map((r) => r.id + plus))].slice(0, but - combien());
        await enParallele(ids, 16, async (id) => { const d = await prendre(id); if (convient(d)) faits.set(id, fiche(d, { a: jour })); });
      }
    };
    const combien = (l, serie = false) => [...faits.values()].filter((f) => f.l === l && !!f.z === serie).length;
    if (nbFilms(faits) < CIBLE) {
      await remplir(Math.max(0, FRANCOPHONES - combien('fr')), { with_original_language: 'fr' }, 50);
      await remplir(Math.max(0, VIETNAMIENS - combien('vi')), { with_original_language: 'vi' }, 5);
      await remplir(CIBLE, {}, 100);
    }
    if (faits.size - nbFilms(faits) < SERIES) {
      await remplir(Math.max(0, 250 - combien('fr', true)), { with_original_language: 'fr' }, 8, true);
      await remplir(Math.max(0, 60 - combien('vi', true)), { with_original_language: 'vi' }, 1, true);
      await remplir(SERIES, {}, 20, true);
    }
    // 3. Suites manquantes des sagas choisies (ex. un nouveau James Bond).
    const sagaDe = new Map(); for (const f of faits.values()) if (f.c && f.s) sagaDe.set(f.c, f.s);
    const suites = [];
    await enParallele([...sagaDe.keys()], 8, async (c) => { for (const p of (await tmdb(`/collection/${c}`))?.parts || []) if (!faits.has(p.id) && p.release_date && p.release_date <= jour && p.vote_count >= 100) suites.push(p.id); });
    await enParallele(suites.slice(0, Math.max(0, MAX - nbFilms(faits))), 16, async (id) => { const d = await tmdb(`/movie/${id}`, DETAILS); if (convient(d)) faits.set(id, fiche(d, { a: jour })); });
    // 4. Un film sans saga prend celle de sa collection TMDB, si elle compte au moins deux films ici.
    const parCol = {}; for (const f of faits.values()) if (f.c) (parCol[f.c] ??= []).push(f);
    for (const f of faits.values()) { if (!f.s && f.c && parCol[f.c].length > 1) f.s = sagaDe.get(f.c) || f.cn; delete f.cn; }
    // Nom français et vietnamien des sagas (celles choisies à la main sont traduites en français dans i18n.js).
    const aTraduire = new Map(); for (const f of faits.values()) if (f.c && f.s && !sagas.fr[f.s] && !base.films.some((x) => x.s === f.s)) aTraduire.set(f.s, f.c);
    await enParallele([...aTraduire], 12, async ([s, c]) => { const n = (await tmdb(`/collection/${c}`, { language: 'fr-FR' }))?.name?.replace(/\s*([-–:(]\s*)?(la |l')?(saga|collection|série)\)?$/i, '').trim(); if (n) sagas.fr[s] = n; });
    const enVi = new Map(); for (const f of faits.values()) if (f.c && f.s && sagas.vi[f.s] === undefined && f.s === (base.films.find((x) => x.id === f.id)?.s ?? f.s)) enVi.set(f.s, f.c);
    await enParallele([...enVi], 12, async ([s, c]) => { const n = (await tmdb(`/collection/${c}`, { language: 'vi-VN' }))?.name; sagas.vi[s] = n && /[ăâđêôơưàảãạáèẻẽéẹìỉĩíịòỏõóọùủũúụỳỷỹýỵầẩẫấậằẳẵắặềểễếệồổỗốộờởỡớợừửữứự]/i.test(n) ? n.normalize('NFC').replace(/^(?:bộ sưu tập|tuyển tập|loạt phim|series|phim)\s+/i, '').replace(/\s*[-–:(]*\s*(?:bộ sưu tập|tuyển tập|loạt phim|collection|series)\)?$/i, '').trim() || '' : ''; });
    if (faits.size < base.films.length * 0.95) throw new Error(`Seulement ${faits.size} films reçus.`);
    ecrire({ maj: new Date().toISOString(), source: 'tmdb', films: [...faits.values()] });
    console.log(`${nbFilms(faits)} films et ${faits.size - nbFilms(faits)} séries, dont ${faits.size - base.films.length} ajoutés depuis le départ ; ${perdus} introuvables ; ${[...faits.values()].filter((f) => f.p).length} affiches.`);
  } catch (e) { garder(e.message); }
}
