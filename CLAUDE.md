# Suivi Muscu

PWA personnelle de suivi de musculation (React + Vite, sans backend), utilisée sur iPhone en salle, parfois hors ligne.
Interface et code en français. Un push sur `main` met l'app en ligne ; un commit qui ne touche que `data/` ne redéploie pas.

## Pièges

- `data/` est écrit par l'app depuis le téléphone. Ne jamais y retirer une séance.
- Ne jamais renommer un `id` d'exercice ou de variante dans `src/data/program.ts` : l'historique et les charges y sont rattachés. Un exercice retiré du programme va dans `SEANCES_ARCHIVE` ou `EXERCICES_RETIRES`.
- La sauvegarde GitHub fusionne (`src/sync/fusion.ts`), elle n'écrase pas. Garder cette règle pour tout nouveau champ.
- Le dépôt est public. Tout nouveau champ de `AppData` est privé par défaut : il ne part sur GitHub que s'il est ajouté à `src/sync/filter.ts`.
- `SessionRecord.gene` (gêne après séance) et `separes` restent sur le téléphone. `effort` (Facile / Bien / Trop dur) est publié : l'équipe coach le lit.
- La charge et les répétitions du jour viennent de `src/progression.ts`, règle de l'équipe coach testée dans `tests/seance.test.ts`. Pas de RPE.
- Reprise de janvier 2027 : `src/data/plan.ts` dit ce que chaque semaine (1 à 9, depuis le 4 janvier) change aux séances ; ses paliers passent avant la règle générale. Pour afficher une séance, passer par `seanceDuJour`, pas `getSeance`. Testé dans `tests/plan.test.ts`.
- `superset` : même groupe et exercices voisins = enchaînés avec un seul repos. `optionnel` : placé en fin de séance, jamais compté comme sauté.
- Fiche de conseils : prise et geste ne valent que pour la variante de rang 1. Une démo 3D est rattachée à une variante (`src/3d/demos.ts`), pas à un exercice.
- Toute variante proposée et tout mouvement d'échauffement ont un geste 3D dans `src/3d/demos.ts` (testé). Nouveau geste : voir `outils/3d/README.md`. Si un `.glb` change, changer aussi le nom du cache dans `vite.config.ts`.
- Écran de séance = une fiche (choix de Gianni, janvier 2027) : sombre, compacte, une seule action principale en bas, toute la séance listée dessous. Pas de gros caractères ni d'infos répétées.
- Tout exercice d'une séance active a un repère dans `src/data/muscles.ts` (image du muscle, nom court, prise de la variante de rang 1).
- Un brouillon de séance peut survivre à une mise à jour du programme : passer par `reconcilierBrouillon`, ne pas associer par position.
- Les dates sont stockées en UTC et affichées en heure locale (`src/dates.ts`).

## Vérifier

`npm test` puis `npm run build`. Pour l'interface, regarder le résultat au format iPhone (390 × 664), en thème sombre et clair.
