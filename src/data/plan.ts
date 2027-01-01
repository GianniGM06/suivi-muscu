// Reprise de janvier 2027 : ce que chaque semaine change au programme de program.ts.
// Source : document « Programme de reprise, janvier 2027 ». Après la semaine 9, le programme normal reprend.

import { debutSemaine } from "../dates";
import type { AppData, Etape, Exercice, Mode, Seance, SeanceId } from "../types";
import { getOrdre, getSeance } from "./program";

export const DEBUT_PLAN = new Date(2027, 0, 4);
export const DERNIERE_SEMAINE = 9;

interface Palier extends Partial<Omit<Etape, "depuis" | "semaineDepuis" | "monte">> {
  /** Première semaine du palier ; il vaut jusqu'au suivant. */
  s: number;
  absent?: boolean;
  series?: number;
  reps?: [number, number];
  /** Semaines où un cran de plus est permis. */
  monteEn?: number[];
  optionnel?: boolean;
  parCote?: boolean;
}

/** Trois paliers de charge : semaines 1-2, 3-5, 6-8. */
const charges = (c1: number | undefined, c2: number, c3: number, puis?: number): Palier[] => [
  { s: 1, charge: c1 },
  { s: 3, charge: c2 },
  { s: 6, charge: c3, puis }
];
const fige = (p: Palier[]): Palier[] => p.map((x) => ({ ...x, hausse: false }));
const sur = (varianteId: string, p: Palier[]): Palier[] => p.map((x) => ({ varianteId, ...x }));

const SI_VOLLEY_VENDREDI = "Si tu as joué hier : 2 séries à 10 kg, sans hausse.";

const PLAN: Record<string, Palier[]> = {
  // Mardi : coiffe, puis bras
  "rot-ext-d": sur("rot-elastique-d", [
    { s: 1, series: 2, charge: 10, hausse: false },
    { s: 5, series: 3, charge: 10, hausse: false },
    { s: 6, series: 3, hausse: false, monteEn: [7] }
  ]),
  "face-pull-d": sur("face-pull-corde-d", [{ s: 1, charge: 5, hausse: false }, { s: 5, charge: 7.5, hausse: false }]),
  "scaption-d": [{ s: 1, charge: 2, hausse: false }, { s: 6 }],
  "hammer-curl": sur("hammer-halt", charges(8, 10, 10, 12)),
  "pushdown-d": charges(7.5, 10, 10, 12.5),
  "curl-etirement": sur("curl-incline", charges(4, 6, 6, 8)),
  "reverse-curl": charges(undefined, 10, 12.5).map((p) => (p.s === 1 ? { ...p, consigne: "Prends la barre la plus légère." } : p)),
  "wrist-curl": charges(4, 6, 8),
  "reverse-wrist-curl": charges(2, 3, 4),
  "grip-long": sur("farmer-d", charges(40, 50, 56, 64)),

  // Mercredi : sauts par étapes, puis force
  "sautillements-b": [{ s: 1, consigne: "Rebonds bas et silencieux, aucun saut maximal." }, { s: 3, absent: true }],
  "equilibre-b": [{ s: 1, series: 3 }, { s: 3, absent: true }],
  cmj: [
    { s: 1, absent: true },
    { s: 3, series: 3, consigne: "À 70 % environ, pas plus haut." },
    { s: 5, series: 3, consigne: "Saut maximal. La première série sert de test : note la hauteur dans Progrès." },
    { s: 6, series: 3, consigne: "Saut maximal. Arrête la série quand la hauteur baisse." },
    { s: 8, series: 4, consigne: "Si tu joues vendredi, passe les trois exercices de sauts." },
    { s: 9, series: 1, consigne: "Test : meilleur de 3 sauts, à noter dans Progrès. Aucun autre saut." }
  ],
  "saut-elan": [{ s: 1, absent: true }, { s: 7, series: 2 }, { s: 8, series: 3 }, { s: 9, absent: true }],
  "bonds-lateraux": [
    { s: 1, absent: true },
    { s: 3, series: 2, consigne: "Petits bonds, réception tenue 2 s." },
    { s: 5, series: 2 },
    { s: 8, series: 3 },
    { s: 9, absent: true }
  ],
  presse: sur("tg-legpress", fige([
    { s: 1, charge: 150, reps: [8, 8], montee: 2 },
    { s: 3, charge: 180, reps: [8, 8], montee: 2 },
    { s: 6, charge: 200, montee: 2 }
  ])),
  "leg-curl": sur("tg-legcurl", fige([
    { s: 1, charge: 20, reps: [12, 12] },
    { s: 3, charge: 25, reps: [12, 12] },
    { s: 6, charge: 30 }
  ])),
  mollets: [
    { s: 1, varianteId: "calf-pdc", hausse: false, reps: [15, 15], consigne: "Sur deux jambes, pause 1 s en haut." },
    { s: 3, varianteId: "calf-pdc", hausse: false, reps: [12, 12], parCote: true, consigne: "Sur une jambe, pause 1 s en haut." },
    { s: 6, varianteId: "tg-calf", hausse: false, consigne: "Avec charge, pause 1 s en haut." }
  ],
  "fente-bulgare": [
    { s: 1, varianteId: "bulgare-pdc", hausse: false },
    { s: 3, varianteId: "bulgare-halt", charge: 10, hausse: false },
    { s: 6, varianteId: "bulgare-halt", charge: 14, hausse: false }
  ],

  // Samedi : haut du corps
  "pullover-activation": sur("cable-pullover-act", fige(charges(10, 12.5, 15))),
  "tirage-vertical": sur("tg-vertical", charges(35, 40, 45, 50).map((p) => ({ ...p, montee: 1 }))),
  "dev-incline": sur("hs-incline", [
    { s: 1, charge: 10, montee: 1 },
    { s: 3, charge: 15, montee: 1 },
    { s: 6, hausse: false, monteEn: [6, 8], montee: 1 },
    { s: 8, hausse: false, monteEn: [8], montee: 1, consigne: SI_VOLLEY_VENDREDI },
    { s: 9, montee: 1 }
  ]),
  rowing: sur("tg-lowrow", charges(15, 20, 25)),
  "dev-epaules": sur("tg-shoulder", [
    { s: 1, charge: 10 },
    { s: 3, charge: 15 },
    { s: 6, hausse: false, monteEn: [7] },
    { s: 8, hausse: false, consigne: SI_VOLLEY_VENDREDI },
    { s: 9 }
  ]),
  "face-pull-h": sur("face-pull-corde", fige(charges(5, 7.5, 7.5))),
  "elev-lat-a": sur("cable-lat", [{ s: 1, charge: 2.5, hausse: false }]),
  "rotation-ext-a": sur("rot-elastique", [{ s: 1, charge: 10, hausse: false }, { s: 6, hausse: false, monteEn: [6, 8] }])
};

