# Gestes 3D

L'app lit `public/3d/homme.glb` et `public/3d/gestes/*.glb`. Ces fichiers viennent de
[3D Exercise Library](https://github.com/Kevmorales/3d-exercise-library) ou de `gestes.mjs`, qui fabrique les gestes absents
de la bibliothèque : il part d'un geste existant, puis corrige le squelette et le matériel (`moteur.mjs`).

Les mouvements sont calculés, aucun entraîneur ne les a relus : regarder chaque nouveau geste avant de le publier.

## Ajouter un geste

1. Cloner la bibliothèque, chercher le mouvement dans son `exercises.txt`.
2. S'il existe, l'ajouter dans `src/3d/demos.ts`. Sinon, l'écrire dans `gestes.mjs`.
3. Reconstruire, depuis un dossier où `three`, `@gltf-transform/core`, `@gltf-transform/extensions`,
   `@gltf-transform/functions` et `meshoptimizer` sont installés, avec les `.mjs` d'ici copiés dedans :

```
BIBLIOTHEQUE=<clone> SORTIE=/tmp/gestes-3d node gestes.mjs [noms]
node construire.mjs <clone> /tmp/gestes-3d <ce dépôt>
```

4. Changer le nom du cache `gestes-3d-…` dans `vite.config.ts` si un fichier déjà publié a changé.
