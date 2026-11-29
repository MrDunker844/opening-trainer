# CLAUDE.md — opening-trainer

## Choix du modèle, du niveau d'effort et de la session

- **Au début de chaque session** : dire en une ligne si le modèle et le niveau d'effort conviennent à la tâche demandée, sinon lesquels choisir (`/model`, `/effort`).
  Ne jamais deviner le niveau actuel : s'il n'est pas connu, renvoyer à la barre d'état.
- **À la fin de chaque tâche** : recommander le modèle et le niveau pour la tâche suivante de TODO.md, et dire s'il faut ouvrir une nouvelle session.
- Repères (modèles de novembre 2026) :
  - **Sonnet 5.5, niveau par défaut** : tâche bien décrite (un composant, un test, une petite correction, mise à jour de TODO.md).
  - **Opus 5.5, high ou xhigh** : plan d'un jalon, logique délicate de `src/domain/` (arbre de répertoire, PGN avec variantes, ts-fsrs), bug que Sonnet n'a pas résolu.
  - **`opusplan`** : Opus pour le plan, Sonnet pour l'exécution ; adapté aux tâches qui touchent plus de 3 fichiers.
  - **Fable** : seulement si Opus a échoué sur une longue tâche en plusieurs étapes (le plus cher).
  - Monter de modèle si Claude avait le bon contexte et s'est quand même trompé ; monter l'effort s'il a sauté un fichier ou n'a pas lancé les tests ; redescendre quand le travail redevient routinier.
- **Session** : le dire clairement en fin de réponse, sous la forme `🔄 Session : …`
  - **Nouvelle session (`/clear`)** : tâche terminée et committée, ou changement de sujet.
  - **`/compact`** : session longue et tâche pas finie ; proposer la consigne, par ex. `/compact garde la tâche en cours, les fichiers modifiés et les décisions prises`.
  - Signaler une compression automatique et rappeler où on en est ; prévenir aussi quand la barre d'état passe au rouge (contexte ≥ 75 %).
- Ne jamais inventer un pourcentage de contexte : la barre d'état et `/context` font foi.

## Contexte
Appli desktop Windows d'entraînement aux ouvertures d'échecs. Projet perso et portfolio, repo GitHub public pour que d'autres puissent tester.
Développeur : étudiant en informatique en alternance. Niveau React intermédiaire (un devoir React fait), débutant en Rust et Tauri, débutant aux échecs (< 1000 Elo).
Temps : 2 à 4 h par semaine, pas de deadline.

## Objectif
Saisir des répertoires d'ouvertures (Blancs et Noirs) avec plusieurs variantes. En entraînement, le bot joue un coup adverse du répertoire et l'utilisateur doit jouer le coup prévu.
C'est réussi quand l'utilisateur s'en sert au quotidien.

## Fonctionnalités v1
- Répertoires séparés par couleur (Blancs / Noirs), plusieurs répertoires possibles
- Éditeur : jouer les coups sur l'échiquier, revenir en arrière, créer une variante, supprimer une branche
- Import et export PGN avec variantes
- Entraînement : le bot joue les coups adverses ; mauvais coup = refusé et nouvel essai ; après 2 échecs, la solution s'affiche
- Répétition espacée par position à jouer : les lignes ratées reviennent plus souvent
- Stockage local en JSON, sans compte

## Hors périmètre v1
Partie complète contre un moteur, explications par LLM (v2), mobile, comptes et synchro.
Bonus v2 : import d'une étude Lichess.
Les transpositions (même position atteinte par deux ordres de coups) sont ignorées en v1 : chaque branche est indépendante.

## Stack
- Tauri 2 (le moins de Rust possible, la logique est en TypeScript)
- React + TypeScript strict + Vite
- chess.js : règles, coups légaux, FEN et SAN
- react-chessboard : affichage de l'échiquier
- Parsing PGN avec variantes : @mliebelt/pgn-parser (Apache-2.0), importé uniquement dans src/domain/pgnImport.ts ; export PGN écrit à la main
- ts-fsrs : algorithme de répétition espacée
- Stockage : plugin Tauri (store ou fs), fichier JSON
- Tests : Vitest pour la logique

## Architecture
- src/domain/ : logique pure, sans React ni Tauri (arbre de répertoire, choix de ligne, révisions), testée avec Vitest
- src/features/ : repertoires/, editor/, pgn/, training/
- src/storage/ : seule couche qui parle à Tauri ; repli localStorage pour développer dans le navigateur
- src-tauri/ : Rust, n'y toucher que si nécessaire
- Modèle : un répertoire = { id, nom, couleur, racine } ; un nœud = { san, fen, enfants[], commentaire? } ; une carte de révision par nœud où c'est à l'utilisateur de jouer

## Rôle de Claude
- Claude écrit le code et explique ce qu'il fait : à la fin de chaque tâche, résumer en quelques lignes ce qui a changé et pourquoi, et expliquer les notions nouvelles (Rust, Tauri, répétition espacée)
- Découper en petites tâches qui tiennent dans une session de 1 à 2 h ; l'appli doit toujours compiler à la fin
- Avant une tâche qui touche plus de 3 fichiers, proposer un plan court et attendre mon accord
- Mettre à jour TODO.md à la fin de chaque tâche (cocher, noter ce qui a été découvert)
- Ne rien ajouter hors périmètre v1 sans me demander ; noter les idées dans la section « Plus tard » de TODO.md
- Justifier chaque nouvelle dépendance en une phrase
- Répondre en français ; code, noms et messages de commit en anglais

## Conventions
- TypeScript strict, pas de any
- Composants fonctionnels et hooks ; état global seulement si nécessaire (Zustand)
- Commits au format Conventional Commits (feat:, fix:, refactor:, test:, docs:, chore:)
- Une branche par jalon, merge sur main quand le jalon marche
- Commandes : npm run tauri dev (lancer), npm run test (tests), npm run tauri build (installeur Windows)
- Après l'installation de Rust, ouvrir un nouveau terminal pour que cargo soit dans le PATH