/** Semaine du programme (1 à 9). Avant le départ : 1. Après la fin : null. */
export function semaineDuPlan(data: Pick<AppData, "settings">, date: Date): number | null {
  const ecart = Math.round((debutSemaine(date).getTime() - DEBUT_PLAN.getTime()) / (7 * 24 * 3600 * 1000));
  const semaine = Math.max(1, ecart + 1 - (data.settings.semainesRefaites ?? 0));
  return semaine > DERNIERE_SEMAINE ? null : semaine;
}

/** Lundi de la semaine `s`, quand on est en semaine `semaine` à la date donnée. */
function lundi(date: Date, semaine: number, s: number): number {
  const d = debutSemaine(date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * (semaine - s)).getTime();
}

function adapter(exo: Exercice, semaine: number, date: Date): Exercice | null {
  const paliers = (PLAN[exo.id] ?? [{ s: 1 }]).filter((p) => p.s <= semaine);
  const p = paliers[paliers.length - 1];
  if (p.absent) return null;
  const fixe = semaine <= 5 || semaine === DERNIERE_SEMAINE;
  const allegee = semaine <= 2 || semaine === DERNIERE_SEMAINE;
  const series = p.series ?? exo.series;
  return {
    ...exo,
    series: allegee && exo.id !== "equilibre-b" ? Math.min(2, series) : series,
    repsMin: p.reps?.[0] ?? exo.repsMin,
    repsMax: p.reps?.[1] ?? exo.repsMax,
    parCote: p.parCote ?? exo.parCote,
    etape: {
      depuis: lundi(date, semaine, p.s),
      semaineDepuis: debutSemaine(date).getTime(),
      charge: p.charge,
      defaut: paliers.reduce<number | undefined>((c, x) => x.charge ?? c, undefined),
      varianteId: p.varianteId,
      hausse: !fixe && p.hausse !== false,
      baisse: fixe,
      garde: semaine === DERNIERE_SEMAINE,
      puis: fixe ? undefined : p.puis,
      monte: p.monteEn?.includes(semaine),
      montee: p.montee,
      consigne: p.consigne
    }
  };
}

const CIRCUIT_COIFFE = ["rot-ext-d", "face-pull-d", "scaption-d"];
const DUO_POIGNET = ["wrist-curl", "reverse-wrist-curl"];

const retirerSerie = (exercices: Exercice[], ids: string[], n = 1) =>
  exercices.map((e) => (ids.includes(e.id) ? { ...e, series: Math.max(1, e.series - n) } : e));

