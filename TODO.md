# TODO — opening-trainer

## J0 — Installation
- [x] Prérequis Tauri installés (Node 26 LTS, WebView2, Rust stable-msvc, C++ Build Tools 2022), npm run tauri dev ouvre une fenêtre
- [x] Squelette Tauri 2 + React + TypeScript, premier commit sur main
- [x] CLAUDE.md complet et TODO.md commités
- [x] Repo GitHub public `opening-trainer` créé (licence MIT) et projet poussé
- [x] Deux PGN de test dans docs/exemples/ (italienne pour les Blancs, Caro-Kann pour les Noirs)

## J1 — Échiquier et données
- [x] Préparation : page d'exemple Tauri vidée (titre « Opening Trainer », commande greet supprimée), Vitest avec `npm run test`, dossiers src/domain, src/features et src/storage
- [x] Échiquier affiché, seuls les coups légaux passent (promotion au choix, liste SAN, recommencer, retourner)
- [x] Types du modèle (répertoire, nœud) dans src/domain : src/domain/repertoire.ts (créer, ajouter un coup, trouver un nœud, lister les lignes, supprimer une branche), sans mutation
- [x] Sauvegarde et chargement d'un répertoire en JSON : src/storage (`loadRepertoires` / `saveRepertoires`), plugin Tauri fs, repli localStorage, format versionné, bouton de test provisoire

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
- Repo : https://github.com/MrDunker844/opening-trainer
- chess.js (vérifié avec la 1.4.0, hors projet) : pour valider un PGN à variantes, il a fallu parcourir les parenthèses à la main et rejouer chaque coup ; à garder en tête au jalon PGN (chessops)
- PGN de test : les variantes ne portent que sur les coups adverses (un seul coup à jouer par position) ; aucune variante n'est imbriquée, prévoir ce cas dans les tests de J3
- README.md est encore celui du modèle Tauri (à réécrire au J6)
- Le plugin opener du modèle est conservé mais pas encore utilisé (le retirer au J6 s'il ne sert toujours pas) ; @tauri-apps/api sert depuis le stockage (`isTauri`, chemins)
- L'appli n'a plus d'icône d'onglet ; le seul CSS est celui de l'éditeur ; les icônes de src-tauri/icons sont encore celles de Tauri
- react-chessboard 5 : les réglages passent par la prop `options`, et il n'y a pas de choix de promotion intégré (fait maison : PromotionPicker)
- chess.js n'est importé que dans src/domain/game.ts ; chaque coup est stocké en { san, fen }, comme les futurs nœuds
- tsconfig.json : `lib` passé à ES2022 (pour `Array.at`)
- Arbre de répertoire : un nœud est désigné par son chemin de coups SAN (`["e4", "e5"]`, racine = `[]`) ; deux frères n'ont jamais le même SAN, donc le chemin est sans ambiguïté. La racine a un SAN vide
- `addMove` prend from/to/promotion (comme l'échiquier) et réutilise `playMove` ; l'import PGN (J3) aura besoin d'ajouter un coup à partir de son SAN
- `createRepertoire` reçoit l'id en paramètre pour rester pure : l'appelant le génère (par ex. `crypto.randomUUID()`)
- Les types du répertoire sont `readonly` : TypeScript refuse toute mutation de l'arbre à la compilation
- Stockage : plugin fs plutôt que store (on maîtrise le contenu du fichier). Fichier `%APPDATA%\dev.openingtrainer.desktop\repertoires.json`, format `{ "version": 1, "repertoires": [...] }` ; écriture dans un `.tmp` puis renommage
- Le reste de l'appli n'importe que `src/storage/index.ts` ; `isTauri()` choisit entre fichier et localStorage (clé `opening-trainer.repertoires`)
- Capabilities : seulement 5 commandes fs (exists, read-text-file, write-text-file, rename, mkdir) + `fs:scope-appdata` (fichiers directement dans $APPDATA, pas les sous-dossiers). Les ensembles `fs:allow-appdata-*-recursive` donnent aussi remove, copy, truncate, read_dir… inutiles ici. Les noms se lisent dans src-tauri/gen/schemas/acl-manifests.json, régénéré par `cargo check`
- Fichier corrompu : renommé en `repertoires.corrupted-AAAA-MM-JJTHHMM.json` (deux corruptions dans la même minute écraseraient la première copie) et sauvegarde bloquée tant qu'un chargement n'a pas réussi ; au redémarrage suivant, l'appli repart d'une liste vide
- React StrictMode lance les effets deux fois en dev : deux `load()` simultanés partagent la même promesse, sinon la copie de secours serait faite deux fois
- Quand FORMAT_VERSION passera à 2, ajouter la conversion des fichiers v1 dans `parseRepertoires`
- À retirer au J2 : src/features/repertoires/StorageDebug.tsx (bouton « Sauvegarder un répertoire de test » et compteur)
- `npm run tauri add <plugin>` ajoute la dépendance Cargo et npm, l'init dans lib.rs et `<plugin>:default` dans la capability (à restreindre ensuite)
- .claude/launch.json (non commité) lance `npm run dev` pour l'aperçu navigateur de Claude

## Plus tard
- Import d'une étude Lichess
- Explications des coups par un LLM
- Choisir la langue de l'interface (français ou anglais)
