// Cinephile — affichage : accueil, recherche, sélecteur, classements, sagas, bibliothèque, fiche d'un film.
// Données : films.json (voir outils/maj-films.mjs). Bibliothèque et compte : compte.js.
(async () => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const L = I18N.L, LG = I18N.langue, FR = LG === 'fr', VN = LG === 'vi', LOC = { en: 'en-CA', fr: 'fr-CA', vi: 'vi-VN' }[LG]; // L('texte anglais') : voir i18n.js
  const nb = (n) => Number(n).toLocaleString(LOC), n1 = (n) => Number(n).toLocaleString(LOC, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pl = (n, mot, mots = mot + 's') => `${nb(n)} ${L((FR ? n < 2 : n === 1) ? mot : mots)}`;
  // Libellé d'un nombre de titres : films, séries, ou un mélange des deux.
  const combien = (l) => (l.every((f) => !f.z) ? pl(l.length, 'film') : l.every((f) => f.z) ? pl(l.length, 'series', 'series (plural)') : pl(l.length, 'title'));
  const TYPES = { film: (f) => !f.z, serie: (f) => !!f.z, tout: () => true };
  const choixType = (v, tout = true) => `<label><span>${L('Show')}</span><select name="type">${[...(tout ? [['tout', L('Films and series')]] : []), ['film', L('Films')], ['serie', L('Series')]].map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const annees = (f) => (f.z && f.y ? (f.yf === f.y ? `${f.y}` : `${f.y}–${f.yf || ''}`) : f.y || '');
  const duree = (m) => (m ? VN ? [m >= 60 && `${Math.floor(m / 60)} giờ`, m % 60 && `${m % 60} phút`].filter(Boolean).join(' ') : (m >= 60 ? FR ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}` : `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}` : FR ? `${m} min` : `${m}m`) : '');
  const jour = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const vue = $('#vue'), fiche = $('#fiche'), boite = $('#boite');

  let data;
  try { const r = await fetch('films.json', { cache: 'no-cache' }); if (!r.ok) throw 0; data = await r.json(); } catch {
    vue.innerHTML = `<div class="vide"><h1>${L('The reel snapped')}</h1><p>${L('The film list could not be loaded. Check your connection, then try again.')}</p><button class="btn plein" onclick="location.reload()">${L('Try again')}</button></div>`; return;
  }
  const fr = LG !== 'en' ? await fetch(`films.${LG}.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
  if (fr) for (const f of data.films) { const x = fr.films?.[f.id]; if (!x) continue; if (x.t) { f.alt = [f.t, ...(f.alt || [])]; f.t = x.t; } if (x.p) f.p = x.p; }
  const sg = (s) => ((FR && I18N.SAGAS[s]) || fr?.sagas?.[s] || s), gl = (g) => L(g);
  const films = data.films, parId = new Map(films.map((f) => [String(f.id), f]));
  const aNotes = films.some((f) => f.v), aOffres = films.some((f) => f.w?.length);
  // Note pondérée : un film peu voté est ramené vers la moyenne, pour que le classement ne soit pas faussé par trois votes.
  const moyenneDe = (l) => l.reduce((s, f) => s + f.v, 0) / (l.length || 1), moyenne = moyenneDe(films.filter((f) => f.v && !f.z)), moyenneS = moyenneDe(films.filter((f) => f.v && f.z));
  const nbS = films.filter((f) => f.z).length, nbF = films.length - nbS;
  // TMDB liste chaque formule à part (« Netflix Standard with Ads », « Crave Amazon Channel ») : on les regroupe par service.
  const service = (w) => w.replace(/\s+(Amazon|Apple TV) Channel\s*$/i, '').replace(/\s+(Standard |Basic )?with Ads$/i, '').replace(/^Paramount(\+| Plus).*/, 'Paramount+').replace(/^(Club )?Illico\+?$/i, 'Illico+').replace(/^Disney Plus$/, 'Disney+').replace(/^Amazon Prime Video$/, 'Prime Video').replace(/^Crave en Fran[cç]ais$/i, 'Crave');
  // Ordre alphabétique comme en bibliothèque : l'article du début ne compte pas (« The Matrix » est à M, « Le Parrain » à P).
  const ordre = new Intl.Collator(LG, { numeric: true, sensitivity: 'base' });
  const sansArticle = (t) => String(t).replace(FR ? /^(?:(?:the|les?|la|une?)\s+|l['’]\s*)(?=\S)/i : /^(?:the|an?)\s+(?=\S)/i, '').replace(/^[^\p{L}\p{N}]+/u, '') || String(t);
  const initiale = (t) => { const c = norm(t).replace(/^œ/, 'o').replace(/^æ/, 'a')[0] || ''; return c >= 'a' && c <= 'z' ? c.toUpperCase() : '#'; };
  const ranger = (l, titre) => l.map((x) => { const t = sansArticle(titre(x)); return [x, t, initiale(t)]; }).sort((x, y) => (y[2] === '#') - (x[2] === '#') || ordre.compare(x[1], y[1])).map((x) => x[0]);
  const plates = (data.plates || []).map(service);
  for (const f of films) {
    if (data.genres) f.g = f.g.map((i) => data.genres[i]); if (f.w) f.w = [...new Set(f.w.map((i) => plates[i]))];
    f.ini = initiale(sansArticle(f.t));
    f.cle = norm([f.t, ...(f.alt || [])].join(' | ')); f.cleTout = f.cle + ' ' + norm([f.s, f.s && sg(f.s), ...(f.dir || []), ...(f.cast || [])].join(' '));
    f.pond = !f.v ? 0 : f.z ? (f.n * f.v + 500 * moyenneS) / (f.n + 500) : (f.n * f.v + 1000 * moyenne) / (f.n + 1000); f.f ||= 0;
  }
  const sagas = new Map(); for (const f of films) if (f.s) { if (!sagas.has(f.s)) sagas.set(f.s, []); sagas.get(f.s).push(f); }
  for (const [n, l] of sagas) { if (l.length < 2) sagas.delete(n); else l.sort((a, b) => (a.d || String(a.y)).localeCompare(b.d || String(b.y))); }
  const genres = [...new Set(films.flatMap((f) => f.g))].sort((a, b) => gl(a).localeCompare(gl(b)));
  const plateformes = (() => { const c = {}; for (const f of films) for (const w of f.w || []) c[w] = (c[w] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 14).map((x) => x[0]); })();
  const maxF = Math.max(...films.map((f) => f.f), 1);
  const qualite = (f) => (aNotes ? f.pond / 10 : 0.6 + 0.3 * (f.f / maxF));

  $('#maj').textContent = data.source === 'tmdb' && data.maj
    ? L('{0} films and {1} series · updated {2}', nb(nbF), nb(nbS), new Date(data.maj).toLocaleDateString(LOC, { dateStyle: 'long' }))
    : L('{0} films · posters, public ratings and streaming info are on their way', nb(films.length));

  // ---------- Affiches et cartes ----------
  const img = (p, t) => `https://image.tmdb.org/t/p/${t}${p}`;
  const TEINTES = { Horror: 0, Thriller: 1, Crime: 1, Action: 2, War: 2, Adventure: 3, Western: 3, 'Sci-Fi': 4, Fantasy: 5, Mystery: 5, Animation: 6, Family: 6, Comedy: 7, Romance: 8, Drama: 9, History: 9, Music: 8 };
  const affiche = (f, taille = 'w342') => {
    const titre = `<span class="aff-t${f.t.length > 26 ? ' long' : ''}">${esc(f.t)}</span><span class="aff-a">${esc(f.y || '')}</span>`;
    return `<span class="aff t${TEINTES[f.g?.[0]] ?? 9}">${titre}${f.p ? `<img src="${esc(img(f.p, taille))}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}</span>`;
  };
  const SIGNET = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v16l-6-4.500L6 20z"/></svg>`;
  const etoiles = (r) => `<span class="et" style="--r:${r}" role="img" aria-label="${L('{0} out of 5 stars', nb(r))}"></span>`;
  const carte = (f, opt = {}) => {
    const e = Biblio.lire(f.id), perso = f.perso;
    return `<article class="carte" data-id="${esc(f.id)}"><a href="#/film/${esc(f.id)}">${opt.rang ? `<span class="rang">${opt.rang}</span>` : ''}${affiche(f)}
      <span class="c-t">${esc(f.t)}</span></a><span class="c-m">${f.z ? `<i class="genre-s">${L('Series (one)')}</i> ` : ''}${esc(annees(f))}${e?.r ? ` ${etoiles(e.r)}` : f.v ? ` <b class="pub" title="${L('Public rating')}">${n1(f.v)}</b>` : ''}</span>
      ${e?.s === 'seen' ? `<span class="vu">${L('Watched')}</span>` : perso ? '' : `<button class="signet" type="button" data-signet="${f.id}" aria-pressed="${e?.s === 'want'}" aria-label="${L(e?.s === 'want' ? 'Remove from watchlist: {0}' : 'Add to watchlist: {0}', esc(f.t))}">${SIGNET}</button>`}</article>`;
  };
  const rangee = (titre, liste, lien) => (liste.length ? `<section class="rangee"><div class="tete"><h2>${titre}</h2>${lien ? `<a href="${lien[0]}">${lien[1]}</a>` : ''}</div><div class="rail" tabindex="0" role="group" aria-label="${titre}">${liste.map((f) => carte(f)).join('')}</div></section>` : '');

  // Film du catalogue, ou film ajouté à la main (gardé dans la bibliothèque).
  const filmDe = (id) => parId.get(String(id)) || (() => { const e = Biblio.lire(id); return e?.t ? { id, t: e.t, y: e.y, z: e.z, yf: e.y, g: [], perso: true, f: 0, pond: 0 } : null; })();
  const miens = (s) => Biblio.tout().filter((e) => e.s === s).map((e) => ({ e, f: filmDe(e.id) })).filter((x) => x.f);

  // ---------- Goûts ----------
  // Chaque film noté donne des points (note moins sa moyenne) à ses genres, réalisateurs, acteurs, saga et décennie.
  const deca = (f) => (f.y ? Math.floor(f.y / 10) * 10 : 0);
  const traits = (f) => [...f.g.map((g) => ['g', g, 1]), ...(f.dir || []).map((d) => ['d', d, 1.2]), ...(f.cast || []).slice(0, 4).map((c) => ['c', c, 0.5]), ...(f.s ? [['s', f.s, 1]] : []), ['y', deca(f), 0.4]];
  function profil() {
    const l = miens('seen').filter((x) => x.e.r && !x.f.perso); if (l.length < 3) return null;
    const moy = l.reduce((s, x) => s + x.e.r, 0) / l.length, centre = (moy + 3) / 2, p = {};
    for (const { e, f } of l) for (const [k, v] of traits(f)) { const c = (p[k + v] ??= { s: 0, n: 0 }); c.s += e.r - centre; c.n++; }
    return p;
  }
  const gout = (f, p) => { if (!p) return 0; let s = 0, n = 0; for (const [k, v, w] of traits(f)) { const c = p[k + v]; if (c) s += w * (c.s / (c.n + 2)); n += w; } return s / Math.sqrt(n || 1); };
  const pourMoi = (n) => { const p = profil(); return p ? films.filter((f) => !Biblio.lire(f.id)).map((f) => [f, gout(f, p) + qualite(f)]).sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x[0]) : []; };

  // ---------- Humeurs ----------
  const a = (f, ...l) => l.some((g) => f.g.includes(g));
  const HUMEURS = {
    laugh: [L('A good laugh'), (f) => a(f, 'Comedy') && !a(f, 'Horror', 'War')],
    thrill: [L('Edge of my seat'), (f) => a(f, 'Action', 'Thriller', 'Crime') && !a(f, 'Family')],
    scare: [L('To be scared'), (f) => a(f, 'Horror')],
    cry: [L('A good cry'), (f) => a(f, 'Drama') && !a(f, 'Comedy', 'Action', 'Horror', 'Sci-Fi')],
    wonder: [L('To escape'), (f) => a(f, 'Fantasy', 'Sci-Fi', 'Adventure') && !a(f, 'Horror')],
    think: [L('Something to think about'), (f) => a(f, 'Mystery', 'History', 'Documentary') || (a(f, 'Drama') && a(f, 'Sci-Fi', 'Crime', 'War'))],
    family: [L('Family night'), (f) => !f.x && a(f, 'Family', 'Animation') && !a(f, 'Horror', 'Thriller', 'War')],
    love: [L('Romance'), (f) => a(f, 'Romance')],
  };
  const DUREES = { any: [L('Any length'), () => true], court: [L('Under 1h 40m'), (f) => f.r && f.r < 100], moyen: [L('Under 2 hours'), (f) => f.r && f.r <= 120], long: [L('2 hours or more'), (f) => f.r >= 120] };
  const EPOQUES = { any: [L('Any era'), () => true], classic: [L('Before 1980'), (f) => f.y < 1980], retro: [L('80s and 90s'), (f) => f.y >= 1980 && f.y < 2000], y2k: [L('2000s'), (f) => f.y >= 2000 && f.y < 2010], tens: [L('2010s'), (f) => f.y >= 2010 && f.y < 2020], now: [L('2020 to today'), (f) => f.y >= 2020] };

  const choix = (() => { const d = { h: [], dur: 'any', ep: 'any', ou: [], src: 'all', vus: false, type: 'film' }; try { return { ...d, ...JSON.parse(localStorage.getItem('cinephile:choix') || '{}') }; } catch { return d; } })();
  choix.h = choix.h.filter((x) => HUMEURS[x]); if (!aOffres) choix.ou = []; if (!DUREES[choix.dur]) choix.dur = 'any'; if (!TYPES[choix.type]) choix.type = 'film'; if (!EPOQUES[choix.ep]) choix.ep = 'any';
  const garderChoix = () => { try { localStorage.setItem('cinephile:choix', JSON.stringify(choix)); } catch { /* rien */ } };
  const candidats = () => films.filter((f) => {
    const e = Biblio.lire(f.id);
    return (choix.src === 'want' ? e?.s === 'want' : choix.vus || e?.s !== 'seen') && (!choix.h.length || choix.h.some((h) => HUMEURS[h][1](f)))
      && TYPES[choix.type](f) && (f.z || DUREES[choix.dur][1](f)) && EPOQUES[choix.ep][1](f) && (!choix.ou.length || choix.ou.some((w) => f.w?.includes(w)));
  });
  let montres = [];
  function tirer(n = 4) {
    const p = profil(); let l = candidats(); const total = l.length;
    let frais = l.filter((f) => !montres.includes(f.id)); if (!frais.length) { montres = []; frais = l; }
    l = frais.map((f) => [f, 2 * qualite(f) + 1.2 * gout(f, p) + 0.25 * choix.h.filter((h) => HUMEURS[h][1](f)).length]).sort((x, y) => y[1] - x[1]).slice(0, 60);
    const pris = [];
    while (pris.length < n && l.length) { const min = l[l.length - 1][1], poids = l.map((x) => (x[1] - min + 0.05) ** 1.5); let r = Math.random() * poids.reduce((s, x) => s + x, 0), i = 0; while (i < l.length - 1 && (r -= poids[i]) > 0) i++; pris.push(l.splice(i, 1)[0][0]); }
    if (pris[0]) montres.push(pris[0].id);
    return { pris, total };
  }
  function raisons(f) {
    const p = profil(), r = []; const h = choix.h.filter((x) => HUMEURS[x][1](f)).map((x) => HUMEURS[x][0].toLowerCase());
    if (h.length) r.push(L('Fits your mood: {0}', h.join(', ')));
    if (p) { const t = traits(f).filter(([k, v]) => k !== 'y' && p[k + v]?.s > 0.4).sort((x, y) => p[y[0] + y[1]].s - p[x[0] + x[1]].s)[0]; if (t) r.push(t[0] === 'g' ? L('You tend to rate {0} highly', gl(t[1])) : t[0] === 's' ? L('You liked other {0} films', sg(t[1])) : L('You liked other films with {0}', t[1])); }
    if (f.r && !f.z && choix.dur !== 'any') r.push(L('Runs {0}', duree(f.r)));
    if (f.v >= 7.5) r.push(L('Rated {0} by {1} people', n1(f.v), nb(f.n)));
    const ou = (f.w || []).filter((w) => choix.ou.includes(w)); if (ou.length) r.push(L('Streaming on {0}', ou.join(', ')));
    if (Biblio.lire(f.id)?.s === 'want') r.push(L('It’s on your watchlist'));
    if (!r.length) r.push(f.s && sagas.has(f.s) ? L('Part of the {0} franchise', sg(f.s)) : f.z ? L('One of the best-known series in the collection') : L('One of the most iconic films in the collection'));
    return r.slice(0, 4);
  }

  // ---------- Pages ----------
  const puce = (nom, val, txt, on, type = 'checkbox') => `<label class="puce"><input type="${type}" name="${nom}" value="${esc(val)}"${on ? ' checked' : ''}><span>${esc(txt)}</span></label>`;
  const pages = {
    '': () => {
      const murs = films.filter(TYPES.film).sort((x, y) => (y.n || 0) - (x.n || 0) || y.f - x.f).slice(0, 27);
      const recentsDe = (type) => films.filter((f) => TYPES[type](f) && f.y && (f.d || `${f.y}`) <= jour()).sort((x, y) => (y.d || `${y.y}`).localeCompare(x.d || `${x.y}`) || y.f - x.f).slice(0, 18), recents = recentsDe('film');
      const suite = suitesSagas(18), moi = pourMoi(18), voir = miens('want').sort((x, y) => y.e.m - x.e.m).slice(0, 18).map((x) => x.f);
      vue.innerHTML = `<section class="heros"><div class="mur" aria-hidden="true">${murs.map((f) => affiche(f, 'w185')).join('')}</div>
        <div class="h-in"><h1>${L('What are we watching tonight?')}</h1><p>${nbS ? L('Say what you’re in the mood for. Cinephile picks from {0} films and {1} series.', nb(nbF), nb(nbS)) : L('Say what you’re in the mood for. Cinephile picks from {0} films.', nb(films.length))}</p>
        <form class="h-cherche" role="search"><input type="search" name="q" maxlength="300" enterkeyhint="search" autocomplete="off" aria-label="${L('Title, actor, or describe the story')}" placeholder="${L('Describe it: a thief who enters people’s dreams')}"><button class="btn plein" type="submit">${L('Search')}</button></form>
        <div class="puces">${Object.entries(HUMEURS).map(([k, [t]]) => `<button class="puce-b" type="button" data-humeur="${k}">${t}</button>`).join('')}</div>
        <a class="lien" href="#/pick">${L('Choose by length, era or where it streams')}</a></div></section>
        ${rangee(L('Picked for your taste'), moi, ['#/pick', L('Pick for me')])}${rangee(L('Next in your franchises'), suite, ['#/library/franchises', L('See progress')])}${rangee(L('On your watchlist'), voir, ['#/library/watchlist', L('See all')])}
        ${rangee(L('New and recent'), recents, ['#/browse?type=film&sort=new', L('See all')])}${rangee(L('New series'), recentsDe('serie'), ['#/browse?type=serie&sort=new', L('See all')])}
        ${aNotes ? rangee(L('Top rated films'), classer('rated').filter(TYPES.film).slice(0, 18), ['#/rankings', L('Full ranking')]) + rangee(L('Top rated series'), classer('rated').filter(TYPES.serie).slice(0, 18), ['#/rankings/rated?type=serie', L('Full ranking')]) : rangee(L('Most iconic'), classer('iconic').slice(0, 18), ['#/rankings', L('Full ranking')])}
        <section class="rangee"><div class="tete"><h2>${L('Legendary franchises')}</h2><a href="#/franchises">${L('All {0}', sagas.size)}</a></div><div class="grille-s">${[...sagas].sort((x, y) => force(y[1]) - force(x[1])).slice(0, 8).map(carteSaga).join('')}</div></section>`;
      $('.h-cherche').onsubmit = (e) => { e.preventDefault(); const q = e.target.q.value.trim(); if (q) location.hash = '#/browse?q=' + encodeURIComponent(q); };
    },

    browse: (_, q) => {
      const f = { q: q.get('q') || '', genre: q.get('genre') || '', era: q.get('era') || 'any', on: q.get('on') || '', sort: TRIS[q.get('sort')] ? q.get('sort') : 'az', type: TYPES[q.get('type')] ? q.get('type') : 'tout' }; let lettre = /^[A-Z#]$/.test(q.get('l') || '') ? q.get('l') : '';
      vue.innerHTML = `<h1>${L('Browse films and series')}</h1><form class="filtres" role="search"><label class="cherche"><span class="cache">${L('Search')}</span><input type="search" name="q" value="${esc(f.q)}" placeholder="${L('Title, actor, or describe the story')}" maxlength="300" enterkeyhint="search" autocomplete="off"></label>${choixType(f.type)}
        <label><span>${L('Genre')}</span><select name="genre"><option value="">${L('All genres')}</option>${genres.map((g) => `<option value="${esc(g)}"${g === f.genre ? ' selected' : ''}>${esc(gl(g))}</option>`).join('')}</select></label>
        <label><span>${L('Era')}</span><select name="era">${Object.entries(EPOQUES).map(([k, [t]]) => `<option value="${k}"${k === f.era ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        ${aOffres ? `<label><span>${L('Streaming on')}</span><select name="on"><option value="">${L('Anywhere')}</option>${plateformes.map((g) => `<option${g === f.on ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select></label>` : ''}
        <label><span>${L('Sort by')}</span><select name="sort">${Object.entries(TRIS).filter(([k]) => aNotes || !['popular', 'rated'].includes(k)).map(([k, [t]]) => `<option value="${k}"${k === f.sort ? ' selected' : ''}>${t}</option>`).join('')}</select></label></form><div class="lettres" role="group" aria-label="${L('First letter')}"></div><p class="compte-r" role="status"></p><div class="grille"></div>`;
      const form = $('.filtres'), barre = $('.lettres'); let tour = 0; const maj = () => { const moi = ++tour;
        const d = Object.fromEntries(new FormData(form)), mots = norm(d.q).split(' ').filter(Boolean), ph = norm(d.q);
        const garde = (x) => TYPES[d.type](x) && (!d.genre || x.g.includes(d.genre)) && EPOQUES[d.era][1](x) && (!d.on || x.w?.includes(d.on)); let l = classer(d.sort).filter((x) => mots.every((m) => x.cleTout.includes(m)) && garde(x));
        if (ph) l = l.map((x, i) => [x, (x.cle.startsWith(ph) ? 0 : (' ' + x.cle).includes(' ' + ph) ? 1 : 2) * 1e5 + i]).sort((x, y) => x[1] - y[1]).map((x) => x[0]);
        const url = () => { const u = new URLSearchParams(Object.entries(d).filter(([k, v]) => v && v !== 'any' && v !== 'tout' && !(k === 'sort' && v === 'az'))); if (lettre) u.set('l', lettre); history.replaceState(history.state, '', '#/browse' + (u.size ? '?' + u : '')); routeVue = location.hash; };
        // Une phrase, ou un mot introuvable : on cherche dans les histoires.
        if (ph && (Recherche.decrit(d.q) || !l.length)) { lettre = ''; barre.hidden = true; url(); decrire(d.q, l.filter((x) => (' ' + x.cle + ' ').includes(' ' + ph + ' ')), garde, () => moi === tour && form.isConnected); return; }
        { const z = $('.trouvailles'); if (z) { const n = document.createElement('div'); n.className = 'grille'; z.replaceWith(n); } }
        const az = d.sort === 'az', la = new Set(az ? l.map((x) => x.ini) : []); if (!az || !la.has(lettre)) lettre = '';
        barre.hidden = !az || la.size < 2; barre.innerHTML = ['', '#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => `<button type="button" data-lettre="${c}" aria-pressed="${c === lettre}"${c && !la.has(c) ? ' disabled' : ''}${c === '#' ? ` aria-label="${L('Numbers and symbols')}"` : ''}>${c || L('All')}</button>`).join('');
        if (lettre) l = l.filter((x) => x.ini === lettre);
        $('.compte-r').textContent = l.length ? combien(l) : '';
        grille($('.grille'), l, `<div class="vide"><h2>${L('No film matches')}</h2><p>${L('Try fewer filters. If the film isn’t here yet, you can still add it to your library.')}</p><button class="btn plein" type="button" data-ajout="${esc(d.q)}">${L('Add it myself')}</button></div>`, az && !ph && !lettre);
        url();
      };
      let t; form.oninput = (e) => { clearTimeout(t); t = setTimeout(maj, e.target.name === 'q' ? 220 : 0); }; form.onsubmit = (e) => { e.preventDefault(); maj(); document.activeElement.blur(); };
      barre.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; lettre = b.dataset.lettre; const x = barre.scrollLeft; maj(); barre.scrollLeft = x; $(`[data-lettre="${lettre}"]`, barre).focus({ preventScroll: true }); };
      maj(); $('[aria-pressed=true]', barre)?.scrollIntoView({ block: 'nearest', inline: 'center' });
    },

    pick: () => {
      vue.innerHTML = `<h1>${L('Pick for me')}</h1><div class="pick"><form class="criteres">
        <fieldset><legend>${L('I want to watch')}</legend><div class="puces">${[['film', L('A film')], ['serie', L('A series')], ['tout', L('Either one')]].map(([k, t]) => puce('type', k, t, choix.type === k, 'radio')).join('')}</div></fieldset>
        <fieldset><legend>${L('I’m in the mood for')}</legend><div class="puces">${Object.entries(HUMEURS).map(([k, [t]]) => puce('h', k, t, choix.h.includes(k))).join('')}</div></fieldset>
        <fieldset class="temps"><legend>${L('Time I have')}</legend><div class="puces">${Object.entries(DUREES).map(([k, [t]]) => puce('dur', k, t, choix.dur === k, 'radio')).join('')}</div></fieldset>
        <fieldset><legend>${L('Era')}</legend><div class="puces">${Object.entries(EPOQUES).map(([k, [t]]) => puce('ep', k, t, choix.ep === k, 'radio')).join('')}</div></fieldset>
        ${aOffres ? `<fieldset><legend>${L('Where I can watch (Canada)')}</legend><div class="puces">${plateformes.map((w) => puce('ou', w, w, choix.ou.includes(w))).join('')}</div></fieldset>` : ''}
        <fieldset><legend>${L('Choose from')}</legend><div class="puces">${puce('src', 'all', L('Everything'), choix.src !== 'want', 'radio')}${puce('src', 'want', L('My watchlist'), choix.src === 'want', 'radio')}${puce('vus', '1', L('Include what I’ve watched'), choix.vus)}</div></fieldset>
        <button class="btn plein grand" type="submit">${L('Pick for me')}</button><p class="compte-r" role="status"></p></form><div class="resultat" aria-live="polite"></div></div>`;
      const form = $('.criteres'), compter = () => { const n = candidats().length; $('.compte-r', form).textContent = n ? L(n === 1 ? '{0} title matches' : '{0} titles match', nb(n)) : L('Nothing matches. Loosen a choice or two.'); $('.temps', form).hidden = choix.type === 'serie'; };
      form.onchange = () => { const d = new FormData(form); Object.assign(choix, { type: d.get('type'), h: d.getAll('h'), dur: d.get('dur'), ep: d.get('ep'), ou: d.getAll('ou'), src: d.get('src'), vus: d.has('vus') }); garderChoix(); montres = []; compter(); };
      form.onsubmit = (e) => { e.preventDefault(); billet(true); }; compter(); billet(false);
    },

    rankings: (sous, q) => {
      const t = ['rated', 'popular', 'iconic', 'franchises', 'mine'].includes(sous) ? sous : aNotes ? 'rated' : 'iconic', g = q.get('genre') || '', era = EPOQUES[q.get('era')] ? q.get('era') : 'any', type = TYPES[q.get('type')] ? q.get('type') : t === 'mine' ? 'tout' : 'film', suiteT = type === 'serie' ? '?type=serie' : '';
      const onglets = [...(aNotes ? [['rated', L('Top rated')], ['popular', L('Trending')]] : []), ['iconic', L('Most iconic')], ['franchises', L('Franchises')], ['mine', L('My ranking')]];
      const EXP = { rated: L('Public rating weighted by number of votes, so a handful of fans can’t crown a film alone.'), popular: L('What people are looking up right now.'), iconic: L('Ranked by how many languages of Wikipedia have an article about the film.'), franchises: aNotes ? L('Average public rating across all films of the franchise.') : L('Ranked by the fame of their films.'), mine: L('Your films, from favourite to least favourite.') };
      vue.innerHTML = `<h1>${L('Rankings')}</h1><nav class="onglets" aria-label="${L('Rankings')}">${onglets.map(([k, n]) => `<a href="#/rankings/${k}${k === 'franchises' ? '' : suiteT}"${k === t ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav><p class="exp">${EXP[t]}</p>
        ${t === 'franchises' ? '' : `<form class="filtres">${choixType(type, t === 'mine')}<label><span>${L('Genre')}</span><select name="genre"><option value="">${L('All genres')}</option>${genres.map((x) => `<option value="${esc(x)}"${x === g ? ' selected' : ''}>${esc(gl(x))}</option>`).join('')}</select></label><label><span>${L('Era')}</span><select name="era">${Object.entries(EPOQUES).map(([k, [n]]) => `<option value="${k}"${k === era ? ' selected' : ''}>${n}</option>`).join('')}</select></label></form>`}<div class="classement"></div>`;
      const boiteC = $('.classement');
      if (t === 'franchises') { boiteC.innerHTML = `<ol class="liste">${[...sagas].filter(([, l]) => l.length > 1).sort((x, y) => force(y[1]) - force(x[1])).slice(0, 100).map(([n, l], i) => `<li><a href="#/franchise/${encodeURIComponent(n)}"><span class="no">${i + 1}</span>${affiche(l[0], 'w92')}<span class="l-t"><b>${esc(sg(n))}</b><small>${pl(l.length, 'film')} · ${l[0].y}–${l[l.length - 1].y}</small></span>${aNotes ? `<b class="pub">${n1(moySaga(l))}</b>` : ''}</a></li>`).join('')}</ol>`; return; }
      const maj = () => {
        const d = Object.fromEntries(new FormData($('.filtres')));
        const src = t === 'mine' ? miens('seen').filter((x) => x.e.r).sort((x, y) => y.e.r - x.e.r || (y.e.d || '').localeCompare(x.e.d || '')).map((x) => x.f) : classer(t);
        const l = src.filter((f) => TYPES[d.type](f) && (!d.genre || f.g.includes(d.genre)) && EPOQUES[d.era][1](f)).slice(0, 250);
        boiteC.innerHTML = l.length ? `<ol class="liste">${l.map((f, i) => { const e = Biblio.lire(f.id); return `<li><a href="#/film/${esc(f.id)}"><span class="no">${i + 1}</span>${affiche(f, 'w92')}<span class="l-t"><b>${esc(f.t)}</b><small>${[annees(f), f.dir?.[0], f.z ? f.ns && pl(f.ns, 'season') : duree(f.r)].filter(Boolean).map(esc).join(' · ')}</small></span>${e?.r ? etoiles(e.r) : ''}${f.v ? `<b class="pub" title="${L('{0} votes', nb(f.n))}">${n1(f.v)}</b>` : ''}</a></li>`; }).join('')}</ol>`
          : t === 'mine' ? `<div class="vide"><h2>${L('Your ranking starts with one rating')}</h2><p>${L('Open any film you’ve watched and give it stars.')}</p><a class="btn plein" href="#/browse">${L('Find a film')}</a></div>` : `<div class="vide"><h2>${L('No film matches')}</h2><p>${L('Try another genre or era.')}</p></div>`;
        const u = new URLSearchParams(Object.entries(d).filter(([k, v]) => v && v !== 'any' && !(k === 'type' && v === (t === 'mine' ? 'tout' : 'film')))); history.replaceState(history.state, '', `#/rankings/${t}` + (u.size ? '?' + u : '')); routeVue = location.hash;
      };
      $('.filtres').onchange = maj; maj();
    },

    franchises: () => { vue.innerHTML = `<h1>${L('Franchises')}</h1><p class="exp">${L('{0} franchises, with your progress in each.', sagas.size)}</p><div class="grille-s">${ranger([...sagas], (x) => sg(x[0])).map(carteSaga).join('')}</div>`; },
    franchise: (n) => {
      const l = sagas.get(n); if (!l) return introuvable();
      const vus = l.filter((f) => Biblio.lire(f.id)?.s === 'seen').length;
      vue.innerHTML = `<p class="retour"><a href="#/franchises">${L('All franchises')}</a></p><h1>${esc(sg(n))}</h1><p class="exp">${L('{0} films, {1} to {2}. You’ve watched {3}.', l.length, l[0].y, l[l.length - 1].y, vus)}</p>${barreProg(vus, l.length)}<div class="grille">${l.map((f) => carte(f)).join('')}</div>`;
    },

    library: (sous) => {
      const t = ['watchlist', 'franchises', 'stats'].includes(sous) ? sous : 'watched', vus = miens('seen'), voir = miens('want');
      vue.innerHTML = `<div class="tete"><h1>${L('My library')}</h1><div class="actions"><button class="btn" type="button" data-ajout="">${L('Add a film or series')}</button><button class="btn" type="button" data-outils>${L('Import or back up')}</button></div></div>
        ${Biblio.compte ? '' : `<p class="avis-c">${L('Your library is saved on this device only.')} <button type="button" data-connexion>${L('Sign in to find it everywhere')}</button></p>`}
        <nav class="onglets" aria-label="${L('Library')}">${[['watched', `${L('Watched')} (${vus.length})`], ['watchlist', `${L('Watchlist')} (${voir.length})`], ['franchises', L('Franchises')], ['stats', L('Stats')]].map(([k, n]) => `<a href="#/library/${k}"${k === t ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav><div class="contenu"></div>`;
      const c = $('.contenu');
      if (t === 'watched') {
        if (!vus.length) { c.innerHTML = `<div class="vide"><h2>${L('Nothing watched yet')}</h2><p>${L('Mark films as watched and rate them. Three ratings are enough for Cinephile to start learning your taste.')}</p><a class="btn plein" href="#/browse">${L('Find films I’ve seen')}</a></div>`; return; }
        c.innerHTML = `<form class="filtres"><label class="cherche"><span class="cache">${L('Search my films')}</span><input type="search" name="q" placeholder="${L('Search my films')}"></label><label><span>${L('Sort by')}</span><select name="s"><option value="d">${L('Date watched')}</option><option value="r">${L('My rating')}</option><option value="t">${L('Title')}</option><option value="y">${L('Release year')}</option></select></label>${vus.some((x) => x.f.z) ? choixType('tout') : ''}</form><div class="grille"></div>`;
        const form = $('.filtres'), maj = () => { const d = Object.fromEntries(new FormData(form)), m = norm(d.q); const T = { d: (x, y) => (y.e.d || '').localeCompare(x.e.d || '') || y.e.m - x.e.m, r: (x, y) => (y.e.r || 0) - (x.e.r || 0), t: (x, y) => ordre.compare(sansArticle(x.f.t), sansArticle(y.f.t)), y: (x, y) => (y.f.y || 0) - (x.f.y || 0) };
          grille($('.grille'), vus.filter((x) => TYPES[d.type || 'tout'](x.f)).filter((x) => !m || (x.f.cleTout || norm(x.f.t)).includes(m) || norm(x.e.n).includes(m)).sort(T[d.s]).map((x) => x.f), `<div class="vide"><h2>${L('No film of yours matches')}</h2></div>`); };
        form.oninput = maj; form.onsubmit = (e) => e.preventDefault(); maj();
      } else if (t === 'watchlist') {
        if (voir.length) c.innerHTML = `<p class="exp"><a class="btn plein" href="#/pick" data-voir>${L('Pick one for tonight')}</a></p><div class="grille"></div>`;
        grille($('.grille') || c, voir.sort((x, y) => y.e.m - x.e.m).map((x) => x.f), `<div class="vide"><h2>${L('Your watchlist is empty')}</h2><p>${L('Use the bookmark on any poster to save a film for later.')}</p><a class="btn plein" href="#/browse">${L('Browse films')}</a></div>`);
      } else if (t === 'franchises') {
        const l = [...sagas].map(([n, s]) => [n, s, s.filter((f) => Biblio.lire(f.id)?.s === 'seen').length]).filter((x) => x[2]).sort((x, y) => (x[2] === x[1].length) - (y[2] === y[1].length) || y[2] / y[1].length - x[2] / x[1].length);
        c.innerHTML = l.length ? `<div class="progres">${l.map(([n, s, v]) => { const p = s.find((f) => Biblio.lire(f.id)?.s !== 'seen' && (f.d || `${f.y}`) <= jour()); return `<section><div><h2><a href="#/franchise/${encodeURIComponent(n)}">${esc(sg(n))}</a></h2><p>${L('{0} of {1} watched', v, s.length)}${v === s.length ? ' · ' + L('complete') : ''}</p>${barreProg(v, s.length)}</div>${p ? `<a class="suivant" href="#/film/${p.id}">${affiche(p, 'w92')}<span><small>${L('Next up')}</small><b>${esc(p.t)}</b></span></a>` : ''}</section>`; }).join('')}</div>` : `<div class="vide"><h2>${L('No franchise started')}</h2><p>${L('Mark a Star Wars, a Bond or a Harry Potter as watched and your progress shows up here.')}</p><a class="btn plein" href="#/franchises">${L('See franchises')}</a></div>`;
      } else stats(c, vus);
    },
  };
  const introuvable = () => { vue.innerHTML = `<div class="vide"><h1>${L('This page isn’t in the programme')}</h1><p>${L('The link may be out of date.')}</p><a class="btn plein" href="#/">${L('Back to home')}</a></div>`; };

  const TRIS = { popular: [L('Popularity'), (f) => f.pop || 0], rated: [L('Public rating'), (f) => f.pond], iconic: [L('Most iconic'), (f) => f.f], new: [L('Newest'), (f) => Number((f.d || `${f.y}-01-01`).replace(/-/g, ''))], old: [L('Oldest'), (f) => -Number((f.d || `${f.y}-01-01`).replace(/-/g, ''))], az: [L('Title, A to Z'), null] };
  let parTitre; const classer = (k) => { if (k === 'az') return parTitre ??= ranger(films, (f) => f.t); const [, v] = TRIS[k] || TRIS.iconic; const l = k === 'rated' ? films.filter((f) => f.v) : k === 'iconic' ? films.filter((f) => f.f) : [...films]; return l.sort((x, y) => v(y) - v(x)); };
  const moySaga = (l) => { const n = l.filter((f) => f.v); return n.length ? n.reduce((s, f) => s + f.v, 0) / n.length : 0; };
  const force = (l) => (aNotes ? moySaga(l) : l.reduce((s, f) => s + f.f, 0) / l.length + Math.min(l.length, 10) * 3);
  const barreProg = (v, n) => `<div class="prog" role="img" aria-label="${L('{0} of {1} watched', v, n)}"><i style="width:${(v / n) * 100}%"></i></div>`;
  const carteSaga = ([n, l]) => { const v = l.filter((f) => Biblio.lire(f.id)?.s === 'seen').length; const m = [...l].sort((x, y) => y.f - x.f).slice(0, 3); return `<a class="saga" href="#/franchise/${encodeURIComponent(n)}"><span class="eventail">${m.map((f) => affiche(f, 'w185')).join('')}</span><b>${esc(sg(n))}</b><small>${v ? L('{0} of {1} watched', v, l.length) : pl(l.length, 'film')}</small>${v ? barreProg(v, l.length) : ''}</a>`; };
  function suitesSagas(n) { const o = []; for (const l of sagas.values()) { const d = l.map((f) => Biblio.lire(f.id)).filter((e) => e?.s === 'seen'); if (!d.length || d.length === l.length) continue; const p = l.find((f) => Biblio.lire(f.id)?.s !== 'seen' && (f.d || `${f.y}`) <= jour()); if (p) o.push([p, Math.max(...d.map((e) => e.m))]); } return o.sort((x, y) => y[1] - x[1]).slice(0, n).map((x) => x[0]); }

  // Grille par tranches de 60 : rapide même avec des milliers de films.
  function grille(el, liste, vide, parLettre) {
    el.classList.toggle('grille', !!liste.length); if (!liste.length) { el.innerHTML = vide; return; }
    let i = 0, derniere; const titre = (f) => (parLettre && f.ini !== derniere ? `<h2 class="lettre">${derniere = f.ini}</h2>` : ''); el.innerHTML = ''; const plus = document.createElement('button'); plus.className = 'btn plus'; plus.type = 'button'; plus.textContent = L('Show more');
    const suite = () => { plus.remove(); el.insertAdjacentHTML('beforeend', liste.slice(i, i += 60).map((f) => titre(f) + carte(f)).join('')); if (i < liste.length) { el.append(plus); obs.observe(plus); } };
    const obs = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) suite(); }, { rootMargin: '600px' }); plus.onclick = suite; suite();
  }

  function billet(nouveau) {
    const z = $('.resultat'); if (!nouveau) { z.innerHTML = `<div class="billet creux"><p>${L('Your ticket for tonight will be printed here.')}</p></div>`; return; }
    const { pris, total } = tirer(); const f = pris[0];
    if (!f) { z.innerHTML = `<div class="vide"><h2>${L('No film matches')}</h2><p>${L('Loosen a choice or two and try again.')}</p></div>`; return; }
    const e = Biblio.lire(f.id);
    z.innerHTML = `<article class="billet"><a href="#/film/${f.id}" tabindex="-1" aria-hidden="true">${affiche(f, 'w500')}</a><div class="b-c"><p class="b-h">${f.z ? L('Tonight’s series') : L('Tonight’s film')}</p><h2><a href="#/film/${f.id}">${esc(f.t)}</a></h2><p class="b-m">${[annees(f), f.z ? f.ns && pl(f.ns, 'season') : duree(f.r), f.g.slice(0, 3).map(gl).join(', ')].filter(Boolean).map(esc).join(' · ')}</p>
      <ul>${raisons(f).map((r) => `<li>${esc(r)}</li>`).join('')}</ul><div class="actions"><button class="btn plein" type="button" data-encore>${L('Pick another')}</button><button class="btn" type="button" data-signet="${f.id}" aria-pressed="${e?.s === 'want'}"${e?.s === 'seen' ? ' hidden' : ''}>${e?.s === 'want' ? L('On your watchlist') : L('Save for later')}</button></div></div><span class="talon" aria-hidden="true">${L('Admit one')}</span></article>
      ${pris.length > 1 ? `<h3>${L('Or maybe')}</h3><div class="grille autres">${pris.slice(1).map((x) => carte(x)).join('')}</div>` : ''}`;
    $('[data-encore]', z).hidden = total < 2;
    if (innerWidth < 900) z.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  function stats(c, vus) {
    if (!vus.length) { c.innerHTML = `<div class="vide"><h2>${L('No stats yet')}</h2><p>${L('They build up as you mark films as watched.')}</p></div>`; return; }
    const minutes = vus.reduce((s, x) => s + (x.f.r || 0) * (x.f.z ? x.f.ne || 1 : 1), 0), notees = vus.filter((x) => x.e.r), moy = notees.reduce((s, x) => s + x.e.r, 0) / (notees.length || 1);
    const compter = (cle) => { const o = {}; for (const x of vus) for (const k of cle(x.f)) if (k) o[k] = (o[k] || 0) + 1; return Object.entries(o); };
    const barres = (titre, l) => { const m = Math.max(...l.map((x) => x[1]), 1); return l.length ? `<section class="graphe"><h2>${titre}</h2><dl>${l.map(([k, n]) => `<div><dt>${esc(k)}</dt><dd><i style="width:${(n / m) * 100}%"></i><span>${n}</span></dd></div>`).join('')}</dl></section>` : ''; };
    const haut = (cle, n) => compter(cle).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, n), an = String(new Date().getFullYear());
    c.innerHTML = `<dl class="chiffres"><div><dt>${L('Films watched')}</dt><dd>${nb(vus.filter((x) => !x.f.z).length)}</dd></div><div><dt>${L('Series watched')}</dt><dd>${nb(vus.filter((x) => x.f.z).length)}</dd></div><div><dt>${L('Hours in front of the screen')}</dt><dd>${nb(Math.round(minutes / 60))}</dd></div><div><dt>${L('Average rating')}</dt><dd>${notees.length ? n1(moy) : '–'}</dd></div><div><dt>${L('Watched in {0}', an)}</dt><dd>${vus.filter((x) => x.e.d?.startsWith(an)).length}</dd></div></dl>
      <div class="graphes">${notees.length ? barres(L('My ratings'), [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map((r) => [`${nb(r)} ★`, notees.filter((x) => x.e.r === r).length])) : ''}${barres(L('Genres'), haut((f) => f.g.map(gl), 8))}${barres(L('Decades'), compter((f) => [f.y && FR ? `Années ${deca(f)}` : VN ? `Thập niên ${deca(f)}` : `${deca(f)}s`]).sort((x, y) => y[0].localeCompare(x[0])))}${barres(L('Directors'), haut((f) => f.dir || [], 8))}</div>`;
  }

  // ---------- Recherche par description ----------
  // Les index (environ 1 Mo) ne sont chargés que si l'on décrit un film. Voir recherche.js.
  const index = {}, attendus = {};
  const chargerIndex = (n) => (attendus[n] ??= fetch(`recherche/${n}.json`, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((j) => { if (j.n === films.length) index[n] = j; }).catch(() => { delete attendus[n]; }));
  // Titre mal tapé (« incepton ») : chaque mot doit être à une lettre près d'un mot du titre.
  const voisin = (a, b) => { if (a === b) return true; if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; let x = a.slice(i), y = b.slice(i); return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2)); };
  const presque = (q) => { const m = norm(q).split(' '); return m.length > 4 ? [] : films.filter((f) => { const t = f.cleTout.split(' '); return m.every((x) => t.some((y) => voisin(x, y))); }).sort((x, y) => (y.n || 0) - (x.n || 0)).slice(0, 12); };
  async function decrire(q, exacts, garde, actuel) {
    const g = $('.grille, .trouvailles'), c = $('.compte-r'), langues = [...new Set(['cles', 'en', LG, Recherche.langueDe(q, LG)].filter(Boolean))];
    if (langues.some((n) => !index[n])) { c.textContent = L('Looking through the stories…'); await Promise.all(langues.map(chargerIndex)); if (!actuel()) return; }
    const flous = exacts.length ? [] : presque(q).filter(garde), deja = new Set([...exacts, ...flous]);
    let r = index.en ? Recherche.chercher(q, LG, index, films).filter(([n]) => garde(films[n]) && !deja.has(films[n])) : [];
    if (r.length) { const haut = r[0][1]; r = r.filter((x) => x[1] >= haut * 0.3).slice(0, 48); } const l = r.map((x) => films[x[0]]);
    // Un mot seul corrigé (« incepton ») : inutile d'ajouter des films au hasard.
    const haut = flous.length && !Recherche.decrit(q) ? [] : l.slice(0, 6), reste = haut.length ? l.slice(6) : [], total = deja.size + haut.length + reste.length;
    c.textContent = '';
    const bloc = (t, x) => (x.length ? `<section><h2>${t}</h2><div class="grille">${x.slice(0, 60).map((f) => carte(f)).join('')}</div></section>` : '');
    const z = document.createElement('div'); z.className = total ? 'trouvailles' : 'grille';
    z.innerHTML = total ? `${bloc(L('Matching titles'), exacts)}${bloc(L('Did you mean…'), flous)}${haut.length ? `<section><h2>${L('Closest to your description')}</h2><ol class="proches">${haut.map((f) => `<li><a href="#/film/${f.id}">${affiche(f, 'w185')}<span><b>${esc(f.t)}</b><small>${[annees(f), f.z && L('Series (one)'), f.g.slice(0, 3).map(gl).join(', '), f.v && `${n1(f.v)} / 10`].filter(Boolean).map(esc).join(' · ')}</small><span class="extrait" data-extrait="${f.id}"></span></span></a></li>`).join('')}</ol><p class="exp">${L('Add a detail: a place, a job, an object, an actor or a decade.')}</p></section>` : ''}${bloc(L('Other possibilities'), reste)}`
      : `<div class="vide"><h2>${L('No film matches')}</h2><p>${L('Add a detail: a place, a job, an object, an actor or a decade.')}</p><button class="btn plein" type="button" data-ajout="${esc(q)}">${L('Add it myself')}</button></div>`;
    g.replaceWith(z); if (!total) z.classList.remove('grille'), z.classList.add('trouvailles');
    for (const f of haut) Promise.resolve(f.complet || completer(f)).then(() => { const n = $(`[data-extrait="${f.id}"]`, z); if (n) n.textContent = f.ov || ''; });
  }

  // ---------- Fiche d'un film ----------
  // Résumé, bande-annonce, location… : gardés hors de l'index, chargés à l'ouverture (un petit fichier pour une cinquantaine de films).
  const lots = {};
  async function completer(f) {
    const n = f.id % (data.lots || 1), l = await (lots[n] ??= fetch(`fiches/${I18N.langue}/${n}.json`, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw 0; return r.json(); }).catch(() => { delete lots[n]; return null; }));
    if (!l) return; f.complet = true; Object.assign(f, l[f.id]); if (f.wr) f.wr = [...new Set(f.wr.map(service))];
    if (fiche.dataset.id !== String(f.id) || !fiche.open) return;
    const actif = document.activeElement; if (actif?.closest?.('.mon-avis')) return; // ne coupe pas une saisie en cours
    const y = fiche.scrollTop, titre = actif?.matches?.('#fiche h1'); dessinerFiche(f.id); fiche.scrollTop = y; if (titre) $('h1', fiche).focus({ preventScroll: true });
  }
  function dessinerFiche(id) {
    const f = filmDe(id); if (!f) return false; if (!f.perso && !f.complet) completer(f);
    const e = Biblio.lire(f.id), l = f.s && sagas.get(f.s), proches = f.perso ? [] : films.filter((x) => x !== f && x.s !== f.s || (x !== f && !f.s)).map((x) => [x, x.g.filter((g) => f.g.includes(g)).length + 2 * (x.dir || []).filter((d) => f.dir?.includes(d)).length + 0.7 * (x.cast || []).filter((d) => f.cast?.includes(d)).length - Math.abs(x.y - f.y) / 40 + qualite(x) + (!x.z === !f.z ? 1.5 : 0)]).sort((x, y) => y[1] - x[1]).slice(0, 8).map((x) => x[0]);
    const noms = (n) => n.map((x) => `<a href="#/browse?q=${encodeURIComponent(x)}">${esc(x)}</a>`).join(', ');
    fiche.innerHTML = `<button class="fermer" type="button" aria-label="${L('Close')}">×</button>${f.b ? `<div class="fond" style="background-image:url('${esc(img(f.b, 'w1280'))}')"></div>` : ''}
      <div class="f-h">${affiche(f, 'w500')}<div><h1 tabindex="-1">${esc(f.t)}</h1><p class="b-m">${[f.z && L('Series (one)'), annees(f), f.z ? [f.ns && pl(f.ns, 'season'), f.ne && pl(f.ne, 'episode')].filter(Boolean).join(', ') : duree(f.r), f.z && f.r && L('{0} per episode', duree(f.r)), f.g.map(gl).join(', ')].filter(Boolean).map(esc).join(' · ')}</p>${f.tag ? `<p class="slogan">${esc(f.tag)}</p>` : ''}
        ${f.v ? `<p class="note-p"><b class="pub">${n1(f.v)}</b> ${L('public rating out of 10, from {0} votes', nb(f.n))}</p>` : ''}
        <div class="actions"><button class="btn${e?.s === 'seen' ? ' actif' : ' plein'}" type="button" data-vu>${e?.s === 'seen' ? L('Watched') : L('I’ve watched it')}</button>${e?.s === 'seen' ? '' : `<button class="btn${e ? ' actif' : ''}" type="button" data-signet="${esc(f.id)}" aria-pressed="${!!e}">${e ? L('On your watchlist') : L('Add to watchlist')}</button>`}${/^[\w-]{6,20}$/.test(f.tr || '') ? `<a class="btn" href="https://www.youtube.com/watch?v=${f.tr}" target="_blank" rel="noopener">${L('Watch trailer')}</a>` : ''}</div></div></div>
      <div class="f-c">${e?.s === 'seen' ? `<form class="mon-avis"><fieldset class="notes"><legend>${L('My rating')}</legend><div class="choix-et">${Array.from({ length: 10 }, (_, i) => { const r = (i + 1) / 2; return `<label class="${i % 2 ? 'd' : 'g'}"><input type="radio" name="r" value="${r}"${e.r === r ? ' checked' : ''}><span class="cache">${L('{0} stars', nb(r))}</span></label>`; }).join('')}</div><output>${e.r ? `${nb(e.r)} / 5` : L('Not rated')}</output></fieldset>
        <label>${L('Watched on')}<input type="date" name="d" value="${e.d || ''}" max="${jour()}"></label><label class="large">${L('My thoughts')}<textarea name="n" rows="3" maxlength="1000" placeholder="${L('What stayed with you?')}">${esc(e.n || '')}</textarea></label><button class="lien" type="button" data-retirer>${L('Remove from my library')}</button></form>` : ''}
      ${f.ov ? `<p class="resume">${esc(f.ov)}</p>` : f.complet || f.perso ? '' : '<p class="resume attend" aria-hidden="true"></p>'}
      <dl class="infos">${f.dir?.length ? `<div><dt>${f.z ? L('Created by') : L(f.dir.length > 1 ? 'Directors' : 'Director')}</dt><dd>${noms(f.dir)}</dd></div>` : ''}${f.cast?.length ? `<div><dt>${L('Cast')}</dt><dd>${noms(f.cast)}</dd></div>` : ''}
        ${data.source === 'tmdb' && !f.perso ? `<div><dt>${L('Where to watch in Canada')}</dt><dd>${f.w?.length ? `${L('Stream:')} ${f.w.map(esc).join(', ')}` : L('Not streaming right now')}${f.wr?.length ? `<br>${L('Rent or buy:')} ${f.wr.map(esc).join(', ')}` : ''}${/^https:\/\/www\.themoviedb\.org\//.test(f.wl || '') ? `<br><a href="${esc(f.wl)}" target="_blank" rel="noopener">${L('See offers')}</a>` : ''}</dd></div>` : ''}
        ${/^tt\d+$/.test(f.i || '') ? `<div><dt>${L('More')}</dt><dd><a href="https://www.imdb.com/title/${f.i}/" target="_blank" rel="noopener">${L('IMDb page')}</a></dd></div>` : ''}</dl>
      ${l ? `<section class="rangee"><div class="tete"><h2>${esc(sg(f.s))}</h2><a href="#/franchise/${encodeURIComponent(f.s)}">${L('{0} of {1} watched', l.filter((x) => Biblio.lire(x.id)?.s === 'seen').length, l.length)}</a></div><div class="rail">${l.map((x) => carte(x)).join('')}</div></section>` : ''}
      ${proches.length ? `<section class="rangee"><h2>${L('If you like this one')}</h2><div class="rail">${proches.map((x) => carte(x)).join('')}</div></section>` : ''}</div>`;
    fiche.dataset.id = f.id; fiche.setAttribute('aria-label', f.t); majEtoiles(); return true;
  }
  const majEtoiles = (r) => { const z = $('.choix-et', fiche); if (z) z.style.setProperty('--r', r ?? (Number($('input:checked', z)?.value) || 0)); };
  fiche.addEventListener('pointerover', (e) => { const i = $('input', e.target.closest?.('.choix-et label') || document.createElement('i')); if (i && e.pointerType === 'mouse') majEtoiles(i.value); });
  fiche.addEventListener('pointerout', (e) => { if (e.target.closest?.('.choix-et')) majEtoiles(); });
  // Les champs s'enregistrent sans redessiner la fiche, pour ne pas perdre le curseur.
  const enregistrer = () => { const fo = $('.mon-avis', fiche); if (!fo) return; const d = new FormData(fo), r = Number(d.get('r')) || undefined; calme = true; Biblio.poser(fiche.dataset.id, { s: 'seen', r, d: d.get('d'), n: d.get('n') }); calme = false; $('output', fo).textContent = r ? `${nb(r)} / 5` : L('Not rated'); majEtoiles(); vueSale = true; };
  let calme = false, vueSale = false, tSaisie = 0;
  fiche.addEventListener('input', (e) => { clearTimeout(tSaisie); if (e.target.name === 'n') tSaisie = setTimeout(enregistrer, 500); else enregistrer(); });
  fiche.addEventListener('change', (e) => { if (e.target.name === 'n') { clearTimeout(tSaisie); enregistrer(); } });

  function signet(id) { const e = Biblio.lire(id), f = filmDe(id); if (!f || e?.s === 'seen') return; if (e) { Biblio.retirer(id); dire(L('Removed {0} from your watchlist', f.t)); } else { Biblio.poser(id, { s: 'want' }); dire(L('Added {0} to your watchlist', f.t)); } }
  let tDire; const dire = (t) => { const z = $('#annonce'); z.textContent = t; z.classList.add('la'); clearTimeout(tDire); tDire = setTimeout(() => z.classList.remove('la'), 3200); };

  // ---------- Boîtes : compte, ajout, import ----------
  const ouvrir = (titre, html) => { boite.innerHTML = `<button class="fermer" type="button" aria-label="${L('Close')}">×</button><h2>${titre}</h2>${html}`; boite.setAttribute('aria-label', titre); if (!boite.open) boite.showModal(); };
  const ERR = { name: L('Usernames are 3 to 20 characters: letters without accents, digits, and _ . -'), code: L('The code needs 6 to 32 characters.'), taken: L('That username is taken. Try another one.'), nouser: L('No account has that username. Check the spelling, or create one.'), bad: L('That code doesn’t match. After 5 tries the account locks for 10 minutes.'), locked: L('Too many tries. Wait 10 minutes, then try again.'), net: L('The server can’t be reached. Check your connection and try again.'), setup: L('Accounts aren’t open yet. Your library is still saved on this device.'), auth: L('Your session ended. Sign in again.'), big: L('Your library is too large to save online.') };
  function boiteCompte(mode = 'login') {
    if (Biblio.compte) {
      const e = Biblio.etat; ouvrir(L('My account'), `<p>${L('Signed in as')} <b>${esc(Biblio.compte)}</b>.</p><p class="sauv">${e ? esc(ERR[e] || ERR.net) + ' ' + L('Your changes are kept on this device meanwhile.') : Biblio.enAttente ? L('Saving…') : L('Everything is saved online.')}</p><div class="actions"><button class="btn plein" type="button" data-quitter>${L('Sign out')}</button></div><p class="petit">${L('Signing out removes your library from this device. It stays safe in your account.')}</p>
        <details><summary>${L('Delete my account')}</summary><form class="colonne" data-supprimer><p>${L('This erases your account and your online library for good. Films stay on this device.')}</p><label>${L('Secret code')}<input type="password" name="c" autocomplete="current-password" required></label><button class="btn danger" type="submit">${L('Delete my account')}</button><p class="err" role="alert"></p></form></details>`); return;
    }
    const neuf = mode === 'new';
    ouvrir(L(neuf ? 'Create your account' : 'Sign in'), `<form class="colonne" data-compte="${mode}"><p>${L(neuf ? 'A username and a secret code. No email needed.' : 'Find your library on any device.')}</p><label>${L('Username')}<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required></label>
      <label>${L('Secret code')}<input name="password" type="password" autocomplete="${neuf ? 'new-password' : 'current-password'}" minlength="${neuf ? 6 : 1}" maxlength="32" required></label>${neuf ? `<p class="petit">${L('At least 6 characters. Write it down: it can’t be recovered if you lose it.')}</p>` : ''}
      <label class="ligne"><input type="checkbox" data-montrer> ${L('Show code')}</label><p class="err" role="alert"></p><button class="btn plein grand" type="submit">${L(neuf ? 'Create account' : 'Sign in')}</button></form><p class="bascule">${L(neuf ? 'Already have an account?' : 'New here?')} <button class="lien" type="button" data-mode="${neuf ? 'login' : 'new'}">${L(neuf ? 'Sign in' : 'Create an account')}</button></p>`);
    $('input', boite).focus();
  }
  function boiteAjout(titre = '') { ouvrir(L('Add a film or series'), `<form class="colonne" data-nouveau><p>${L('For titles that aren’t in the collection yet.')}</p><label>${L('Title')}<input name="t" value="${esc(titre)}" maxlength="120" required></label><label>${L('Year')}<input name="y" type="number" min="1880" max="2100" inputmode="numeric"></label><label class="case"><input type="checkbox" name="z" value="1"> ${L('It’s a series')}</label><p class="err" role="alert"></p><button class="btn plein grand" type="submit">${L('Add as watched')}</button></form>`); }
  function boiteOutils() { ouvrir(L('Import or back up'), `<section class="outil"><h3>${L('Bring films from Preciosa')}</h3><p>${L('In Preciosa, open the profile menu and save a backup file. Then choose it here: your films, series, ratings, dates and notes come along. Scores out of 10 become stars out of 5.')}</p></section><section class="outil"><h3>${L('Restore a Cinephile backup')}</h3><p>${L('Use the same button with a file saved from here.')}</p></section><label class="btn plein fichier">${L('Choose a file')}<input type="file" accept=".json,application/json"></label><p class="err" role="alert"></p><section class="outil"><h3>${L('Back up my library')}</h3><button class="btn" type="button" data-exporter>${L('Save a file')}</button></section>`); }

  let importe = null;
  async function importer(fichier) {
    const err = $('.err', boite); let j; err.textContent = L('Reading…');
    try { j = JSON.parse(await fichier.text()); } catch { err.textContent = L('This file can’t be read. Choose the .json backup file.'); return; }
    if (j?.app === 'cinephile' && j.films) { importe = Object.entries(j.films).filter(([k]) => /^(\d{1,9}|x[a-z0-9]{4,20})$/.test(k)).filter(([k, e]) => e && !(Biblio.lire(k)?.m >= e.m)); ouvrir(L('Restore backup'), `<p>${importe.length ? L('{0} to add or update.', pl(importe.length, 'title')) : L('Your library already has everything in this file.')}</p>${importe.length ? `<button class="btn plein grand" type="button" data-importer>${L('Restore')}</button>` : ''}`); return; }
    if (j?.app !== 'preciosa' || !Array.isArray(j.duLieu?.phim)) { err.textContent = L('This isn’t a Preciosa or Cinephile backup.'); return; }
    const titres = new Map(); for (const f of films) for (const t of [f.t, ...(f.alt || [])]) { const k = norm(t); if (!titres.has(k)) titres.set(k, []); titres.get(k).push(f); }
    const trouves = [], ajoutes = [], deja = []; const pris = new Set(Biblio.tout().filter((e) => e.t).map((e) => norm(e.t) + (e.y || '')));
    for (const x of j.duLieu.phim) {
      if (!x.ten) continue; const z = x.loai === 'series' ? 1 : undefined, an = Number(x.nam) || 0;
      const c = (titres.get(norm(x.ten)) || []).filter((f) => !f.z === !z && (!an || Math.abs(f.y - an) <= 1 || (z && an >= f.y && an <= (f.yf || 9999)))).sort((p, q) => (q.n || 0) - (p.n || 0))[0];
      const e = { s: 'seen', r: x.diem ? Math.max(0.5, Math.round(Number(x.diem)) / 2) : undefined, d: x.ngay, n: x.ghiChu };
      if (c) { if (Biblio.lire(c.id)?.r) deja.push(c.t); else trouves.push([c.id, e]); } else if (pris.has(norm(x.ten) + (an || ''))) deja.push(x.ten); else ajoutes.push([Biblio.nouvelId(), { ...e, t: x.ten, y: an || undefined, z }]);
    }
    importe = [...trouves, ...ajoutes];
    ouvrir(L('Import from Preciosa'), `<ul><li>${L('{0} found in the collection', pl(trouves.length, 'title'))}</li>${ajoutes.length ? `<li>${L('{0} not in the collection, kept as your own entries:', pl(ajoutes.length, 'title'))} ${ajoutes.slice(0, 12).map((x) => esc(x[1].t)).join(', ')}${ajoutes.length > 12 ? '…' : ''}</li>` : ''}${deja.length ? `<li>${L('{0} you already rated here, left as is', pl(deja.length, 'title'))}</li>` : ''}</ul>${importe.length ? `<button class="btn plein grand" type="button" data-importer>${L('Import {0}', pl(importe.length, 'title'))}</button>` : `<p>${L('Nothing new to import.')}</p>`}`);
  }

  boite.addEventListener('change', (e) => { if (e.target.type === 'file' && e.target.files[0]) importer(e.target.files[0]); if (e.target.matches('[data-montrer]')) $('[name=password]', boite).type = e.target.checked ? 'text' : 'password'; });
  boite.addEventListener('submit', async (e) => {
    e.preventDefault(); const fo = e.target, err = $('.err', fo), b = $('[type=submit]', fo), d = Object.fromEntries(new FormData(fo));
    if ('nouveau' in fo.dataset) { const t = d.t.trim(); if (!t) { err.textContent = L('Give the film a title.'); return; } const c = films.find((f) => norm(f.t) === norm(t) && !f.z === !d.z && (!d.y || f.y === Number(d.y))); if (c) { boite.close(); location.hash = `#/film/${c.id}`; return; } const id = Biblio.nouvelId(); Biblio.poser(id, { s: 'seen', t, y: Number(d.y) || undefined, d: jour(), z: d.z ? 1 : undefined }); boite.close(); location.hash = `#/film/${id}`; return; }
    b.disabled = true; err.textContent = ''; let r;
    if ('supprimer' in fo.dataset) { r = await Biblio.supprimer(d.c); if (r.ok) { boite.close(); dire(L('Your account was deleted')); return; } } else {
      const u = d.username.trim().toLowerCase();
      if (!/^[a-z0-9_.-]{3,20}$/.test(u)) r = { err: 'name' }; else r = await (fo.dataset.compte === 'new' ? Biblio.creer(u, d.password) : Biblio.connecter(u, d.password));
      if (r.ok) { boite.close(); dire(fo.dataset.compte === 'new' ? L('Welcome, {0}', Biblio.compte) : L('Welcome back, {0}', Biblio.compte)); return; }
    }
    b.disabled = false; err.textContent = ERR[r.err] || ERR.net;
  });

  // ---------- Clics ----------
  document.addEventListener('click', async (e) => {
    const c = e.target.closest('button, a'); if (!c) { if (e.target === boite) boite.close(); else if (e.target === fiche) fermerFiche(); return; }
    const d = c.dataset;
    if (c.id === 'compte' || 'connexion' in d) boiteCompte(); else if (d.mode) boiteCompte(d.mode);
    else if (c.matches('#fiche .fermer')) fermerFiche(); else if (c.matches('#boite .fermer')) boite.close();
    else if (d.signet) signet(d.signet);
    else if (d.humeur) { Object.assign(choix, { type: 'tout', h: [d.humeur], dur: 'any', ep: 'any', ou: [], src: 'all' }); garderChoix(); montres = []; tirageDirect = true; location.hash = '#/pick'; }
    else if ('encore' in d) { billet(true); $('.billet [data-encore]')?.focus({ preventScroll: true }); } else if ('voir' in d) { Object.assign(choix, { type: 'tout', h: [], dur: 'any', ep: 'any', ou: [], src: 'want' }); garderChoix(); montres = []; tirageDirect = true; }
    else if ('vu' in d) { const id = fiche.dataset.id; if (Biblio.lire(id)?.s === 'seen') $('.mon-avis input[name=r]:checked, .mon-avis input[name=r]', fiche)?.focus(); else { Biblio.poser(id, { s: 'seen', d: jour() }); $('.mon-avis input[name=r]', fiche)?.focus(); } }
    else if ('retirer' in d) { clearTimeout(tSaisie); const perso = filmDe(fiche.dataset.id)?.perso; Biblio.retirer(fiche.dataset.id); dire(L('Removed from your library')); if (perso) fermerFiche(); }
    else if ('ajout' in d) boiteAjout(d.ajout); else if ('outils' in d) boiteOutils();
    else if ('importer' in d) { const n = importe.length; Biblio.poserPlusieurs(importe); importe = null; boite.close(); dire(L('{0} added to your library', pl(n, 'title'))); location.hash = '#/library'; }
    else if ('exporter' in d) { const o = {}; for (const { id, ...x } of Biblio.tout()) o[id] = x; const u = URL.createObjectURL(new Blob([JSON.stringify({ app: 'cinephile', date: new Date().toISOString(), films: o })], { type: 'application/json' })); const l = Object.assign(document.createElement('a'), { href: u, download: `cinephile-${jour()}.json` }); l.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
    else if ('quitter' in d) { c.disabled = true; const r = await Biblio.quitter('force' in d); if (r.ok) { boite.close(); dire(L('Signed out')); } else { c.disabled = false; c.dataset.force = ''; c.textContent = L('Sign out anyway'); $('.sauv', boite).textContent = L('Not yet saved online: {0}. Signing out now would lose this.', pl(Biblio.enAttente, 'change')); } }
  });

  // ---------- Navigation : la fiche s'ouvre par-dessus la page en cours ----------
  let routeVue = null, interne = false, tirageDirect = false; const defil = {};
  const fermerFiche = () => { if (interne) history.back(); else location.hash = routeVue || '#/'; };
  fiche.addEventListener('cancel', (e) => { e.preventDefault(); fermerFiche(); });
  function afficher(h) {
    const [chemin, q] = h.replace(/^#\/?/, '').split('?'), [p, ...r] = chemin.split('/'); let sous = ''; try { sous = decodeURIComponent(r.join('/')); } catch { /* adresse abîmée */ }
    routeVue = h; (Object.hasOwn(pages, p) ? pages[p] : introuvable)(sous, new URLSearchParams(q));
    $$('[data-nav]').forEach((x) => { if (x.dataset.nav === p || (p.startsWith('franchise') && x.dataset.nav === 'browse')) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
    if (p === 'pick' && tirageDirect) { tirageDirect = false; billet(true); }
    const h1 = $('h1', vue)?.textContent; document.title = p && h1 ? `${h1} – Cinephile` : L('Cinephile – Find your next film, rate what you’ve watched');
  }
  const redessiner = () => { const y = scrollY, rail = $$('.rail', vue).map((x) => x.scrollLeft), res = $('.resultat', vue), saisie = $('.filtres [type=search]', vue)?.value, tri = $('.filtres [name=s]', vue)?.value, actif = document.activeElement?.dataset?.signet, n = $$('.grille > .carte', vue).length;
    afficher(routeVue);
    if (res?.querySelector('.billet:not(.creux)')) $('.resultat', vue).replaceWith(res);
    const fo = $('.contenu .filtres', vue); if (fo) { if (saisie) fo.elements.q.value = saisie; if (tri) fo.elements.s.value = tri; fo.oninput?.(); }
    for (let i = 0; i < 60 && $$('.grille > .carte', vue).length < n && $('.plus', vue); i++) $('.plus', vue).click();
    $$('.rail', vue).forEach((x, i) => { x.scrollLeft = rail[i] || 0; }); scrollTo(0, y); if (actif && !fiche.open) $(`[data-signet="${CSS.escape(actif)}"]`, vue)?.focus({ preventScroll: true }); };
  function router() {
    const h = location.hash || '#/', m = h.match(/^#\/film\/(\w+)$/);
    if (m) {
      const premiere = routeVue === null; if (premiere) { afficher('#/'); interne = false; } else if (!fiche.open) { interne = true; defil[routeVue] = scrollY; }
      if (!dessinerFiche(m[1])) { if (fiche.open) fiche.close(); introuvable(); routeVue = h; return; }
      // D'une fiche à l'autre, on remplace : fermer ramène toujours à la page de départ.
      if (!fiche.open) { fiche.showModal(); document.documentElement.classList.add('bloque'); } fiche.scrollTop = 0; $('h1', fiche).focus({ preventScroll: true }); document.title = `${filmDe(m[1]).t} – Cinephile`; return;
    }
    const etait = fiche.open; if (etait) { clearTimeout(tSaisie); fiche.close(); fiche.innerHTML = ''; document.documentElement.classList.remove('bloque'); }
    if (etait && h === routeVue) { if (vueSale) redessiner(); vueSale = false; document.title = document.title.replace(/^.*?– /, `${$('h1', vue)?.textContent} – `); scrollTo(0, defil[h] || 0); return; }
    vueSale = false; afficher(h); scrollTo(0, 0); if (document.activeElement === document.body || etait) vue.focus({ preventScroll: true });
  }
  document.addEventListener('click', (e) => { const l = e.target.closest?.('#fiche a[href^="#/"]'); if (!l || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); location.replace(l.getAttribute('href')); });
  addEventListener('hashchange', router);

  const majBouton = () => { const b = $('#compte'); b.textContent = Biblio.compte || L('Sign in'); b.classList.toggle('la', !!Biblio.compte); if (Biblio.compte) b.setAttribute('aria-label', L('My account: {0}', Biblio.compte)); else b.removeAttribute('aria-label'); };
  Biblio.ecouter((quoi) => {
    majBouton(); if (quoi === 'etat') return;
    if (calme) return;
    if (fiche.open) { const y = fiche.scrollTop, saisit = fiche.contains(document.activeElement) && document.activeElement.matches('textarea, input[type=date]'); if (!saisit) { if (dessinerFiche(fiche.dataset.id)) fiche.scrollTop = y; } vueSale = true; } else if (routeVue && !vue.contains(document.activeElement?.closest('.filtres'))) redessiner();
  });
  majBouton(); router();
  if (Biblio.etat === 'auth') dire(ERR.auth);
})();