/** Version raccourcie, pour finir à 13 h quand la séance commence en retard. */
function raccourcir(id: SeanceId, exercices: Exercice[]): Exercice[] {
  if (id === "D") return exercices.filter((e) => !DUO_POIGNET.includes(e.id));
  if (id === "B") return retirerSerie(exercices, ["presse", "leg-curl", "mollets"]);
  if (id === "O") return retirerSerie(exercices, ["ecarte", "rowing-large-o", "extension-45", "pallof"]);
  return retirerSerie(exercices.filter((e) => e.id !== "pullover-activation"), ["dev-epaules", "face-pull-h"]);
}

/** La séance telle qu'elle se fait à cette date. */
export function seanceDuJour(id: string, data: AppData, date = new Date(), courte = false): Seance {
  const seance = getSeance(id)!;
  const semaine = semaineDuPlan(data, date);
  if (!getOrdre("salle").includes(seance.id) && seance.id !== "O") return seance;
  let exercices =
    semaine === null
      ? seance.exercices.filter((e) => e.id !== "sautillements-b" && e.id !== "equilibre-b")
      : seance.exercices.flatMap((e) => adapter(e, semaine, date) ?? []);

  // Farmer hold à la place du duo de poignet une semaine sur deux, dès la semaine 4.
  if (seance.id === "D" && semaine !== null && semaine >= 3 && semaine % 2 === 0) {
    const poignet = exercices.filter((e) => DUO_POIGNET.includes(e.id)).map((e) => ({ ...e, optionnel: true }));
    exercices = [...exercices.filter((e) => !DUO_POIGNET.includes(e.id)).map((e) => ({ ...e, optionnel: undefined })), ...poignet];
  }
  // Semaine sans séance bras : la coiffe passe à la fin des jambes, avec un peu moins de force.
  if (seance.id === "B" && semaine !== null && brasManques(data, date)) {
    if (semaine >= 3 && semaine < DERNIERE_SEMAINE)
      exercices = retirerSerie(retirerSerie(exercices, ["presse"]), ["leg-curl", "mollets"], semaine === 8 ? 2 : 1);
    const coiffe = getSeance("D")!.exercices.filter((e) => CIRCUIT_COIFFE.includes(e.id)).flatMap((e) => adapter(e, semaine, date) ?? []);
    exercices = [...exercices.filter((e) => !e.optionnel), ...coiffe, ...exercices.filter((e) => e.optionnel)];
  }
  if (courte) exercices = raccourcir(seance.id, exercices);
  return { ...seance, exercices };
}

const faitesCetteSemaine = (data: AppData, date: Date): Set<string> => {
  const debut = debutSemaine(date).getTime();
  return new Set(
    data.sessions.filter((s) => s.statut === "terminee" && Date.parse(s.dateDebut) >= debut && Date.parse(s.dateDebut) <= date.getTime()).map((s) => s.type)
  );
};

/** À partir du mercredi, la séance bras n'a pas été faite cette semaine. */
const brasManques = (data: AppData, date: Date): boolean => (date.getDay() + 6) % 7 >= 2 && !faitesCetteSemaine(data, date).has("D");

// Ordre de préférence selon le jour, du lundi au dimanche. Pas de jambes juste avant le volley du lundi.
const PAR_JOUR: SeanceId[][] = [["D", "B", "H"], ["D", "B", "H"], ["B", "H"], ["B", "O", "H"], ["H"], ["H"], ["H"]];

export function seanceSuggeree(mode: Mode, data: AppData, date = new Date()): SeanceId {
  const ordre = getOrdre(mode);
  if (mode === "maison") {
    const derniere = [...data.sessions].reverse().find((s) => s.statut === "terminee" && ordre.includes(s.type));
    return (derniere ? ordre[(ordre.indexOf(derniere.type) + 1) % ordre.length] : ordre[0]) as SeanceId;
  }
  // Avant le départ, l'accueil montre la première séance du programme.
  if (date < DEBUT_PLAN) return "D";
  const faites = faitesCetteSemaine(data, date);
  const semaine = semaineDuPlan(data, date);
  return PAR_JOUR[(date.getDay() + 6) % 7].find((id) => !faites.has(id) && (id !== "O" || semaine === null || semaine >= 3)) ?? "D";
}

const ETAPES: [number, string][] = [
  [1, "Charges légères, 2 séries. Tout doit rester facile."],
  [3, "3 séries, charges intermédiaires, fixes jusqu'à la semaine 5."],
  [5, "Mêmes charges qu'en semaine 4."],
  [6, "Les charges recommencent à monter."],
  [7, "Jambes : charges de la semaine 6. Le haut du corps continue de monter."],
  [9, "Semaine légère : 2 séries, aucune hausse."]
];

export const texteSemaine = (semaine: number): string => ETAPES.filter(([s]) => s <= semaine).pop()![1];
