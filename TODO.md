# TODO — opening-trainer

Application de bureau (Tauri 2, React, TypeScript) pour réviser son répertoire d'ouvertures aux échecs.
La logique métier va dans `src/domain/`.

Liste de départ proposée à partir de CLAUDE.md : à ajuster avant de commencer le jalon 1.

## Jalon 0 — Mise en place

- [x] Prérequis Tauri (C++ Build Tools, Rust stable-msvc, Node LTS, WebView2)
- [x] Squelette Tauri 2 + React + TypeScript
- [ ] Remplacer la page d'exemple par une page vide de l'application
- [ ] Ajouter les tests unitaires (Vitest) et un script `npm test`

## Jalon 1 — Domaine

- [ ] Plan du jalon (périmètre, types, format de stockage)
- [ ] Arbre de répertoire (coups, variantes, transpositions)
- [ ] Import PGN avec variantes
- [ ] Planification des révisions avec ts-fsrs

## Jalon 2 — Interface

- [ ] Échiquier interactif
- [ ] Session d'entraînement
- [ ] Sauvegarde locale du répertoire et de la progression
