// Cinephile — affichage : accueil, recherche, sélecteur, classements, sagas, bibliothèque, fiche d'un film.
// Données : films.json (voir outils/maj-films.mjs). Bibliothèque et compte : compte.js.
(async () => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const nb = (n) => Number(n).toLocaleString('en-CA');
  const pl = (n, mot, mots = mot + 's') => `${nb(n)} ${n === 1 ? mot : mots}`;
  const duree = (m) => (m ? (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}` : `${m}m`) : '');
  const jour = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const dateLisible = (d) => new Date(d + 'T12:00').toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' });
  const vue = $('#vue'), fiche = $('#fiche'), boite = $('#boite');

  let data;
  try { const r = await fetch('films.json', { cache: 'no-cache' }); if (!r.ok) throw 0; data = await r.json(); } catch {
    vue.innerHTML = '<div class="vide"><h1>The reel snapped</h1><p>The film list could not be loaded. Check your connection, then try again.</p><button class="btn plein" onclick="location.reload()">Try again</button></div>'; return;
  }
  const films = data.films, parId = new Map(films.map((f) => [String(f.id), f]));
  const aNotes = films.some((f) => f.v), aOffres = films.some((f) => f.w?.length);
  // Note pondérée : un film peu voté est ramené vers la moyenne, pour que le classement ne soit pas faussé par trois votes.
  const notes = films.filter((f) => f.v), moyenne = notes.reduce((s, f) => s + f.v, 0) / (notes.length || 1);
  // TMDB liste chaque formule à part (« Netflix Standard with Ads », « Crave Amazon Channel ») : on les regroupe par service.
  const service = (w) => w.replace(/\s+(Amazon|Apple TV) Channel\s*$/i, '').replace(/\s+(Standard |Basic )?with Ads$/i, '').replace(/^Paramount(\+| Plus).*/, 'Paramount+').replace(/^(Club )?Illico\+?$/i, 'Illico+').replace(/^Disney Plus$/, 'Disney+').replace(/^Amazon Prime Video$/, 'Prime Video').replace(/^Crave en Fran[cç]ais$/i, 'Crave');
  for (const f of films) {
    if (f.w) f.w = [...new Set(f.w.map(service))]; if (f.wr) f.wr = [...new Set(f.wr.map(service))];
    f.cle = norm([f.t, ...(f.alt || [])].join(' | ')); f.cleTout = f.cle + ' ' + norm([f.s, ...(f.dir || []), ...(f.cast || [])].join(' '));
    f.pond = f.v ? (f.n * f.v + 1000 * moyenne) / (f.n + 1000) : 0; f.f ||= 0;
  }
  const sagas = new Map(); for (const f of films) if (f.s) { if (!sagas.has(f.s)) sagas.set(f.s, []); sagas.get(f.s).push(f); }
  for (const [n, l] of sagas) { if (l.length < 2) sagas.delete(n); else l.sort((a, b) => (a.d || String(a.y)).localeCompare(b.d || String(b.y))); }
  const genres = [...new Set(films.flatMap((f) => f.g))].sort();
  const plateformes = (() => { const c = {}; for (const f of films) for (const w of f.w || []) c[w] = (c[w] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 14).map((x) => x[0]); })();
  const maxF = Math.max(...films.map((f) => f.f), 1);
  const qualite = (f) => (aNotes ? f.pond / 10 : 0.6 + 0.3 * (f.f / maxF));

  $('#maj').textContent = data.source === 'tmdb' && data.maj
    ? `${nb(films.length)} films · updated ${new Date(data.maj).toLocaleDateString('en-CA', { dateStyle: 'long' })}`
    : `${nb(films.length)} films · posters, public ratings and streaming info are on their way`;

  // ---------- Affiches et cartes ----------
  const img = (p, t) => `https://image.tmdb.org/t/p/${t}${p}`;
  const TEINTES = { Horror: 0, Thriller: 1, Crime: 1, Action: 2, War: 2, Adventure: 3, Western: 3, 'Sci-Fi': 4, Fantasy: 5, Mystery: 5, Animation: 6, Family: 6, Comedy: 7, Romance: 8, Drama: 9, History: 9, Music: 8 };
  const affiche = (f, taille = 'w342') => {
    const titre = `<span class="aff-t${f.t.length > 26 ? ' long' : ''}">${esc(f.t)}</span><span class="aff-a">${esc(f.y || '')}</span>`;
    return `<span class="aff t${TEINTES[f.g?.[0]] ?? 9}">${titre}${f.p ? `<img src="${esc(img(f.p, taille))}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}</span>`;
  };
  const SIGNET = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v16l-6-4.500L6 20z"/></svg>';
  const etoiles = (r) => `<span class="et" style="--r:${r}" role="img" aria-label="${r} out of 5 stars"></span>`;
  const carte = (f, opt = {}) => {
    const e = Biblio.lire(f.id), perso = f.perso;
    return `<article class="carte" data-id="${esc(f.id)}"><a href="#/film/${esc(f.id)}">${opt.rang ? `<span class="rang">${opt.rang}</span>` : ''}${affiche(f)}
      <span class="c-t">${esc(f.t)}</span></a><span class="c-m">${esc(f.y || '')}${e?.r ? ` ${etoiles(e.r)}` : f.v ? ` <b class="pub" title="Public rating">${f.v.toFixed(1)}</b>` : ''}</span>
      ${e?.s === 'seen' ? '<span class="vu">Watched</span>' : perso ? '' : `<button class="signet" type="button" data-signet="${f.id}" aria-pressed="${e?.s === 'want'}" aria-label="${e?.s === 'want' ? 'Remove from' : 'Add to'} watchlist: ${esc(f.t)}">${SIGNET}</button>`}</article>`;
  };
  const rangee = (titre, liste, lien) => (liste.length ? `<section class="rangee"><div class="tete"><h2>${titre}</h2>${lien ? `<a href="${lien[0]}">${lien[1]}</a>` : ''}</div><div class="rail" tabindex="0" role="group" aria-label="${titre}">${liste.map((f) => carte(f)).join('')}</div></section>` : '');

  // Film du catalogue, ou film ajouté à la main (gardé dans la bibliothèque).
  const filmDe = (id) => parId.get(String(id)) || (() => { const e = Biblio.lire(id); return e?.t ? { id, t: e.t, y: e.y, g: [], perso: true, f: 0, pond: 0 } : null; })();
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
    laugh: ['A good laugh', (f) => a(f, 'Comedy') && !a(f, 'Horror', 'War')],
    thrill: ['Edge of my seat', (f) => a(f, 'Action', 'Thriller', 'Crime') && !a(f, 'Family')],
    scare: ['To be scared', (f) => a(f, 'Horror')],
    cry: ['A good cry', (f) => a(f, 'Drama') && !a(f, 'Comedy', 'Action', 'Horror', 'Sci-Fi')],
    wonder: ['To escape', (f) => a(f, 'Fantasy', 'Sci-Fi', 'Adventure') && !a(f, 'Horror')],
    think: ['Something to think about', (f) => a(f, 'Mystery', 'History', 'Documentary') || (a(f, 'Drama') && a(f, 'Sci-Fi', 'Crime', 'War'))],
    family: ['Family night', (f) => a(f, 'Family', 'Animation') && !a(f, 'Horror', 'Thriller', 'War')],
    love: ['Romance', (f) => a(f, 'Romance')],
  };
  const DUREES = { any: ['Any length', () => true], court: ['Under 1h 40m', (f) => f.r && f.r < 100], moyen: ['Under 2 hours', (f) => f.r && f.r <= 120], long: ['2 hours or more', (f) => f.r >= 120] };
  const EPOQUES = { any: ['Any era', () => true], classic: ['Before 1980', (f) => f.y < 1980], retro: ['80s and 90s', (f) => f.y >= 1980 && f.y < 2000], y2k: ['2000s', (f) => f.y >= 2000 && f.y < 2010], tens: ['2010s', (f) => f.y >= 2010 && f.y < 2020], now: ['2020 to today', (f) => f.y >= 2020] };

  const choix = (() => { const d = { h: [], dur: 'any', ep: 'any', ou: [], src: 'all', vus: false }; try { return { ...d, ...JSON.parse(localStorage.getItem('cinephile:choix') || '{}') }; } catch { return d; } })();
  choix.h = choix.h.filter((x) => HUMEURS[x]); if (!aOffres) choix.ou = []; if (!DUREES[choix.dur]) choix.dur = 'any'; if (!EPOQUES[choix.ep]) choix.ep = 'any';
  const garderChoix = () => { try { localStorage.setItem('cinephile:choix', JSON.stringify(choix)); } catch { /* rien */ } };
  const candidats = () => films.filter((f) => {
    const e = Biblio.lire(f.id);
    return (choix.src === 'want' ? e?.s === 'want' : choix.vus || e?.s !== 'seen') && (!choix.h.length || choix.h.some((h) => HUMEURS[h][1](f)))
      && DUREES[choix.dur][1](f) && EPOQUES[choix.ep][1](f) && (!choix.ou.length || choix.ou.some((w) => f.w?.includes(w)));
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
    if (h.length) r.push(`Fits your mood: ${h.join(', ')}`);
    if (p) { const t = traits(f).filter(([k, v]) => k !== 'y' && p[k + v]?.s > 0.4).sort((x, y) => p[y[0] + y[1]].s - p[x[0] + x[1]].s)[0]; if (t) r.push(t[0] === 'g' ? `You tend to rate ${t[1]} highly` : t[0] === 's' ? `You liked other ${t[1]} films` : `You liked other films with ${t[1]}`); }
    if (f.r && choix.dur !== 'any') r.push(`Runs ${duree(f.r)}`);
    if (f.v >= 7.5) r.push(`Rated ${f.v.toFixed(1)} by ${nb(f.n)} people`);
    const ou = (f.w || []).filter((w) => choix.ou.includes(w)); if (ou.length) r.push(`Streaming on ${ou.join(', ')}`);
    if (Biblio.lire(f.id)?.s === 'want') r.push('It’s on your watchlist');
    if (!r.length) r.push(f.s && sagas.has(f.s) ? `Part of the ${f.s} franchise` : 'One of the most iconic films in the collection');
    return r.slice(0, 4);
  }

  // ---------- Pages ----------
  const puce = (nom, val, txt, on, type = 'checkbox') => `<label class="puce"><input type="${type}" name="${nom}" value="${esc(val)}"${on ? ' checked' : ''}><span>${esc(txt)}</span></label>`;
  const pages = {
    '': () => {
      const murs = [...films].sort((x, y) => (y.n || 0) - (x.n || 0) || y.f - x.f).slice(0, 27);
      const recents = films.filter((f) => f.y && (f.d || `${f.y}`) <= jour()).sort((x, y) => (y.d || `${y.y}`).localeCompare(x.d || `${x.y}`) || y.f - x.f).slice(0, 18);
      const suite = suitesSagas(18), moi = pourMoi(18), voir = miens('want').sort((x, y) => y.e.m - x.e.m).slice(0, 18).map((x) => x.f);
      vue.innerHTML = `<section class="heros"><div class="mur" aria-hidden="true">${murs.map((f) => affiche(f, 'w185')).join('')}</div>
        <div class="h-in"><h1>What are we watching tonight?</h1><p>Say what you’re in the mood for. Cinephile picks from ${nb(films.length)} films.</p>
        <div class="puces">${Object.entries(HUMEURS).map(([k, [t]]) => `<button class="puce-b" type="button" data-humeur="${k}">${t}</button>`).join('')}</div>
        <a class="lien" href="#/pick">Choose by length, era or where it streams</a></div></section>
        ${rangee('Picked for your taste', moi, ['#/pick', 'Pick for me'])}${rangee('Next in your franchises', suite, ['#/library/franchises', 'See progress'])}${rangee('On your watchlist', voir, ['#/library/watchlist', 'See all'])}
        ${rangee('New and recent', recents, ['#/browse?sort=new', 'See all'])}
        ${aNotes ? rangee('Top rated', classer('rated').slice(0, 18), ['#/rankings', 'Full ranking']) : rangee('Most iconic', classer('iconic').slice(0, 18), ['#/rankings', 'Full ranking'])}
        <section class="rangee"><div class="tete"><h2>Legendary franchises</h2><a href="#/franchises">All ${sagas.size}</a></div><div class="grille-s">${[...sagas].sort((x, y) => force(y[1]) - force(x[1])).slice(0, 8).map(carteSaga).join('')}</div></section>`;
    },

    browse: (_, q) => {
      const f = { q: q.get('q') || '', genre: q.get('genre') || '', era: q.get('era') || 'any', on: q.get('on') || '', sort: q.get('sort') || (aNotes ? 'popular' : 'iconic') };
      vue.innerHTML = `<h1>Browse films</h1><form class="filtres" role="search"><label class="cherche"><span class="cache">Search</span><input type="search" name="q" value="${esc(f.q)}" placeholder="Title, director, actor or franchise" autocomplete="off"></label>
        <label><span>Genre</span><select name="genre"><option value="">All genres</option>${genres.map((g) => `<option${g === f.genre ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
        <label><span>Era</span><select name="era">${Object.entries(EPOQUES).map(([k, [t]]) => `<option value="${k}"${k === f.era ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        ${aOffres ? `<label><span>Streaming on</span><select name="on"><option value="">Anywhere</option>${plateformes.map((g) => `<option${g === f.on ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select></label>` : ''}
        <label><span>Sort by</span><select name="sort">${Object.entries(TRIS).filter(([k]) => aNotes || !['popular', 'rated'].includes(k)).map(([k, [t]]) => `<option value="${k}"${k === f.sort ? ' selected' : ''}>${t}</option>`).join('')}</select></label></form><p class="compte-r" role="status"></p><div class="grille"></div>`;
      const form = $('.filtres'), maj = () => {
        const d = Object.fromEntries(new FormData(form)), mots = norm(d.q).split(' ').filter(Boolean), ph = norm(d.q);
        let l = classer(d.sort).filter((x) => mots.every((m) => x.cleTout.includes(m)) && (!d.genre || x.g.includes(d.genre)) && EPOQUES[d.era][1](x) && (!d.on || x.w?.includes(d.on)));
        if (ph) l = l.map((x, i) => [x, (x.cle.startsWith(ph) ? 0 : (' ' + x.cle).includes(' ' + ph) ? 1 : 2) * 1e5 + i]).sort((x, y) => x[1] - y[1]).map((x) => x[0]);
        $('.compte-r').textContent = l.length ? pl(l.length, 'film') : '';
        grille($('.grille'), l, `<div class="vide"><h2>No film matches</h2><p>Try fewer filters. If the film isn’t here yet, you can still add it to your library.</p><button class="btn plein" type="button" data-ajout="${esc(d.q)}">Add it myself</button></div>`);
        const u = new URLSearchParams(Object.entries(d).filter(([k, v]) => v && v !== 'any' && !(k === 'sort' && v === (aNotes ? 'popular' : 'iconic'))));
        history.replaceState(history.state, '', '#/browse' + (u.size ? '?' + u : '')); routeVue = location.hash;
      };
      let t; form.oninput = (e) => { clearTimeout(t); t = setTimeout(maj, e.target.name === 'q' ? 120 : 0); }; form.onsubmit = (e) => { e.preventDefault(); maj(); document.activeElement.blur(); }; maj();
    },

    pick: () => {
      vue.innerHTML = `<h1>Pick for me</h1><div class="pick"><form class="criteres">
        <fieldset><legend>I’m in the mood for</legend><div class="puces">${Object.entries(HUMEURS).map(([k, [t]]) => puce('h', k, t, choix.h.includes(k))).join('')}</div></fieldset>
        <fieldset><legend>Time I have</legend><div class="puces">${Object.entries(DUREES).map(([k, [t]]) => puce('dur', k, t, choix.dur === k, 'radio')).join('')}</div></fieldset>
        <fieldset><legend>Era</legend><div class="puces">${Object.entries(EPOQUES).map(([k, [t]]) => puce('ep', k, t, choix.ep === k, 'radio')).join('')}</div></fieldset>
        ${aOffres ? `<fieldset><legend>Where I can watch (Canada)</legend><div class="puces">${plateformes.map((w) => puce('ou', w, w, choix.ou.includes(w))).join('')}</div></fieldset>` : ''}
        <fieldset><legend>Choose from</legend><div class="puces">${puce('src', 'all', 'All films', choix.src !== 'want', 'radio')}${puce('src', 'want', 'My watchlist', choix.src === 'want', 'radio')}${puce('vus', '1', 'Include films I’ve watched', choix.vus)}</div></fieldset>
        <button class="btn plein grand" type="submit">Pick a film</button><p class="compte-r" role="status"></p></form><div class="resultat" aria-live="polite"></div></div>`;
      const form = $('.criteres'), compter = () => { const n = candidats().length; $('.compte-r', form).textContent = n ? `${pl(n, 'film')} match` + (n === 1 ? 'es' : '') : 'No film matches. Loosen a choice or two.'; };
      form.onchange = () => { const d = new FormData(form); Object.assign(choix, { h: d.getAll('h'), dur: d.get('dur'), ep: d.get('ep'), ou: d.getAll('ou'), src: d.get('src'), vus: d.has('vus') }); garderChoix(); montres = []; compter(); };
      form.onsubmit = (e) => { e.preventDefault(); billet(true); }; compter(); billet(false);
    },

    rankings: (sous, q) => {
      const t = ['rated', 'popular', 'iconic', 'franchises', 'mine'].includes(sous) ? sous : aNotes ? 'rated' : 'iconic', g = q.get('genre') || '', era = EPOQUES[q.get('era')] ? q.get('era') : 'any';
      const onglets = [...(aNotes ? [['rated', 'Top rated'], ['popular', 'Trending']] : []), ['iconic', 'Most iconic'], ['franchises', 'Franchises'], ['mine', 'My ranking']];
      const EXP = { rated: 'Public rating weighted by number of votes, so a handful of fans can’t crown a film alone.', popular: 'What people are looking up right now.', iconic: 'Ranked by how many languages of Wikipedia have an article about the film.', franchises: aNotes ? 'Average public rating across all films of the franchise.' : 'Ranked by the fame of their films.', mine: 'Your films, from favourite to least favourite.' };
      vue.innerHTML = `<h1>Rankings</h1><nav class="onglets" aria-label="Rankings">${onglets.map(([k, n]) => `<a href="#/rankings/${k}"${k === t ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav><p class="exp">${EXP[t]}</p>
        ${t === 'franchises' ? '' : `<form class="filtres"><label><span>Genre</span><select name="genre"><option value="">All genres</option>${genres.map((x) => `<option${x === g ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label><label><span>Era</span><select name="era">${Object.entries(EPOQUES).map(([k, [n]]) => `<option value="${k}"${k === era ? ' selected' : ''}>${n}</option>`).join('')}</select></label></form>`}<div class="classement"></div>`;
      const boiteC = $('.classement');
      if (t === 'franchises') { boiteC.innerHTML = `<ol class="liste">${[...sagas].filter(([, l]) => l.length > 1).sort((x, y) => force(y[1]) - force(x[1])).slice(0, 100).map(([n, l], i) => `<li><a href="#/franchise/${encodeURIComponent(n)}"><span class="no">${i + 1}</span>${affiche(l[0], 'w92')}<span class="l-t"><b>${esc(n)}</b><small>${pl(l.length, 'film')} · ${l[0].y}–${l[l.length - 1].y}</small></span>${aNotes ? `<b class="pub">${moySaga(l).toFixed(1)}</b>` : ''}</a></li>`).join('')}</ol>`; return; }
      const maj = () => {
        const d = Object.fromEntries(new FormData($('.filtres')));
        const src = t === 'mine' ? miens('seen').filter((x) => x.e.r).sort((x, y) => y.e.r - x.e.r || (y.e.d || '').localeCompare(x.e.d || '')).map((x) => x.f) : classer(t);
        const l = src.filter((f) => (!d.genre || f.g.includes(d.genre)) && EPOQUES[d.era][1](f)).slice(0, 250);
        boiteC.innerHTML = l.length ? `<ol class="liste">${l.map((f, i) => { const e = Biblio.lire(f.id); return `<li><a href="#/film/${esc(f.id)}"><span class="no">${i + 1}</span>${affiche(f, 'w92')}<span class="l-t"><b>${esc(f.t)}</b><small>${[f.y, f.dir?.[0], duree(f.r)].filter(Boolean).map(esc).join(' · ')}</small></span>${e?.r ? etoiles(e.r) : ''}${f.v ? `<b class="pub" title="${nb(f.n)} votes">${f.v.toFixed(1)}</b>` : ''}</a></li>`; }).join('')}</ol>`
          : t === 'mine' ? '<div class="vide"><h2>Your ranking starts with one rating</h2><p>Open any film you’ve watched and give it stars.</p><a class="btn plein" href="#/browse">Find a film</a></div>' : '<div class="vide"><h2>No film matches</h2><p>Try another genre or era.</p></div>';
        const u = new URLSearchParams(Object.entries(d).filter(([, v]) => v && v !== 'any')); history.replaceState(history.state, '', `#/rankings/${t}` + (u.size ? '?' + u : '')); routeVue = location.hash;
      };
      $('.filtres').onchange = maj; maj();
    },

    franchises: () => { vue.innerHTML = `<h1>Franchises</h1><p class="exp">${pl(sagas.size, 'franchise')}, with your progress in each.</p><div class="grille-s">${[...sagas].sort((x, y) => force(y[1]) - force(x[1])).map(carteSaga).join('')}</div>`; },
    franchise: (n) => {
      const l = sagas.get(n); if (!l) return introuvable();
      const vus = l.filter((f) => Biblio.lire(f.id)?.s === 'seen').length;
      vue.innerHTML = `<p class="retour"><a href="#/franchises">All franchises</a></p><h1>${esc(n)}</h1><p class="exp">${pl(l.length, 'film')}, ${l[0].y} to ${l[l.length - 1].y}. You’ve watched ${vus}.</p>${barreProg(vus, l.length)}<div class="grille">${l.map((f) => carte(f)).join('')}</div>`;
    },

    library: (sous) => {
      const t = ['watchlist', 'franchises', 'stats'].includes(sous) ? sous : 'watched', vus = miens('seen'), voir = miens('want');
      vue.innerHTML = `<div class="tete"><h1>My library</h1><div class="actions"><button class="btn" type="button" data-ajout="">Add a film</button><button class="btn" type="button" data-outils>Import or back up</button></div></div>
        ${Biblio.compte ? '' : `<p class="avis-c">Your library is saved on this device only. <button type="button" data-connexion>Sign in to find it everywhere</button></p>`}
        <nav class="onglets" aria-label="Library">${[['watched', `Watched (${vus.length})`], ['watchlist', `Watchlist (${voir.length})`], ['franchises', 'Franchises'], ['stats', 'Stats']].map(([k, n]) => `<a href="#/library/${k}"${k === t ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav><div class="contenu"></div>`;
      const c = $('.contenu');
      if (t === 'watched') {
        if (!vus.length) { c.innerHTML = '<div class="vide"><h2>Nothing watched yet</h2><p>Mark films as watched and rate them. Three ratings are enough for Cinephile to start learning your taste.</p><a class="btn plein" href="#/browse">Find films I’ve seen</a></div>'; return; }
        c.innerHTML = `<form class="filtres"><label class="cherche"><span class="cache">Search my films</span><input type="search" name="q" placeholder="Search my films"></label><label><span>Sort by</span><select name="s"><option value="d">Date watched</option><option value="r">My rating</option><option value="t">Title</option><option value="y">Release year</option></select></label></form><div class="grille"></div>`;
        const form = $('.filtres'), maj = () => { const d = Object.fromEntries(new FormData(form)), m = norm(d.q); const T = { d: (x, y) => (y.e.d || '').localeCompare(x.e.d || '') || y.e.m - x.e.m, r: (x, y) => (y.e.r || 0) - (x.e.r || 0), t: (x, y) => x.f.t.localeCompare(y.f.t), y: (x, y) => (y.f.y || 0) - (x.f.y || 0) };
          grille($('.grille'), vus.filter((x) => !m || (x.f.cleTout || norm(x.f.t)).includes(m) || norm(x.e.n).includes(m)).sort(T[d.s]).map((x) => x.f), '<div class="vide"><h2>No film of yours matches</h2></div>'); };
        form.oninput = maj; form.onsubmit = (e) => e.preventDefault(); maj();
      } else if (t === 'watchlist') {
        if (voir.length) c.innerHTML = `<p class="exp"><a class="btn plein" href="#/pick" data-voir>Pick one for tonight</a></p><div class="grille"></div>`;
        grille($('.grille') || c, voir.sort((x, y) => y.e.m - x.e.m).map((x) => x.f), '<div class="vide"><h2>Your watchlist is empty</h2><p>Use the bookmark on any poster to save a film for later.</p><a class="btn plein" href="#/browse">Browse films</a></div>');
      } else if (t === 'franchises') {
        const l = [...sagas].map(([n, s]) => [n, s, s.filter((f) => Biblio.lire(f.id)?.s === 'seen').length]).filter((x) => x[2]).sort((x, y) => (x[2] === x[1].length) - (y[2] === y[1].length) || y[2] / y[1].length - x[2] / x[1].length);
        c.innerHTML = l.length ? `<div class="progres">${l.map(([n, s, v]) => { const p = s.find((f) => Biblio.lire(f.id)?.s !== 'seen' && (f.d || `${f.y}`) <= jour()); return `<section><div><h2><a href="#/franchise/${encodeURIComponent(n)}">${esc(n)}</a></h2><p>${v} of ${s.length} watched${p ? '' : v === s.length ? ' · complete' : ''}</p>${barreProg(v, s.length)}</div>${p ? `<a class="suivant" href="#/film/${p.id}">${affiche(p, 'w92')}<span><small>Next up</small><b>${esc(p.t)}</b></span></a>` : ''}</section>`; }).join('')}</div>` : '<div class="vide"><h2>No franchise started</h2><p>Mark a Star Wars, a Bond or a Harry Potter as watched and your progress shows up here.</p><a class="btn plein" href="#/franchises">See franchises</a></div>';
      } else stats(c, vus);
    },
  };
  const introuvable = () => { vue.innerHTML = '<div class="vide"><h1>This page isn’t in the programme</h1><p>The link may be out of date.</p><a class="btn plein" href="#/">Back to home</a></div>'; };

  const TRIS = { popular: ['Popularity', (f) => f.pop || 0], rated: ['Public rating', (f) => f.pond], iconic: ['Most iconic', (f) => f.f], new: ['Newest', (f) => Number((f.d || `${f.y}-01-01`).replace(/-/g, ''))], old: ['Oldest', (f) => -Number((f.d || `${f.y}-01-01`).replace(/-/g, ''))], az: ['Title, A to Z', null] };
  const classer = (k) => { const [, v] = TRIS[k] || TRIS.iconic; const l = k === 'rated' ? films.filter((f) => f.v) : k === 'iconic' ? films.filter((f) => f.f) : [...films]; return v ? l.sort((x, y) => v(y) - v(x)) : l.sort((x, y) => x.t.localeCompare(y.t)); };
  const moySaga = (l) => { const n = l.filter((f) => f.v); return n.length ? n.reduce((s, f) => s + f.v, 0) / n.length : 0; };
  const force = (l) => (aNotes ? moySaga(l) : l.reduce((s, f) => s + f.f, 0) / l.length + Math.min(l.length, 10) * 3);
  const barreProg = (v, n) => `<div class="prog" role="img" aria-label="${v} of ${n} watched"><i style="width:${(v / n) * 100}%"></i></div>`;
  const carteSaga = ([n, l]) => { const v = l.filter((f) => Biblio.lire(f.id)?.s === 'seen').length; const m = [...l].sort((x, y) => y.f - x.f).slice(0, 3); return `<a class="saga" href="#/franchise/${encodeURIComponent(n)}"><span class="eventail">${m.map((f) => affiche(f, 'w185')).join('')}</span><b>${esc(n)}</b><small>${v ? `${v} of ${l.length} watched` : pl(l.length, 'film')}</small>${v ? barreProg(v, l.length) : ''}</a>`; };
  function suitesSagas(n) { const o = []; for (const l of sagas.values()) { const d = l.map((f) => Biblio.lire(f.id)).filter((e) => e?.s === 'seen'); if (!d.length || d.length === l.length) continue; const p = l.find((f) => Biblio.lire(f.id)?.s !== 'seen' && (f.d || `${f.y}`) <= jour()); if (p) o.push([p, Math.max(...d.map((e) => e.m))]); } return o.sort((x, y) => y[1] - x[1]).slice(0, n).map((x) => x[0]); }

  // Grille par tranches de 60 : rapide même avec des milliers de films.
  function grille(el, liste, vide) {
    el.classList.toggle('grille', !!liste.length); if (!liste.length) { el.innerHTML = vide; return; }
    let i = 0; el.innerHTML = ''; const plus = document.createElement('button'); plus.className = 'btn plus'; plus.type = 'button'; plus.textContent = 'Show more';
    const suite = () => { plus.remove(); el.insertAdjacentHTML('beforeend', liste.slice(i, i += 60).map((f) => carte(f)).join('')); if (i < liste.length) { el.append(plus); obs.observe(plus); } };
    const obs = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) suite(); }, { rootMargin: '600px' }); plus.onclick = suite; suite();
  }

  function billet(nouveau) {
    const z = $('.resultat'); if (!nouveau) { z.innerHTML = '<div class="billet creux"><p>Your ticket for tonight will be printed here.</p></div>'; return; }
    const { pris, total } = tirer(); const f = pris[0];
    if (!f) { z.innerHTML = '<div class="vide"><h2>No film matches</h2><p>Loosen a choice or two and try again.</p></div>'; return; }
    const e = Biblio.lire(f.id);
    z.innerHTML = `<article class="billet"><a href="#/film/${f.id}" tabindex="-1" aria-hidden="true">${affiche(f, 'w500')}</a><div class="b-c"><p class="b-h">Tonight’s film</p><h2><a href="#/film/${f.id}">${esc(f.t)}</a></h2><p class="b-m">${[f.y, duree(f.r), f.g.slice(0, 3).join(', ')].filter(Boolean).map(esc).join(' · ')}</p>
      <ul>${raisons(f).map((r) => `<li>${esc(r)}</li>`).join('')}</ul><div class="actions"><button class="btn plein" type="button" data-encore>Pick another</button><button class="btn" type="button" data-signet="${f.id}" aria-pressed="${e?.s === 'want'}"${e?.s === 'seen' ? ' hidden' : ''}>${e?.s === 'want' ? 'On your watchlist' : 'Save for later'}</button></div></div><span class="talon" aria-hidden="true">Admit one</span></article>
      ${pris.length > 1 ? `<h3>Or maybe</h3><div class="grille autres">${pris.slice(1).map((x) => carte(x)).join('')}</div>` : ''}`;
    $('[data-encore]', z).hidden = total < 2;
    if (innerWidth < 900) z.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  function stats(c, vus) {
    if (!vus.length) { c.innerHTML = '<div class="vide"><h2>No stats yet</h2><p>They build up as you mark films as watched.</p></div>'; return; }
    const minutes = vus.reduce((s, x) => s + (x.f.r || 0), 0), notees = vus.filter((x) => x.e.r), moy = notees.reduce((s, x) => s + x.e.r, 0) / (notees.length || 1);
    const compter = (cle) => { const o = {}; for (const x of vus) for (const k of cle(x.f)) if (k) o[k] = (o[k] || 0) + 1; return Object.entries(o); };
    const barres = (titre, l) => { const m = Math.max(...l.map((x) => x[1]), 1); return l.length ? `<section class="graphe"><h2>${titre}</h2><dl>${l.map(([k, n]) => `<div><dt>${esc(k)}</dt><dd><i style="width:${(n / m) * 100}%"></i><span>${n}</span></dd></div>`).join('')}</dl></section>` : ''; };
    const haut = (cle, n) => compter(cle).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, n), an = String(new Date().getFullYear());
    c.innerHTML = `<dl class="chiffres"><div><dt>Films watched</dt><dd>${nb(vus.length)}</dd></div><div><dt>Hours in front of the screen</dt><dd>${nb(Math.round(minutes / 60))}</dd></div><div><dt>Average rating</dt><dd>${notees.length ? moy.toFixed(1) : '–'}</dd></div><div><dt>Watched in ${an}</dt><dd>${vus.filter((x) => x.e.d?.startsWith(an)).length}</dd></div></dl>
      <div class="graphes">${notees.length ? barres('My ratings', [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map((r) => [`${r} ★`, notees.filter((x) => x.e.r === r).length])) : ''}${barres('Genres', haut((f) => f.g, 8))}${barres('Decades', compter((f) => [f.y && `${deca(f)}s`]).sort((x, y) => y[0].localeCompare(x[0])))}${barres('Directors', haut((f) => f.dir || [], 8))}</div>`;
  }

  // ---------- Fiche d'un film ----------
  function dessinerFiche(id) {
    const f = filmDe(id); if (!f) return false;
    const e = Biblio.lire(f.id), l = f.s && sagas.get(f.s), proches = f.perso ? [] : films.filter((x) => x !== f && x.s !== f.s || (x !== f && !f.s)).map((x) => [x, x.g.filter((g) => f.g.includes(g)).length + 2 * (x.dir || []).filter((d) => f.dir?.includes(d)).length + 0.7 * (x.cast || []).filter((d) => f.cast?.includes(d)).length - Math.abs(x.y - f.y) / 40 + qualite(x)]).sort((x, y) => y[1] - x[1]).slice(0, 8).map((x) => x[0]);
    const noms = (n) => n.map((x) => `<a href="#/browse?q=${encodeURIComponent(x)}">${esc(x)}</a>`).join(', ');
    fiche.innerHTML = `<button class="fermer" type="button" aria-label="Close">×</button>${f.b ? `<div class="fond" style="background-image:url('${esc(img(f.b, 'w1280'))}')"></div>` : ''}
      <div class="f-h">${affiche(f, 'w500')}<div><h1 tabindex="-1">${esc(f.t)}</h1><p class="b-m">${[f.y, duree(f.r), f.g.join(', ')].filter(Boolean).map(esc).join(' · ')}</p>${f.tag ? `<p class="slogan">${esc(f.tag)}</p>` : ''}
        ${f.v ? `<p class="note-p"><b class="pub">${f.v.toFixed(1)}</b> public rating out of 10, from ${nb(f.n)} votes</p>` : ''}
        <div class="actions"><button class="btn${e?.s === 'seen' ? ' actif' : ' plein'}" type="button" data-vu>${e?.s === 'seen' ? 'Watched' : 'I’ve watched it'}</button>${e?.s === 'seen' ? '' : `<button class="btn${e ? ' actif' : ''}" type="button" data-signet="${esc(f.id)}" aria-pressed="${!!e}">${e ? 'On your watchlist' : 'Add to watchlist'}</button>`}${/^[\w-]{6,20}$/.test(f.tr || '') ? `<a class="btn" href="https://www.youtube.com/watch?v=${f.tr}" target="_blank" rel="noopener">Watch trailer</a>` : ''}</div></div></div>
      <div class="f-c">${e?.s === 'seen' ? `<form class="mon-avis"><fieldset class="notes"><legend>My rating</legend><div class="choix-et">${Array.from({ length: 10 }, (_, i) => { const r = (i + 1) / 2; return `<label class="${i % 2 ? 'd' : 'g'}"><input type="radio" name="r" value="${r}"${e.r === r ? ' checked' : ''}><span class="cache">${r} ${r === 1 ? 'star' : 'stars'}</span></label>`; }).join('')}</div><output>${e.r ? `${e.r} / 5` : 'Not rated'}</output></fieldset>
        <label>Watched on<input type="date" name="d" value="${e.d || ''}" max="${jour()}"></label><label class="large">My thoughts<textarea name="n" rows="3" maxlength="1000" placeholder="What stayed with you?">${esc(e.n || '')}</textarea></label><button class="lien" type="button" data-retirer>Remove from my library</button></form>` : ''}
      ${f.ov ? `<p class="resume">${esc(f.ov)}</p>` : ''}
      <dl class="infos">${f.dir?.length ? `<div><dt>${f.dir.length > 1 ? 'Directors' : 'Director'}</dt><dd>${noms(f.dir)}</dd></div>` : ''}${f.cast?.length ? `<div><dt>Cast</dt><dd>${noms(f.cast)}</dd></div>` : ''}
        ${data.source === 'tmdb' && !f.perso ? `<div><dt>Where to watch in Canada</dt><dd>${f.w?.length ? `Stream: ${f.w.map(esc).join(', ')}` : 'Not streaming right now'}${f.wr?.length ? `<br>Rent or buy: ${f.wr.map(esc).join(', ')}` : ''}${/^https:\/\/www\.themoviedb\.org\//.test(f.wl || '') ? `<br><a href="${esc(f.wl)}" target="_blank" rel="noopener">See offers</a>` : ''}</dd></div>` : ''}
        ${/^tt\d+$/.test(f.i || '') ? `<div><dt>More</dt><dd><a href="https://www.imdb.com/title/${f.i}/" target="_blank" rel="noopener">IMDb page</a></dd></div>` : ''}</dl>
      ${l ? `<section class="rangee"><div class="tete"><h2>${esc(f.s)}</h2><a href="#/franchise/${encodeURIComponent(f.s)}">${l.filter((x) => Biblio.lire(x.id)?.s === 'seen').length} of ${l.length} watched</a></div><div class="rail">${l.map((x) => carte(x)).join('')}</div></section>` : ''}
      ${proches.length ? `<section class="rangee"><h2>If you like this one</h2><div class="rail">${proches.map((x) => carte(x)).join('')}</div></section>` : ''}</div>`;
    fiche.dataset.id = f.id; fiche.setAttribute('aria-label', f.t); majEtoiles(); return true;
  }
  const majEtoiles = (r) => { const z = $('.choix-et', fiche); if (z) z.style.setProperty('--r', r ?? (Number($('input:checked', z)?.value) || 0)); };
  fiche.addEventListener('pointerover', (e) => { const i = $('input', e.target.closest?.('.choix-et label') || document.createElement('i')); if (i && e.pointerType === 'mouse') majEtoiles(i.value); });
  fiche.addEventListener('pointerout', (e) => { if (e.target.closest?.('.choix-et')) majEtoiles(); });
  // Les champs s'enregistrent sans redessiner la fiche, pour ne pas perdre le curseur.
  const enregistrer = () => { const fo = $('.mon-avis', fiche); if (!fo) return; const d = new FormData(fo), r = Number(d.get('r')) || undefined; calme = true; Biblio.poser(fiche.dataset.id, { s: 'seen', r, d: d.get('d'), n: d.get('n') }); calme = false; $('output', fo).textContent = r ? `${r} / 5` : 'Not rated'; majEtoiles(); vueSale = true; };
  let calme = false, vueSale = false, tSaisie = 0;
  fiche.addEventListener('input', (e) => { clearTimeout(tSaisie); if (e.target.name === 'n') tSaisie = setTimeout(enregistrer, 500); else enregistrer(); });
  fiche.addEventListener('change', (e) => { if (e.target.name === 'n') { clearTimeout(tSaisie); enregistrer(); } });

  function signet(id) { const e = Biblio.lire(id), f = filmDe(id); if (!f || e?.s === 'seen') return; if (e) { Biblio.retirer(id); dire(`Removed ${f.t} from your watchlist`); } else { Biblio.poser(id, { s: 'want' }); dire(`Added ${f.t} to your watchlist`); } }
  let tDire; const dire = (t) => { const z = $('#annonce'); z.textContent = t; z.classList.add('la'); clearTimeout(tDire); tDire = setTimeout(() => z.classList.remove('la'), 3200); };

  // ---------- Boîtes : compte, ajout, import ----------
  const ouvrir = (titre, html) => { boite.innerHTML = `<button class="fermer" type="button" aria-label="Close">×</button><h2>${titre}</h2>${html}`; boite.setAttribute('aria-label', titre); if (!boite.open) boite.showModal(); };
  const ERR = { name: 'Usernames are 3 to 20 characters: letters without accents, digits, and _ . -', code: 'The code needs 6 to 32 characters.', taken: 'That username is taken. Try another one.', nouser: 'No account has that username. Check the spelling, or create one.', bad: 'That code doesn’t match. After 5 tries the account locks for 10 minutes.', locked: 'Too many tries. Wait 10 minutes, then try again.', net: 'The server can’t be reached. Check your connection and try again.', setup: 'Accounts aren’t open yet. Your library is still saved on this device.', auth: 'Your session ended. Sign in again.', big: 'Your library is too large to save online.' };
  function boiteCompte(mode = 'login') {
    if (Biblio.compte) {
      const e = Biblio.etat; ouvrir('My account', `<p>Signed in as <b>${esc(Biblio.compte)}</b>.</p><p class="sauv">${e ? esc(ERR[e] || ERR.net) + ' Your changes are kept on this device meanwhile.' : Biblio.enAttente ? 'Saving…' : 'Everything is saved online.'}</p><div class="actions"><button class="btn plein" type="button" data-quitter>Sign out</button></div><p class="petit">Signing out removes your library from this device. It stays safe in your account.</p>
        <details><summary>Delete my account</summary><form class="colonne" data-supprimer><p>This erases your account and your online library for good. Films stay on this device.</p><label>Secret code<input type="password" name="c" autocomplete="current-password" required></label><button class="btn danger" type="submit">Delete my account</button><p class="err" role="alert"></p></form></details>`); return;
    }
    const neuf = mode === 'new';
    ouvrir(neuf ? 'Create your account' : 'Sign in', `<form class="colonne" data-compte="${mode}"><p>${neuf ? 'A username and a secret code. No email needed.' : 'Find your library on any device.'}</p><label>Username<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required></label>
      <label>Secret code<input name="password" type="password" autocomplete="${neuf ? 'new-password' : 'current-password'}" minlength="${neuf ? 6 : 1}" maxlength="32" required></label>${neuf ? '<p class="petit">At least 6 characters. Write it down: it can’t be recovered if you lose it.</p>' : ''}
      <label class="ligne"><input type="checkbox" data-montrer> Show code</label><p class="err" role="alert"></p><button class="btn plein grand" type="submit">${neuf ? 'Create account' : 'Sign in'}</button></form><p class="bascule">${neuf ? 'Already have an account?' : 'New here?'} <button class="lien" type="button" data-mode="${neuf ? 'login' : 'new'}">${neuf ? 'Sign in' : 'Create an account'}</button></p>`);
    $('input', boite).focus();
  }
  function boiteAjout(titre = '') { ouvrir('Add a film', `<form class="colonne" data-nouveau><p>For films that aren’t in the collection yet.</p><label>Title<input name="t" value="${esc(titre)}" maxlength="120" required></label><label>Year<input name="y" type="number" min="1880" max="2100" inputmode="numeric"></label><p class="err" role="alert"></p><button class="btn plein grand" type="submit">Add as watched</button></form>`); }
  function boiteOutils() { ouvrir('Import or back up', `<section class="outil"><h3>Bring films from Preciosa</h3><p>In Preciosa, open the profile menu and save a backup file. Then choose it here: your films, ratings, dates and notes come along. Scores out of 10 become stars out of 5. Series are left out.</p></section><section class="outil"><h3>Restore a Cinephile backup</h3><p>Use the same button with a file saved from here.</p></section><label class="btn plein fichier">Choose a file<input type="file" accept=".json,application/json"></label><p class="err" role="alert"></p><section class="outil"><h3>Back up my library</h3><button class="btn" type="button" data-exporter>Save a file</button></section>`); }

  let importe = null;
  async function importer(fichier) {
    const err = $('.err', boite); let j; err.textContent = 'Reading…';
    try { j = JSON.parse(await fichier.text()); } catch { err.textContent = 'This file can’t be read. Choose the .json backup file.'; return; }
    if (j?.app === 'cinephile' && j.films) { importe = Object.entries(j.films).filter(([k]) => /^(\d{1,9}|x[a-z0-9]{4,20})$/.test(k)).filter(([k, e]) => e && !(Biblio.lire(k)?.m >= e.m)); ouvrir('Restore backup', `<p>${importe.length ? `${pl(importe.length, 'film')} will be added or updated.` : 'Your library already has everything in this file.'}</p>${importe.length ? '<button class="btn plein grand" type="button" data-importer>Restore</button>' : ''}`); return; }
    if (j?.app !== 'preciosa' || !Array.isArray(j.duLieu?.phim)) { err.textContent = 'This isn’t a Preciosa or Cinephile backup.'; return; }
    const titres = new Map(); for (const f of films) for (const t of [f.t, ...(f.alt || [])]) { const k = norm(t); if (!titres.has(k)) titres.set(k, []); titres.get(k).push(f); }
    const series = j.duLieu.phim.filter((x) => x.loai === 'series').length, trouves = [], ajoutes = [], deja = []; const pris = new Set(Biblio.tout().filter((e) => e.t).map((e) => norm(e.t) + (e.y || '')));
    for (const x of j.duLieu.phim) {
      if (x.loai === 'series' || !x.ten) continue; const an = Number(x.nam) || 0;
      const c = (titres.get(norm(x.ten)) || []).filter((f) => !an || Math.abs(f.y - an) <= 1).sort((p, q) => q.f - p.f)[0];
      const e = { s: 'seen', r: x.diem ? Math.max(0.5, Math.round(Number(x.diem)) / 2) : undefined, d: x.ngay, n: x.ghiChu };
      if (c) { if (Biblio.lire(c.id)?.r) deja.push(c.t); else trouves.push([c.id, e]); } else if (pris.has(norm(x.ten) + (an || ''))) deja.push(x.ten); else ajoutes.push([Biblio.nouvelId(), { ...e, t: x.ten, y: an || undefined }]);
    }
    importe = [...trouves, ...ajoutes];
    ouvrir('Import from Preciosa', `<ul><li>${pl(trouves.length, 'film')} found in the collection</li>${ajoutes.length ? `<li>${pl(ajoutes.length, 'film')} not in the collection, kept as your own entries: ${ajoutes.slice(0, 12).map((x) => esc(x[1].t)).join(', ')}${ajoutes.length > 12 ? '…' : ''}</li>` : ''}${deja.length ? `<li>${pl(deja.length, 'film')} you already rated here, left as is</li>` : ''}${series ? `<li>${nb(series)} series left out</li>` : ''}</ul>${importe.length ? `<button class="btn plein grand" type="button" data-importer>Import ${pl(importe.length, 'film')}</button>` : '<p>Nothing new to import.</p>'}`);
  }

  boite.addEventListener('change', (e) => { if (e.target.type === 'file' && e.target.files[0]) importer(e.target.files[0]); if (e.target.matches('[data-montrer]')) $('[name=password]', boite).type = e.target.checked ? 'text' : 'password'; });
  boite.addEventListener('submit', async (e) => {
    e.preventDefault(); const fo = e.target, err = $('.err', fo), b = $('[type=submit]', fo), d = Object.fromEntries(new FormData(fo));
    if ('nouveau' in fo.dataset) { const t = d.t.trim(); if (!t) { err.textContent = 'Give the film a title.'; return; } const c = films.find((f) => norm(f.t) === norm(t) && (!d.y || f.y === Number(d.y))); if (c) { boite.close(); location.hash = `#/film/${c.id}`; return; } const id = Biblio.nouvelId(); Biblio.poser(id, { s: 'seen', t, y: Number(d.y) || undefined, d: jour() }); boite.close(); location.hash = `#/film/${id}`; return; }
    b.disabled = true; err.textContent = ''; let r;
    if ('supprimer' in fo.dataset) { r = await Biblio.supprimer(d.c); if (r.ok) { boite.close(); dire('Your account was deleted'); return; } } else {
      const u = d.username.trim().toLowerCase();
      if (!/^[a-z0-9_.-]{3,20}$/.test(u)) r = { err: 'name' }; else r = await (fo.dataset.compte === 'new' ? Biblio.creer(u, d.password) : Biblio.connecter(u, d.password));
      if (r.ok) { boite.close(); dire(fo.dataset.compte === 'new' ? `Welcome, ${Biblio.compte}` : `Welcome back, ${Biblio.compte}`); return; }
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
    else if (d.humeur) { Object.assign(choix, { h: [d.humeur], dur: 'any', ep: 'any', ou: [], src: 'all' }); garderChoix(); montres = []; tirageDirect = true; location.hash = '#/pick'; }
    else if ('encore' in d) { billet(true); $('.billet [data-encore]')?.focus({ preventScroll: true }); } else if ('voir' in d) { Object.assign(choix, { h: [], dur: 'any', ep: 'any', ou: [], src: 'want' }); garderChoix(); montres = []; tirageDirect = true; }
    else if ('vu' in d) { const id = fiche.dataset.id; if (Biblio.lire(id)?.s === 'seen') $('.mon-avis input[name=r]:checked, .mon-avis input[name=r]', fiche)?.focus(); else { Biblio.poser(id, { s: 'seen', d: jour() }); $('.mon-avis input[name=r]', fiche)?.focus(); } }
    else if ('retirer' in d) { clearTimeout(tSaisie); const perso = filmDe(fiche.dataset.id)?.perso; Biblio.retirer(fiche.dataset.id); dire('Removed from your library'); if (perso) fermerFiche(); }
    else if ('ajout' in d) boiteAjout(d.ajout); else if ('outils' in d) boiteOutils();
    else if ('importer' in d) { const n = importe.length; Biblio.poserPlusieurs(importe); importe = null; boite.close(); dire(`${pl(n, 'film')} added to your library`); location.hash = '#/library'; }
    else if ('exporter' in d) { const o = {}; for (const { id, ...x } of Biblio.tout()) o[id] = x; const u = URL.createObjectURL(new Blob([JSON.stringify({ app: 'cinephile', date: new Date().toISOString(), films: o })], { type: 'application/json' })); const l = Object.assign(document.createElement('a'), { href: u, download: `cinephile-${jour()}.json` }); l.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
    else if ('quitter' in d) { c.disabled = true; const r = await Biblio.quitter('force' in d); if (r.ok) { boite.close(); dire('Signed out'); } else { c.disabled = false; c.dataset.force = ''; c.textContent = 'Sign out anyway'; $('.sauv', boite).textContent = `${pl(Biblio.enAttente, 'change')} couldn’t be saved online. Signing out now would lose ${Biblio.enAttente === 1 ? 'it' : 'them'}.`; } }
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
    const h1 = $('h1', vue)?.textContent; document.title = p && h1 ? `${h1} – Cinephile` : 'Cinephile – Find your next film, rate what you’ve watched';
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

  const majBouton = () => { const b = $('#compte'); b.textContent = Biblio.compte || 'Sign in'; b.classList.toggle('la', !!Biblio.compte); if (Biblio.compte) b.setAttribute('aria-label', `My account: ${Biblio.compte}`); else b.removeAttribute('aria-label'); };
  Biblio.ecouter((quoi) => {
    majBouton(); if (quoi === 'etat') return;
    if (calme) return;
    if (fiche.open) { const y = fiche.scrollTop, saisit = fiche.contains(document.activeElement) && document.activeElement.matches('textarea, input[type=date]'); if (!saisit) { if (dessinerFiche(fiche.dataset.id)) fiche.scrollTop = y; } vueSale = true; } else if (routeVue && !vue.contains(document.activeElement?.closest('.filtres'))) redessiner();
  });
  majBouton(); router();
  if (Biblio.etat === 'auth') dire(ERR.auth);
})();
