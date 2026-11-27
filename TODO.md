# TODO — opening-trainer

## J0 — Installation
- [x] Prérequis Tauri installés (Node 26 LTS, WebView2, Rust stable-msvc, C++ Build Tools 2022), npm run tauri dev ouvre une fenêtre
- [x] Squelette Tauri 2 + React + TypeScript, premier commit sur main
- [x] CLAUDE.md complet et TODO.md commités
- [ ] Repo GitHub public `opening-trainer` créé (licence MIT) et projet poussé
- [ ] Un PGN de test dans docs/exemples/ (une ouverture avec 2 ou 3 variantes)

## J1 — Échiquier et données
- [ ] Échiquier affiché, seuls les coups légaux passent
- [ ] Types du modèle (répertoire, nœud) dans src/domain
- [ ] Sauvegarde et chargement d'un répertoire en JSON

## J2 — Éditeur de répertoire
- [ ] Créer un répertoire Blancs ou Noirs
- [ ] Jouer des coups, revenir en arrière, créer une variante
- [ ] Voir l'arbre des variantes et supprimer une branche

## J3 — Import et export PGN
- [ ] Importer un PGN avec variantes dans un répertoire
- [ ] Exporter un répertoire en PGN
- [ ] Tests Vitest sur les PGN de docs/exemples

## J4 — Mode entraînement
- [ ] Le bot joue un coup adverse du répertoire
- [ ] Mauvais coup refusé, nouvel essai, solution après 2 échecs
- [ ] Fin de ligne : message et ligne suivante

## J5 — Répétition espacée
- [ ] Une carte par position où c'est à moi de jouer
- [ ] Choix de la ligne qui contient le plus de cartes à réviser
- [ ] Compteur « à réviser aujourd'hui »

## J6 — Release v1
- [ ] Installeur Windows via npm run tauri build
- [ ] README avec captures et mode d'emploi
- [ ] Release GitHub v1.0.0

## Découvertes
- La première compilation Rust prend environ 4 min ; les suivantes sont beaucoup plus rapides
- Identifiant de l'appli : dev.openingtrainer.desktop (tauri.conf.json)
- .claude/settings.local.json est ignoré par git

## Plus tard
- Import d'une étude Lichess
- Explications des coups par un LLM
