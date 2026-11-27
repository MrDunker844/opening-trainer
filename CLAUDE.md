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
