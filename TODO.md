# TODO — opening-trainer

## Reprise
- **18/12/2026** — Branche `j5-spaced-repetition`, J5 T3 faite : mode révision dans `training.ts` (`startReview`, `nextReviewLine`, notation dans `playUserMove`), `useTraining` charge le planificateur et enregistre les cartes, écran « Révisions du jour terminées » puis entraînement libre. 326 tests verts, `tsc` et `npm run build` OK. Prochaine tâche : **J5 T4** (compteur « à réviser aujourd'hui » dans la liste et l'éditeur, puis tests manuels de la T3 et de la T4 dans l'appli de bureau, merge). Modèle conseillé : Sonnet 5.5, niveau par défaut.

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
Décisions :
- Deux écrans sans routeur : `App` garde `openId` (`null` = liste, sinon éditeur), bouton « ← Répertoires » pour revenir
- État : hook `useRepertoires()` dans `App` (répertoires, chargement, sauvegarde), passé par props ; position courante (`path`), orientation et promotion en attente en état local de l'éditeur ; ni contexte ni Zustand (à revoir au J4/J5)
- Sauvegarde après chaque modification, sans délai, une écriture à la fois (la dernière version en attente est écrite quand la précédente finit) : `src/storage/saveQueue.ts`, via `saveRepertoires`
- Chargement raté : appli en lecture seule (création, renommage, suppression et coups désactivés) avec un message qui explique pourquoi
- Les id des répertoires sont générés avec `crypto.randomUUID()` dans le hook, hors du domaine
- Confirmations de suppression dans la page, pas `window.confirm`

- [x] T1 — Chargement et sauvegarde automatique : `saveQueue.ts` + tests, hook `src/features/repertoires/useRepertoires.ts` (charger, créer, modifier, supprimer, statut, lecture seule si chargement raté), liste minimale (noms + création), indicateur « Enregistré / Enregistrement… / erreur », suppression de StorageDebug
  - À tester : créer un répertoire Blancs et un Noirs, relancer `npm run tauri dev` → toujours là ; `repertoires.json` les contient ; « Enregistré » s'affiche ; avec un fichier corrompu, message + création désactivée
- [x] T2 — Liste complète et navigation : `RepertoireList` (sections Blancs/Noirs, renommer, supprimer avec confirmation, nom vide refusé), `openId` dans `App`, écran éditeur avec titre et bouton retour
  - À tester : ouvrir un répertoire puis revenir ; renommer et supprimer → persistant après relance ; annuler une suppression ne supprime rien ; en lecture seule, boutons désactivés
- [x] T3 — Éditeur relié à l'arbre : `BoardEditor` reçoit `repertoire` + `onChange` ; état `path` ; jouer = `addMove` ; Début / ← / → (première suite) et flèches du clavier ; orientation initiale = couleur du répertoire ; ligne courante (helper pur `lineAt(root, path)` testé, réutilise `MoveList`)
  - À tester : 1.e4 e5 2.Nf3, revenir d'un coup, 2.Bc4 → après relance les deux suites existent ; coup illégal refusé ; rejouer un coup existant ne crée pas de doublon ; un répertoire Noirs s'ouvre côté Noirs ; en lecture seule, on navigue mais on ne peut pas jouer de nouveau coup
- [x] T4 — Arbre des variantes et suppression de branche : helper pur pour les numéros de coup (« 1. », « 1… », d'après le FEN du parent) + tests ; `VariationTree` (ligne principale en ligne, variantes indentées, clic = aller à la position, position courante surlignée) ; « Supprimer cette branche » avec confirmation, retour au parent
  - À tester : 2.Nf3 et 2.Bc4 apparaissent en variantes ; cliquer un coup place l'échiquier ; branche supprimée, aussi après relance ; racine impossible à supprimer
- [x] T5 — Finitions et merge : mise en page (échiquier à gauche, arbre à droite), états vides, saisie à la main de la Caro-Kann de docs/exemples, TODO.md, merge `j2-editor` → `main`
  - À tester : parcours complet créer → saisir → variantes → supprimer → relancer, sans erreur dans la console

## J3 — Import et export PGN
Décisions :
- Parser : @mliebelt/pgn-parser (Apache-2.0). chessops est écarté : sa licence GPL-3.0-or-later ne convient pas à ce repo MIT. L'export sera écrit à la main (T2)
- Import dans un nouveau répertoire (nom et couleur choisis) ou fusion dans un répertoire existant
- Plusieurs parties dans un PGN : toutes fusionnées dans le même répertoire
- Coup illégal ou ambigu, PGN mal formé, PGN sans aucun coup, position de départ personnalisée ou variante d'échecs : tout l'import est refusé avec un message, rien n'est modifié
- Plusieurs coups pour moi dans une même position : accepté et signalé
- Commentaires conservés ; annotations (!, ?, $n) et flèches abandonnées
- Import et export par fichier et par copier-coller ; l'export vers un fichier utilisera le plugin dialog de Tauri (T3)

- [x] T1 — Logique d'import, sans interface : `playSan` (game.ts), `addMoveBySan`, `setCommentIfMissing` et `positionsWithSeveralMoves` (repertoire.ts), `importPgn` (nouveau `src/domain/pgnImport.ts`, seul à importer le parser) + tests (docs/exemples, variantes imbriquées, fusion, commentaires, roques en zéros, chaque refus)
- [x] T2 — Export et aller-retour, sans interface : `exportPgn` (nouveau `src/domain/pgnExport.ts`, écrit à la main) + tests (texte exact, export → import → export identique) ; message du coup nul corrigé
- [x] T3 — Interface : import (nouveau répertoire depuis la liste, fusion depuis l'éditeur) par collage ou fichier `.pgn`, compte rendu avec les positions à plusieurs coups ; export (copier, enregistrer dans un fichier avec le plugin dialog). Panneaux dans `src/features/pgn/`, enregistrement dans `src/storage/pgnFile.ts`
  - À tester dans l'appli de bureau (`npm run tauri dev`) :
    - « Exporter en PGN » puis « Enregistrer dans un fichier » : la fenêtre propose le nom du répertoire en `.pgn` ; « Annuler » ne crée rien et n'affiche rien
    - Enregistrer hors du dossier de l'appli (Bureau, Documents) : « Fichier enregistré. », le fichier s'ouvre avec le bon texte ; recommencer sur le même fichier pour le remplacer
    - Un nom avec des accents ou des caractères interdits (`Défense : "Caro"`) donne un nom de fichier correct
    - « Copier » puis coller dans le Bloc-notes
    - « Choisir un fichier » : la fenêtre filtre les `.pgn`, la zone se remplit, les accents des commentaires sont corrects ; le même fichier peut être choisi deux fois
    - Importer le fichier exporté dans un nouveau répertoire, relancer l'appli : tout est toujours là
    - Aucune erreur dans la console (clic droit → Inspecter)
- [x] T4 — Vérifications et merge `j3-pgn` → `main` : tests manuels dans l'appli de bureau (liste ci-dessus) et ouverture d'un export dans une étude Lichess réussis ; nom de fichier proposé sans espaces consécutives

## J4 — Mode entraînement
Décisions :
- Une ligne = un chemin de la racine à une feuille. Les lignes s'enchaînent dans un ordre aléatoire sans répétition : une ligne ne revient qu'une fois toutes les autres terminées ; un nouveau tour ne commence pas par la ligne qui vient de finir (sauf ligne unique)
- Chaque ligne en cours a une ligne cible : le bot joue ses coups
- Tout coup préparé est accepté. S'il quitte la cible, celle-ci devient la première ligne pas encore vue de la file qui passe par ce coup, sinon une ligne au hasard qui y passe
- Coup légal hors répertoire = échec, nouvel essai ; après 2 échecs, les solutions (tous les coups préparés, celui de la cible en premier) sont données, et il faut jouer un coup préparé pour continuer ; le compteur repart à 0 à la position suivante. Un coup illégal ne compte pas
- La ligne finit sur une feuille (coup du bot ou le mien) : la ligne réellement jouée est marquée vue ; la suivante démarre par une action explicite, après un message
- Pour un répertoire Noirs, le bot commence ; un répertoire sans coup ne lance pas d'entraînement ; le hasard est injecté (`random`, `Math.random` par défaut)
- Boutons « S'entraîner » dans la liste et dans l'éditeur
- Après 2 échecs, tous les coups préparés de la position sont montrés par des flèches, puis l'utilisateur en joue un
- Les commentaires de mon dernier coup et de la réponse du bot restent affichés jusqu'à mon coup suivant (avant mon premier coup : depuis la position initiale)
- Le bot répond après environ 0,5 s
- Toujours tout le répertoire en v1 ; rien n'est enregistré au J4

- [x] T1 — Logique d'entraînement : `src/domain/training.ts` (`startTraining`, `playBotMove`, `playUserMove`, `nextLine`) + tests ; `moveSquares` (game.ts) et `repertoireSide` (repertoire.ts)
- [x] T2 — Interface d'entraînement : `src/features/training/` (`useTraining`, `TrainingScreen`, `TrainingPanel`), boutons « S'entraîner », écran liste / éditeur / entraînement dans `App` ; `leftTarget`, `newRound`, `roundProgress` et `FAILURES_BEFORE_SOLUTION` (training.ts) + tests
  - À tester dans l'appli de bureau (`npm run tauri dev`) :
    - « S'entraîner » est grisé pour un répertoire sans coup (infobulle), dans la liste et dans l'éditeur ; « Quitter » revient à l'écran de départ
    - Blancs : jouer une ligne entière ; le bot répond après environ une demi-seconde ; « Ligne terminée », la ligne jouée, puis Entrée lance la suivante
    - Noirs : échiquier retourné, le bot joue le premier coup
    - Pendant que le bot « réfléchit » et en fin de ligne, aucune pièce ne se glisse ; un coup illégal revient sans message
    - Deux coups hors répertoire : « (1/2) » puis « (2/2) », flèche et « Solution : … » ; les flèches disparaissent au coup préparé suivant
    - Dans une position à deux coups préparés : deux flèches et « Solutions : …, … » ; jouer l'un ou l'autre continue
    - Ajouter dans l'éditeur un second coup à ma couleur, puis le jouer à la place du premier : message « pas celui de la ligne prévue »
    - Finir toutes les lignes : « Nouveau tour » et compteur à 0
    - Les commentaires importés d'un PGN (mon coup, puis la réponse du bot) restent affichés jusqu'à mon coup suivant
    - Promotion : le choix s'ouvre, une mauvaise pièce compte comme un échec
    - Quitter pendant que le bot réfléchit ; aucune erreur dans la console (clic droit → Inspecter)
- [x] Le bot joue un coup adverse du répertoire
- [x] Mauvais coup refusé, nouvel essai, solution après 2 échecs
- [x] Fin de ligne : message et ligne suivante
- [x] T3 — Vérifications et merge `j4-training` → `main` : tests manuels de la T2 réussis dans l'appli de bureau

## J5 — Répétition espacée
Décisions :
- Une carte par position où c'est à moi de jouer et où j'ai au moins un coup préparé ; elle est stockée dans le nœud (champ `review`), supprimer une branche supprime ses cartes. Une position sans carte est nouvelle, donc à réviser
- Note automatique : 0 échec = Good, 1 échec = Hard, solution affichée = Again ; Easy n'est jamais donné
- Seule une carte à réviser est notée (les premiers coups reviennent dans chaque ligne)
- « À réviser aujourd'hui » = échéance avant minuit (heure locale)
- La ligne jouée est celle qui contient le plus de cartes à réviser, égalité tranchée au hasard
- Quand rien n'est à réviser : message « Révisions du jour terminées », puis entraînement libre (mode J4) qui n'enregistre rien
- Compteur dans la liste des répertoires et dans l'éditeur

- [x] T1 — Domaine : `src/domain/review.ts` (`createReviewScheduler`, `gradeFor`, `endOfDay`, `hasCard`, `isDue`, `dueCount`, `linesWithDueCount`, `pickDueLine`, `recordReview`) + tests ; champ `review` et `setReviewCard` (repertoire.ts) ; dépendance ts-fsrs
- [x] T2 — Stockage : format JSON v2 avec les cartes (dates en texte ISO, validées à la lecture), conversion des fichiers v1, tests
- [x] T3 — Entraînement : choix des lignes à réviser et notation dans `training.ts`, enregistrement dans `useTraining`, fin des révisions et entraînement libre
  - À tester dans l'appli de bureau (`npm run tauri dev`), à la T4 :
    - « S'entraîner » ouvre les révisions (« Révisions · Blancs ») avec « À réviser aujourd'hui : N » ; pas d'erreur dans la console au chargement de ts-fsrs (clic droit → Inspecter)
    - Coup juste sans échec : N baisse ; après une ligne, la suivante est celle qui a le plus de positions à réviser
    - Position ratée deux fois (solution affichée) : elle revient dans la journée
    - Finir les révisions : « Révisions du jour terminées », puis « Entraînement libre » (« Lignes faites », rien n'est enregistré)
    - Quitter puis relancer : les positions révisées ne reviennent pas ; fermer et rouvrir l'appli : pareil (cartes sauvegardées dans le fichier JSON)
    - Répertoire Noirs : le bot commence aussi en révision
- [ ] T4 — Compteur « à réviser aujourd'hui », tests manuels dans l'appli de bureau, merge `j5-spaced-repetition` → `main`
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
- L'appli n'a plus d'icône d'onglet ; les icônes de src-tauri/icons sont encore celles de Tauri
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
- StorageDebug retiré au J2 (T1) ; il est remplacé par `useRepertoires`, `RepertoireList` et `StorageStatus`
- `useRepertoires` sauvegarde dans un effet qui surveille la liste : chaque nouvelle version est envoyée à la file, sauf celle qui vient d'être chargée (repérée par identité). Pas d'effet de bord dans les fonctions passées à `setState` (React les appelle deux fois en StrictMode), d'où l'id généré avant `setRepertoires`
- `createSaveQueue` est générique et indépendante de Tauri (testée avec une fausse sauvegarde dont on termine les écritures à la main). Statut « Enregistré » seulement à la fin d'une série d'écritures ; une erreur est retentée à la modification suivante
- T5 : les couleurs sont des variables CSS dans `src/index.css`, avec `color-scheme: light` pour que boutons et champs restent clairs sous un thème système sombre
- `npm run tauri add <plugin>` ajoute la dépendance Cargo et npm, l'init dans lib.rs et `<plugin>:default` dans la capability (à restreindre ensuite)
- .claude/launch.json (non commité) lance `npm run dev` pour l'aperçu navigateur de Claude
- T2 : `renameRepertoire` (domaine) retire les espaces et renvoie `null` pour un nom vide ; la liste s'en sert à la fois pour désactiver « Enregistrer » et pour produire la nouvelle version passée à `update`
- T2 : chaque ligne (`RepertoireItem`) a trois modes (vue, renommage, confirmation), avec une `key` différente par mode : sans elle, React réutilise les boutons d'un mode à l'autre et `autoFocus` sur « Annuler » ne s'applique pas
- T2 : en lecture seule la liste est forcément vide (le chargement a raté) ; les boutons Renommer et Supprimer reçoivent quand même `readOnly`
- T2 : l'écran éditeur (`EditorScreen`) affichait encore l'échiquier libre ; relié à l'arbre au T3
- T3 : `lineAt(root, path)` renvoie un `Game` (`startFen` = FEN de la racine) : `MoveList`, `isPromotion` et `sideToMove` servent sans changement
- T3 : « coup déjà présent » se détecte par identité : `addMove` renvoie le même objet répertoire, donc pas d'`onChange` ni de sauvegarde
- T3 : en lecture seule, l'échiquier accepte un coup déjà dans l'arbre (c'est de la navigation) et refuse les nouveaux ; on ne peut pas encore y arriver en vrai (liste vide si le chargement rate), testé avec un `readOnly` forcé temporairement
- T3 : clavier ←, → et Début (`Home`) sur `window`, ignorés dans un champ de saisie (input, textarea, select, contenteditable), avec Ctrl/Alt/Meta ou pendant une promotion. Le bouton « Recommencer » a disparu, remplacé par « Début »
- T3 : `key={open.id}` sur `EditorScreen` (dans `App`) remet à zéro le chemin, l'orientation et la promotion en attente quand on change de répertoire
- T3 : si le chemin courant n'existe plus dans l'arbre, l'éditeur retombe sur la racine (à soigner au T4 : après suppression d'une branche, aller au parent)
- Aperçu navigateur : pour glisser une pièce avec l'outil de Claude, lire la position des cases (`[data-square="e2"]`) à chaque écran, elle bouge quand le texte au-dessus change
- T4 : la structure affichée est calculée par `layoutTree` (domaine, pur) : une liste de coups et de blocs de variantes ; `VariationTree` ne fait que l'afficher. Le composant `Line` s'appelle lui-même pour chaque variante (rendu récursif)
- T4 : le numéro noir (« 2… ») s'écrit au début d'une variante et à la reprise de la ligne après un bloc ; numéros lus dans le FEN du parent (`moveNumberLabel`)
- T4 : le coup courant est gardé visible en ne réglant que `scrollTop` de la boîte de l'arbre (`scrollIntoView` pourrait aussi faire défiler la page)
- T4 : `MoveList` supprimé (remplacé par l'arbre) ; `moveRows` reste dans `game.ts`, testé, sans utilisateur pour l'instant
- T4 : lecture seule non retestée dans le navigateur (le bouton de suppression est désactivé par le code)
- T5 : éditeur en grille à deux colonnes, une seule sous 680 px. L'échiquier suit la hauteur de la fenêtre entre 360 et 480 px (les 140 px retirés dans `BoardEditor.css` sont à revoir si l'en-tête change) ; en dessous, la page défile
- T5 : pour qu'un long arbre n'allonge pas la page, le contenu de la colonne de droite est en `position: absolute` : il remplit la hauteur donnée par la grille sans y contribuer
- T5 : un `ResizeObserver` dans `VariationTree` garde le coup courant visible quand la boîte change de taille (fenêtre, confirmation de suppression)
- T5 : `PromotionPicker` utilise `scrollIntoView({ block: "nearest" })` pour se montrer en entier dans une fenêtre très basse
- T5 : pendant le chargement, `App` n'affiche ni liste ni éditeur ; après un chargement raté, pas de message « aucun répertoire » (mode non retesté dans le navigateur)
- Dans les tests, construire les arbres avec des coups « e2e4 » via `addMove` : chercher un coup par son SAN en essayant toutes les cases est bien trop lent
- J3 T1 : @mliebelt/pgn-parser 1.4.19 n'est publié qu'en UMD mais marche tel quel avec Vite 8 (build et dev) et Vitest ; ses types sont fournis (`ParseTree`), le type d'un coup se déduit par `ParseTree["moves"][number]` sans importer @mliebelt/pgn-types (dépendance indirecte)
- J3 T1 : les types du parser mentent un peu : `nag`, `commentDiag` et `gameComment` valent `null` à l'exécution quand ils sont absents ; le code les lit avec `?.` et `??`
- J3 T1 : le parser réunit les commentaires qui se suivent ; un commentaire écrit avant « 2. » arrive dans `commentAfter` du coup précédent (pas en `commentMove`) ; `commentMove` n'apparaît qu'en début de variante. Un commentaire entre « 2. » et le coup est une erreur de syntaxe
- J3 T1 : le parser réécrit le coup nul `--` en `Z0` (`importPgn` le réaffiche « -- » dans son message depuis T2) ; un SAN impossible comme « Nf9 » est déjà une erreur de syntaxe ; un texte vide donne zéro partie, pas d'erreur
- J3 T1 : `playSan` n'utilise pas `chess.move(san)` : en mode permissif chess.js accepte « -- » et choisit un coup quand le SAN est ambigu ; en mode strict il refuse une désambiguïsation superflue (« Ngf3 »). Il génère seulement les coups de la pièce nommée (`moves({ verbose: true, piece })`) et refuse s'il en reste 0 ou plus d'un
- J3 T1 : ordre des frères à l'import : toute la ligne principale est ajoutée avant les variantes de ses coups, sinon une variante plus profonde écrite avant la suite (`2. Nf3 (2. Nf3 d6) 2... Nc6`) passerait devant
- J3 T1 : le remplacement de `0-0` par `O-O` garde la même longueur de texte, donc les lignes et colonnes des erreurs de syntaxe restent celles du texte saisi
- J3 T1 : le cas « erreur du parser sans position » est testé en remplaçant le parser par `vi.doMock` puis un `import()` dynamique du module
- J3 T2 : limite du parser, non corrigée en v1 : dans « 1. e4 (1. d4) {x} * », le commentaire part sur la racine (perdu si elle en a déjà un)
- J3 T2 : limite du parser, non corrigée en v1 : un commentaire entre deux variantes sœurs, ou à la fin d'une variante après une sous-variante, fait refuser le PGN (comportements figés dans `pgnImport.test.ts`)
- J3 T2 : l'export n'écrit donc jamais de commentaire après une parenthèse fermante, ni entre un numéro et son coup ; un commentaire suit toujours son coup, avant les variantes
- J3 T2 : deux séquences d'un commentaire sont modifiées à l'export, et elles ne peuvent venir que d'un commentaire « ; » importé : « } » devient « ) », et « [% » devient « [ % » (entre accolades, le parser efface la commande ou refuse le PGN)
- J3 T2 : le parser garde tels quels entre accolades les doubles espaces, les retours à la ligne (Windows compris), « { », « ; » et la barre oblique inverse ; l'export ne coupe donc pas les lignes
- J3 T2 : `moveNumberLabel` renvoie « … » (interface) ; l'export le remplace par « ... »
- J3 T3 : plugin dialog ajouté, seul `dialog:allow-save` est autorisé. La portée fs reste `$APPDATA` : `save()` autorise en plus le fichier choisi, jusqu'à la fermeture de l'appli
- J3 T3 : `file.text()` lit en UTF-8 : les accents d'un PGN écrit en Latin-1 (vieux logiciels) seraient abîmés dans les commentaires
- J3 T3 : un `input type="file"` ne signale pas deux fois le même fichier : sa valeur est vidée après chaque choix
- J3 T3 : après un import réussi, le formulaire est remplacé par le compte rendu : le même PGN ne peut pas créer deux répertoires par un double clic
- J3 T3 : dans le navigateur, l'enregistrement est un téléchargement dont l'appli ignore la suite (« Téléchargement lancé. »)
- J3 T3 : dès 680 px, l'en-tête de l'éditeur ne passe plus à la ligne (le nom est coupé par « … ») : sa hauteur fait partie des 140 px de `BoardEditor.css`
- J3 T3 : `BoardEditor` reçoit `sidePanel`, affiché à la place de l'arbre ; l'échiquier reste monté, la position courante est conservée
- J3 T3 : `formatLine` est maintenant dans `moveNumber.ts` ; `insert` (useRepertoires) sert aussi à `create`
- J3 T3 : pas de tests de composants ; l'interface a été vérifiée dans l'aperçu navigateur (copie et téléchargement interceptés)
- J4 T1 : les nœuds ne stockent que `{ san, fen }` ; les cases de la flèche viennent de `moveSquares(fen, san)` (game.ts, SAN canonique)
- J4 T1 : le coup du bot est une action séparée (`playBotMove`) pour que l'interface mette le délai ; une action hors tour renvoie `null` ; un coup illégal renvoie le même objet session ; une promotion sans pièce est illégale (appeler `isPromotion` avant)
- J4 T1 : rien de dérivable n'est stocké : position = `lineAt(root, path)`, total = `listLines(root).length`, tour terminé = `line-over` avec une file vide. La session garde le répertoire tel qu'au démarrage
- J4 T1 : à T2, appeler les actions hors des fonctions passées à `setState` (elles tirent au hasard et il faut lire l'issue du coup)
- J4 T1 : conséquence des règles : si je choisis toujours le même coup dans une position qui en a plusieurs, les lignes des autres coups restent dans la file et le tour ne se termine pas (même après l'affichage de la solution, tout coup préparé est accepté). À observer à l'usage
- J4 T1 : dans les tests, `random = () => 0.999` garde l'ordre des lignes (Fisher-Yates sans échange)
- J4 T2 : `TrainingScreen` réutilise les classes de `BoardEditor.css` (`editor-screen`, `board-editor…`, promotion) : même grille et même taille d'échiquier. À extraire dans une mise en page commune si l'une des deux pages change
- J4 T2 : le coup du bot part d'un effet avec `setTimeout`, annulé par son nettoyage : un seul coup en StrictMode, rien après « Quitter »
- J4 T2 : flèche = `options.arrows` de react-chessboard (`startSquare`, `endSquare`, `color`, une variable CSS convient) ; `allowDrawingArrows: false` empêche d'en dessiner à la main
- J4 T2 : `autoFocus` suffit pour « Ligne suivante », même quand la ligne finit sur un glisser ; un clic ailleurs enlève ce focus
- J4 T2 : une ligne déjà vue et rejouée ne fait pas avancer le compteur « Lignes faites » (même cause que la note T1 sur le tour qui ne finit pas)
- J4 T2 : à 680 px de large, le troisième bouton ne laisse qu'environ 60 px au nom dans l'en-tête de l'éditeur ; à 800 px (taille de la fenêtre au lancement) il tient en entier
- J4 T2 : quitter l'entraînement remonte l'éditeur, qui repart de la position initiale (choix assumé)
- Aperçu navigateur : les répertoires de test peuvent être construits avec `importPgn` en important les modules `/src/domain/…` depuis la console ; sauvegarder puis restaurer la clé `opening-trainer.repertoires`
- J4 correction : `solution` est devenu `solutions` (liste vide avant 2 échecs) ; `currentComments(session)` remonte jusqu'au dernier nœud atteint par un de mes coups (ou la racine), pour que son commentaire survive à la réponse du bot
- J4 correction : react-chessboard identifie une flèche par ses deux cases : deux promotions préparées partagent une seule flèche (sinon clés React en double)
- J4 correction : deux solutions sur la même diagonale (Bc4 et Bb5) se superposent ; les deux pointes restent visibles
- Aperçu navigateur : si `npm run tauri dev` tourne, Vite refuse un second serveur : ouvrir http://localhost:1420 sans le démarrer
- J5 T1 : ts-fsrs 6 (FSRS-7 par défaut) crée son planificateur en asynchrone (`await DefaultScheduler()`, le modèle est chargé à la demande) : `createReviewScheduler` est appelé une fois et le planificateur est passé aux fonctions du domaine, comme `random`
- J5 T1 : une carte ts-fsrs 6 a `dueAt`, `lastReviewAt` (objets `Date`) et un `cardId` obligatoire ; `review()` refuse une carte dont les dates sont du texte (« Expected valid Date fields ») : la T2 doit reconvertir les dates après `JSON.parse`
- J5 T1 : avec les réglages par défaut, une carte nouvelle notée Again revient après 1 min, Hard après environ 14 h, Good après environ 5 jours ; le fuzz (décalage aléatoire des longs intervalles) est désactivé pour des dates reproductibles
- J5 T1 : `review.ts` n'est pas encore importé par l'appli : le build Vite le laisse de côté, le chargement du modèle dans la WebView sera vérifié à la T3
- J5 T2 : `JSON.stringify` écrit seul les `Date` en texte ISO ; à la lecture, `readReviewCard` reconstruit la carte champ par champ (nombres finis, `state` 0 à 3, `scheduleStatus`, `cardId` non vide, dates valides, `lastReviewAt` peut valoir `null`). L'objet construit est typé `ReviewCard` : si ts-fsrs ajoute ou renomme un champ, `tsc` le signale
- J5 T2 : un fichier v1 est lu comme un v2 sans carte (un champ `review` égaré y est ignoré) et réécrit en v2 à la prochaine sauvegarde : pas d'étape de conversion à part
- J5 T3 : une position notée Again (1 min) ou Hard (environ 14 h) peut rester due aujourd'hui (échéance avant minuit) : sa ligne revient dans la même séance, et elle est notée à nouveau. C'est voulu (« les lignes ratées reviennent plus souvent »)
- J5 T3 : ts-fsrs charge son modèle par un import dynamique : le build crée un fichier à part (`dist/assets/fsrs-7-*.js`, chargé par un chemin relatif) ; pas de navigateur dans WSL pour le vérifier, c'est au test manuel de la T4
- J5 T3 : le planificateur n'est pas rangé dans la session (qui reste de simples données) ; `playUserMove` le reçoit avec l'heure dans un paramètre `grading`, comme `random`

## Plus tard
- Import d'une étude Lichess
- Explications des coups par un LLM
- Choisir la langue de l'interface (français ou anglais)
- Modifier les commentaires d'un coup dans l'éditeur (le champ `comment` existe déjà pour l'import PGN)
- Annuler / rétablir dans l'éditeur
- Choisir la ligne principale parmi les variantes (réordonner les frères)
- Thème sombre (pour l'instant le thème clair est imposé, voir `src/index.css`)
- Lire les PGN encodés en Latin-1
- J5 : limite de nouvelles cartes par jour (un gros PGN importé rend toutes les positions « à réviser » le premier jour)
