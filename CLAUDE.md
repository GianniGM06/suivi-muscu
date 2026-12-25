# Suivi Muscu

PWA personnelle de suivi de musculation (React + Vite, sans backend), utilisée sur iPhone en salle, parfois hors ligne.
Interface et code en français. Un push sur `main` met l'app en ligne ; un commit qui ne touche que `data/` ne redéploie pas.

## Pièges

- `data/` est écrit par l'app depuis le téléphone. Ne jamais y retirer une séance.
- Ne jamais renommer un `id` d'exercice ou de variante dans `src/data/program.ts` : l'historique et les charges y sont rattachés. Un exercice retiré du programme va dans `SEANCES_ARCHIVE` ou `EXERCICES_RETIRES`.
- La sauvegarde GitHub fusionne (`src/sync/fusion.ts`), elle n'écrase pas. Garder cette règle pour tout nouveau champ.
- Le dépôt est public. Tout nouveau champ de `AppData` est privé par défaut : il ne part sur GitHub que s'il est ajouté à `src/sync/filter.ts`.
- Un brouillon de séance peut survivre à une mise à jour du programme : passer par `reconcilierBrouillon`, ne pas associer par position.
- Les dates sont stockées en UTC et affichées en heure locale (`src/dates.ts`).

## Vérifier

`npm test` puis `npm run build`. Pour l'interface, regarder le résultat au format iPhone (390 × 664), en thème sombre et clair.
