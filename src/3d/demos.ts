import { getRoutine } from "../data/program";
import type { Seance } from "../types";

/**
 * Geste 3D (fichier de public/3d/gestes) par variante, ou par mouvement d'échauffement.
 * Une machine différente n'est jamais montrée avec le mauvais geste.
 */
const GESTES: Record<string, string> = {
  // Salle, haut du corps
  "cable-pullover-act": "straight-arm-pulldown",
  "pullover-elastique": "pullover-elastique",
  "tg-vertical": "dual-handle-lat-pulldown",
  "hs-pulldown": "dual-handle-lat-pulldown",
  "poulie-haute-uni": "kneeling-single-arm-high-pulley-row",
  "hs-incline": "leverage-incline-chest-press",
  "tg-incline": "leverage-incline-chest-press",
  "halt-incline": "incline-dumbbell-bench-with-palms-facing-in",
  "tg-lowrow": "leverage-iso-row",
  "hs-row": "leverage-iso-row",
  "row-cable": "seated-cable-rows",
  "row-halt-uni": "one-arm-dumbbell-row",
  "tg-shoulder": "machine-shoulder-military-press",
  "hs-shoulder": "machine-shoulder-military-press",
  "halt-shoulder-neutre": "developpe-assis-neutre",
  "face-pull-corde": "face-pull",
  "face-pull-corde-d": "face-pull",
  "face-pull-elastique": "face-pull-elastique",
  "face-pull-elastique-d": "face-pull-elastique",
  "rot-cable": "external-rotation-with-cable",
  "rot-cable-d": "external-rotation-with-cable",
  "rot-elastique": "external-rotation-with-band",
  "rot-elastique-d": "external-rotation-with-band",
  "cable-lat": "cable-lateral-raise",
  "halt-lat": "side-lateral-raise",
  "scaption-halt": "scaption",
  "scaption-halt-d": "scaption",
  "scaption-elastique": "scaption-elastique",
  "tg-chestpress": "leverage-chest-press",
  "hs-bench": "leverage-chest-press",
  "halt-plat-neutre": "dumbbell-bench-press-with-neutral-grip",
  "poulie-haute-uni-o": "one-arm-lat-pulldown",
  "hs-pulldown-uni": "one-arm-lat-pulldown",
  "tg-pec": "butterfly",
  "cable-fly": "cable-crossover",
  "row-cable-large": "rowing-barre-large",
  "tg-lowrow-large": "low-row-large",

  // Bras et avant-bras
  "hammer-halt": "hammer-curls",
  "hammer-cable": "cable-hammer-curls-rope-attachment",
  "pushdown-rope": "triceps-pushdown-rope-attachment",
  "curl-incline": "incline-dumbbell-curl",
  "curl-poulie-basse": "standing-biceps-cable-curl",
  "elastique-doigts": "doigts-elastique",
  "reverse-ez": "reverse-barbell-curl",
  "wrist-halt": "palms-up-dumbbell-wrist-curl-over-a-bench",
  "rwrist-halt": "palms-down-dumbbell-wrist-curl-over-a-bench",
  "farmer-d": "farmer-hold",
  "hang-d": "dead-hang",
  "pinch-d": "pince-disque",

  // Jambes, sauts, tronc
  "sautillements-std": "sautillements",
  "equilibre-std": "equilibre",
  "cmj-std": "freehand-jump-squat",
  "cmj-box": "front-box-jump",
  "elan-box": "front-box-jump",
  "elan-std": "saut-elan",
  "bonds-std": "lateral-bound",
  "pas-chasses": "pas-chasses",
  "tg-legpress": "leg-press",
  hack: "hack-squat",
  goblet: "goblet-haltere",
  "tg-legcurl": "seated-leg-curl",
  "prone-curl": "lying-leg-curls",
  "rdl-halt-leger": "dumbbell-romanian-deadlift",
  "tg-calf": "standing-calf-raises",
  "calf-presse": "calf-press-on-the-leg-press-machine",
  "calf-pdc": "mollets-marche",
  "calf-halt": "mollets-une-jambe-haltere",
  "bulgare-halt": "split-squat-with-dumbbells",
  "bulgare-pdc": "bulgare-poids-du-corps",
  "fente-arriere-halt": "dumbbell-rear-lunge",
  "split-squat-sol": "split-squat-sol",
  "ext45-std": "hyperextensions-back-extensions",
  "pont-fessier-sol": "butt-lift-bridge",
  "pallof-cable": "pallof-press",
  "pallof-elastique": "pallof-elastique",
  "planche-lat-std": "side-bridge",
  "planche-lat-genoux": "planche-laterale-genoux",

  // Maison
  "m-squat-sveltus15": "squats-with-bands",
  "m-squat-pdc": "bodyweight-squat",
  "m-hip-thrust-sveltus15": "hip-thrust-elastique",
  "m-hip-thrust-pdc": "butt-lift-bridge",
  "m-fente-arriere-v2": "bodyweight-reverse-lunge",
  "m-fente-bulgare-v2": "bulgare-poids-du-corps",
  "m-kickback-bande": "kickback-elastique",
  "m-pas-lat-bande": "pas-lateraux-elastique",
  "m-planche-v2-std": "plank",
  "m-planche-c-std": "plank",
  "m-rdl-sveltus15": "rdl-elastique",
  "m-pull-through-bande": "pull-through-elastique",
  "m-nordic-pdc": "floor-glute-ham-raise",
  "m-leg-curl-bande": "leg-curl-sol",
  "m-pont-uni-std": "single-leg-glute-bridge",
  "m-abduction-bande": "abduction-sol",
  "m-planche-lat-std": "side-bridge",
  "m-planche-lat-genoux": "planche-laterale-genoux",
  "m-dead-bug-std": "dead-bug",
  "m-tirage-bande": "tirage-elastique",
  "m-rowing-sveltus10": "rowing-elastique",
  "m-dev-sveltus10": "shoulder-press-with-bands",
  "m-face-pull-bande": "face-pull-elastique",
  "m-rot-ext-sveltus10": "external-rotation-with-band",
  "m-pallof-sveltus10": "pallof-elastique",
  "m-equilibre-v2-std": "equilibre",

  // Échauffements
  "cardio-h": "rowing-stationary",
  "cardio-j": "bicycling-stationary",
  "cardio-o": "bicycling-stationary",
  "dislocations-h": "dislocations-elastique",
  "dislocations-o": "dislocations-elastique",
  "tirage-scapulaire": "tirage-scapulaire",
  balanciers: "balanciers",
  "mobilite-hanches": "balanciers",
  "equilibre-j": "equilibre",
  "sautillements-j": "sautillements",
  "sauts-progressifs": "freehand-jump-squat",
  "rot-ext-o": "external-rotation-with-band",
  "squats-pdc": "bodyweight-squat",
  "abduction-echauff": "abduction-sol",
  "rotations-epaules": "cercles-epaules",
  "face-pull-leger": "face-pull-elastique",
  "chat-vache": "chat-vache"
};

