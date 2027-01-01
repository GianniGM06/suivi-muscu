# Suivi Muscu 🏋️

PWA personnelle de suivi de musculation — Programme v5, septembre 2026 (1 Haut du corps · 2 Bras · 3 Jambes volley · + Optionnelle).
Mobile-first (iPhone), français, hors ligne, sans compte, sans backend. Sauvegarde manuelle vers GitHub.

**Confidentialité** : gênes, notes libres et toute donnée personnelle restent sur le téléphone.
Seuls séances, charges et tests (non sensibles) partent dans `data/suivi.json` du dépôt public,
après passage par un filtre vérifié par test unitaire (`tests/filter.test.ts`).

---

## 1. Installation locale

Prérequis : [Node.js](https://nodejs.org) ≥ 18.

```bash
cd suivi-muscu
npm install
npm run dev        # ouvre http://localhost:5173/suivi-muscu/
npm test           # vérifie notamment le filtre de confidentialité
npm run build      # build de production dans dist/
```

## 2. Création du dépôt GitHub

1. Sur github.com : **New repository** → nom : `suivi-muscu` → **Public** → sans README (le nôtre existe déjà).
2. Dans le dossier du projet :

```bash
git init
git add .
git commit -m "Suivi Muscu v1"
git branch -M main
git remote add origin https://github.com/GianniGM06/suivi-muscu.git
git push -u origin main
```

> Si tu choisis un autre nom de dépôt, change aussi `base` dans `vite.config.ts`
> (et `start_url`/`scope` du manifest, même fichier) : ils doivent être `/<nom-du-repo>/`.

## 3. Activer GitHub Pages

1. Sur le dépôt : **Settings → Pages**.
2. **Source** : sélectionne **GitHub Actions**.
3. Le workflow `.github/workflows/deploy.yml` se lance à chaque push sur `main` (il ignore les
   commits qui ne touchent que `data/` — les sauvegardes de l'app ne redéploient pas le site).
4. Après ~2 min, l'app est sur : `https://GianniGM06.github.io/suivi-muscu/`

## 4. Installer l'app sur l'iPhone

1. Ouvre l'URL dans **Safari**.
2. Bouton **Partager** → **Sur l'écran d'accueil** → **Ajouter**.
3. L'app se lance en plein écran et fonctionne hors ligne après le premier chargement.

## 5. Créer le token GitHub (droits minimaux)

1. GitHub → avatar → **Settings** → **Developer settings** → **Personal access tokens** →
   **Fine-grained tokens** → **Generate new token**.
2. **Token name** : `suivi-muscu-iphone` · **Expiration** : 90 jours (recommandé).
3. **Repository access** : **Only select repositories** → coche uniquement `suivi-muscu`.
4. **Permissions → Repository permissions** : **Contents : Read and write**. Rien d'autre.
5. **Generate token** et copie-le immédiatement (il ne sera plus affiché).

⚠️ Ce token ne doit jamais être collé ailleurs que dans les Réglages de l'app (ni dans le code,
ni dans un fichier du dépôt, ni dans une conversation).

## 6. Configurer l'app

Dans l'app : **Réglages → Sauvegarde GitHub** :

| Champ | Valeur |
|---|---|
| Identifiant GitHub | `GianniGM06` |
| Dépôt | `suivi-muscu` |
| Branche | `main` |
| Chemin du fichier | `data/suivi.json` |
| Token | colle le token (masqué après enregistrement) |

Le token est stocké uniquement dans le stockage local du téléphone.

## 7. Premier push de données

1. Termine une séance (ou va sur l'accueil) → **☁️ Sauvegarder sur GitHub**.
2. Vérifie sur GitHub que `data/suivi.json` est apparu, avec un commit du type
   `suivi: séance C — 2026-08-03 18:42`.
3. Ouvre le fichier et vérifie qu'il ne contient **ni gêne, ni note, ni token** (il ne peut pas :
   le filtre est testé, mais vérifier une fois soi-même est une bonne habitude).

## 8. Révoquer le token (si perte du téléphone ou doute)

GitHub → **Settings → Developer settings → Fine-grained tokens** → `suivi-muscu-iphone` →
**Revoke**. L'app affichera « token invalide ou expiré » à la prochaine sauvegarde ; il suffit
d'en régénérer un et de le recoller dans les Réglages.

## 9. Sauvegarde et restauration

- **Réglages → Export JSON complet** : toutes les données locales (SANS le token). À faire
  chaque mois — l'app te le rappelle. Stocke le fichier dans iCloud/Fichiers.
- **Nouveau téléphone ou données perdues** : remplis Réglages → Sauvegarde GitHub, puis touche
  **Restaurer depuis GitHub** à l'accueil. Les notes et gênes, jamais envoyées, ne reviennent que par un export JSON complet.
- **Réglages → Importer un JSON** : aperçu puis **Fusionner** (ajoute ce qui manque) ou
  **Remplacer** (écrase tout ; la config GitHub actuelle est conservée).
- **Export CSV** : séances + charges de référence, pour Excel.
- **Copier le bilan pour Claude** : résumé Markdown concis (gênes agrégées uniquement, jamais de
  détails médicaux) à coller dans la conversation avec ton coach.

---

## Checklist de test iPhone

Après déploiement, vérifier dans Safari puis dans l'app installée :

- [ ] L'app se charge à l'URL Pages, puis **en mode avion** après un premier chargement.
- [ ] Installation écran d'accueil : icône correcte, lancement plein écran (standalone).
- [ ] Accueil : la prochaine séance est en grand, les autres en dessous.
- [ ] Ouvrir une séance : tous les exercices sont visibles, l'échauffement passe en premier.
- [ ] Valider une série avec le gros bouton → le repos démarre seul ; en duo, seulement après le deuxième exercice.
- [ ] Toucher un autre exercice (machine prise) → il s'ouvre ; l'exercice laissé revient ensuite.
- [ ] Toucher une série → charge et répétitions se règlent ; la charge suit sur les séries restantes.
- [ ] Dernière série d'un exercice → « Facile / Bien / Trop dur » s'affiche pendant le repos.
- [ ] « Geste 3D » (tirage vertical, presse) : le modèle bouge et tourne au doigt, y compris hors ligne après une première ouverture.
- [ ] Verrouiller l'écran 1 min pendant un repos → au retour, le temps restant est correct.
- [ ] Quitter l'app en pleine séance → « Reprendre » depuis l'accueil.
- [ ] Terminer sans faire l'exercice optionnel → il n'apparaît pas comme sauté.
- [ ] Bilan : la gêne notée reste sur le téléphone, absente de `data/suivi.json`.
- [ ] Sauvegarder sur GitHub → commit visible → contenu de `data/suivi.json` sans champ sensible.
- [ ] Couper le réseau → sauvegarder → message d'erreur réseau propre → réessayer avec réseau.
- [ ] Progrès : séances par semaine, charges par machine, historique, saisie d'un test dead hang.
- [ ] Réglages : export JSON complet téléchargé ; l'ouvrir et vérifier `"token": ""`.
- [ ] Mode sombre/clair suivent le réglage, contraste lisible en salle.

## Structure du projet

```
suivi-muscu/
├── .github/workflows/deploy.yml   # déploiement GitHub Pages
├── index.html
├── vite.config.ts                 # base /suivi-muscu/ + manifest PWA
├── public/icons/                  # icônes PWA + apple-touch-icon
├── src/
│   ├── data/program.ts            # LE PROGRAMME (fichier éditable, séparé de la logique)
│   ├── types.ts                   # modèle de données + type du payload public
│   ├── data/conseils.json         # prise, geste et sensation à chercher, par exercice
│   ├── seance.ts                  # déroulé : duos, série suivante, repos, clôture
│   ├── progression.ts             # charge et répétitions du jour, depuis l'historique
│   ├── 3d/                        # quel geste 3D pour quelle variante (fichiers : public/3d)
│   ├── storage.ts                 # localStorage versionné (schemaVersion)
│   ├── sync/filter.ts             # filtre de confidentialité (testé)
│   ├── sync/github.ts             # API GitHub Contents : SHA, conflits, erreurs
│   ├── export/exports.ts          # JSON / CSV / bilan pour Claude
│   ├── hooks/useTimer.ts          # minuteries par horodatage (fiables après arrière-plan)
│   └── components/                # Home, SessionScreen, SummaryScreen, Suivi, Réglages…
└── tests/filter.test.ts           # garantie : rien de sensible ne part sur GitHub
```

## Limites connues (V1)

- Pas de vibration sur Safari iOS → signal de fin = son et barre de repos en couleur.
- Aucun signal de chrono pendant que l'écran est verrouillé (limite iOS sans notifications).
- La sauvegarde fusionne le téléphone et GitHub : une séance présente d'un seul côté est gardée. Une séance ne peut donc pas encore être supprimée depuis l'app.
- Le dépôt étant public, `data/suivi.json` (séances, charges, tests) est public. Rien d'autre n'y part.

## Crédits

Images de muscles adaptées de [Fitnit Anatomy by Caden Burleson](https://github.com/cadenburleson/fitnit-anatomy),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). BodyParts3D, © The Database Center for Life Science
licensed under CC Attribution 4.0 International.

Corps et gestes 3D de `public/3d/` : [3D Exercise Library](https://github.com/Kevmorales/3d-exercise-library), compressés, et
complétés par des gestes fabriqués sur le même squelette (`outils/3d/`). Leur licence (`public/3d/LICENSE.txt`) interdit de
les revendre ou de les proposer en téléchargement : pour les réutiliser, partir du dépôt d'origine.

*Cette application ne fournit aucun diagnostic médical. En cas de douleur qui persiste ou augmente : professionnel de santé.*

