# Cinephile

Site de films en anglais : 1000 films iconiques et grandes sagas pour commencer, un sélecteur « Pick for me » (humeur, durée, époque, plateforme, goûts personnels), des classements et une bibliothèque personnelle (films vus, notes en demi-étoiles sur 5, avis, date, liste à voir, progression des sagas, statistiques).

En ligne : https://nguyenlamha26-design.github.io/cinephile/

| Fichier | Rôle |
|---|---|
| `index.html`, `styles.css`, `app.js` | affichage |
| `compte.js`, `supabase.sql` | bibliothèque, compte « pseudo + code » et synchronisation |
| `films.json` | catalogue affiché (régénéré chaque jour en ligne) |
| `outils/base.json` | les 1000 films de départ (Wikidata, identifiants TMDB) |
| `outils/maj-films.mjs` | mise à jour TMDB : affiches, notes, résumés, plateformes au Canada, nouveautés, suites de sagas |
| `.github/workflows/publier.yml` | publication et mise à jour quotidienne |

## Mise en place (une fois)

1. Supabase › SQL Editor : exécuter `supabase.sql`.
2. Dépôt GitHub `cinephile` : Settings › Pages › Source « GitHub Actions ».
3. Clé TMDB (themoviedb.org › Settings › API) : la mettre dans Settings › Secrets and variables › Actions, sous le nom `TMDB_KEY`. Ne jamais l'écrire dans un fichier. Sans elle, le site marche avec les 1000 films de départ, sans affiches ni notes publiques.

## Publier

```bash
git push cinephile "$(git commit-tree HEAD:cinephile -p cinephile/main -m 'Message')":main
```

- Données TMDB : usage non commercial, mention obligatoire en bas de page. Plateformes : JustWatch.
- Environ 10 000 films (`CIBLE` dans `outils/maj-films.mjs`). `films.json` est un index léger ; les résumés sont dans `fiches/`, créé par l'outil et absent de git. En local : `node outils/maj-films.mjs` avant d'ouvrir le site.
- Langues : anglais, français, vietnamien (`i18n.js`). Recherche par description : `recherche.js` (racines de mots, idées dans les trois langues, mots-clés TMDB) ; index dans `recherche/`, créé par l'outil et absent de git.
- Séries : 5 000 visées, dans les mêmes fichiers que les films (z: 1, identifiant = 500000000 + celui de TMDB). Notoriété : outils/renommee-series.json (Wikidata).
- Le catalogue du jour est gardé dans la branche `donnees` ; en cas de panne, celui de la veille reste en ligne.
- Import Preciosa : fichier de sauvegarde JSON, note sur 10 divisée par deux, séries ignorées.