/** Même variante, mais une jambe à la fois à cette étape du programme. */
const UN_COTE: Record<string, string> = { "calf-pdc": "mollets-une-jambe" };

export const getGeste = (id: string, parCote = false): string | undefined => (parCote && UN_COTE[id]) || GESTES[id];

export const TOUS_LES_GESTES = [...new Set([...Object.values(GESTES), ...Object.values(UN_COTE)])].sort();

/** Échauffement, puis toutes les variantes : une machine peut être prise. */
export const gestesDeLaSeance = (seance: Seance): string[] => [
  ...new Set(
    [
      ...(getRoutine(seance.routineId)?.items.map((i) => getGeste(i.id)) ?? []),
      ...seance.exercices.flatMap((e) => e.variantes.filter((v) => !v.interdit).map((v) => getGeste(v.id, e.parCote)))
    ].filter((g) => g !== undefined)
  )
];

const DOSSIER = `${import.meta.env.BASE_URL}3d/`;
export const CORPS = `${DOSSIER}homme.glb`;
export const urlGeste = (geste: string) => `${DOSSIER}gestes/${geste}.glb`;

/** Charge d'avance le corps et les gestes, pour les retrouver sans réseau en salle. */
export async function preparerGestes(gestes: string[]): Promise<void> {
  // Sans service worker actif, rien ne serait gardé : autant ne pas télécharger.
  if (!("caches" in window) || !navigator.serviceWorker?.controller) return;
  for (const url of [CORPS, ...gestes.map(urlGeste)]) {
    try {
      if (!(await caches.match(url))) await fetch(url);
    } catch {
      return; // Plus de réseau : la fiche de conseils suffit.
    }
  }
}
