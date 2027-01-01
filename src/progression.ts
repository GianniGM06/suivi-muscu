// Objectif du jour d'un exercice, calculé depuis l'historique. Remplace le RPE.
// Méthode de l'équipe coach : monter quand le haut de la fourchette est tenu, jamais au ressenti seul.

import type { Effort, Etape, Exercice, SessionRecord, SetLog, Variante } from "./types";

export interface Objectif {
  charge?: number;
  /** Répétitions (ou secondes) visées, série par série. */
  valeurs: number[];
  raison: string;
  /** Ce qui augmente par rapport à la dernière fois, ex. « +2,5 kg ». */
  hausse?: string;
}

const SAUTS = new Set(["cmj", "saut-elan", "bonds-lateraux"]);
/** Un saut se juge à sa hauteur : ni charge, ni ressenti. */
export const estSaut = (exerciceId: string): boolean => SAUTS.has(exerciceId);

const ECHAUFFEMENTS = new Set(["pullover-activation"]);
/** Le ressenti ne sert que là où il décide de la charge suivante. */
export const demandeRessenti = (exo: Exercice): boolean =>
  exo.mode === "reps" && !SAUTS.has(exo.id) && !ECHAUFFEMENTS.has(exo.id);

const COIFFE = new Set(["rotation-ext-a", "rot-ext-d", "face-pull-h", "face-pull-d", "scaption-o", "scaption-d", "m-face-pull", "m-rot-ext-v2"]);
const JOUR = 24 * 3600 * 1000;

export const nombre = (x: number): string => String(x).replace(".", ",");

/** Plus petit saut de charge supposé, tant qu'il n'a pas été réglé pour cette variante. */
export function cranParDefaut(v: Variante | undefined): number {
  if (v?.materiel === "Élastique") return 5;
  return v?.materiel?.includes("Haltère") ? 2 : 2.5;
}

/** L'exercice se fait-il avec des kilos sur cette variante ? */
export const aCharge = (exo: Exercice, varianteId: string): boolean =>
  !exo.sansCharge && !exo.variantes.find((v) => v.id === varianteId)?.sansCharge;

interface Passage {
  date: number;
  series: SetLog[];
  effort?: Effort;
  gene: number;
}

function historique(exerciceId: string, varianteId: string, sessions: SessionRecord[]): Passage[] {
  return sessions
    .filter((s) => s.statut === "terminee")
    .flatMap((s) =>
      s.exercices
        .filter((e) => e.exerciceId === exerciceId && e.varianteId === varianteId && !e.saute)
        .map((e) => ({
          date: new Date(s.dateDebut).getTime(),
          series: e.series.filter((x) => x.faite),
          effort: e.effort,
          gene: s.gene?.note ?? 0
        }))
    )
    .filter((p) => p.series.length > 0)
    .sort((a, b) => a.date - b.date);
}

/** Charge la plus utilisée ; à égalité, la plus lourde. */
export function chargeDeTravail(series: SetLog[]): number | undefined {
  const compte = new Map<number, number>();
  for (const { charge } of series) if (charge !== undefined) compte.set(charge, (compte.get(charge) ?? 0) + 1);
  return [...compte].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0];
}

export function objectif(
  exo: Exercice,
  varianteId: string,
  sessions: SessionRecord[],
  cran: number,
  maintenant = Date.now()
): Objectif {
  const duree = exo.mode === "duree";
  const max = (duree ? exo.dureeCibleSec : exo.repsMax) ?? 10;
  const min = exo.repsMin === undefined || exo.repsMin === max ? max - 2 : exo.repsMin;
  const plein = (n: number) => Array<number>(exo.series).fill(n);
  const passages = historique(exo.id, varianteId, sessions);
  // Une séance raccourcie ne compte ni pour ni contre une hausse.
  const complets = passages.filter((p) => p.series.length >= exo.series);
  const comparables = complets.length > 0 ? complets : passages;
  const dernier = comparables[comparables.length - 1];
  const avant = comparables[comparables.length - 2];
  const kilos = aCharge(exo, varianteId);

  if (SAUTS.has(exo.id)) return { valeurs: plein(max), raison: "Qualité d'abord : arrête quand la hauteur baisse." };
  if (!dernier)
    return {
      valeurs: plein(duree ? Math.max(5, max - 10) : max),
      raison: !kilos
        ? "Première fois : garde un geste propre."
        : "Première fois ici : choisis une charge qui te laisse au moins 3 répétitions."
    };

  const charge = !kilos ? undefined : chargeDeTravail(dernier.series);
  // Changer de machine n'est pas un arrêt : l'absence se compte sur l'exercice.
  const absence =
    (maintenant - Math.max(...exo.variantes.flatMap((v) => historique(exo.id, v.id, sessions)).map((p) => p.date))) / JOUR;
  const gene = passages[passages.length - 1].gene;
  if (charge !== undefined && absence > 14) {
    const part = absence > 28 ? 0.75 : 0.9;
    const allegee = Math.max(cran, Math.floor((charge * part) / cran) * cran);
    return {
      charge: Math.min(charge, allegee),
      valeurs: plein(max),
      raison: `${Math.round(absence / 7)} semaines d'arrêt : on repart plus léger.`
    };
  }
  if (ECHAUFFEMENTS.has(exo.id)) return { charge, valeurs: plein(max), raison: "Échauffement : la charge reste légère." };

  if (duree) {
    const tenue = Math.min(...dernier.series.map((s) => s.dureeSec ?? 0));
    const complet = dernier.series.length >= exo.series;
    if (complet && tenue >= max && charge !== undefined && gene <= 3)
      return { charge: charge + cran, valeurs: plein(max - 10), hausse: `+${nombre(cran)} kg`, raison: "Durée tenue partout : tu montes." };
    const visee = complet && gene <= 3 ? (charge === undefined ? tenue + 5 : Math.min(max, tenue + 5)) : tenue;
    return { charge, valeurs: plein(visee), raison: "5 secondes de plus quand toutes les séries sont tenues.", hausse: visee > tenue ? "+5 s" : undefined };
  }

  const grosCran = charge !== undefined && cran / charge > 0.1;
  const reps = (s: SetLog) => s.reps ?? 0;
  // Sans charge, le haut de la fourchette recule à mesure qu'il est dépassé.
  const haut = charge === undefined ? Math.max(max, Math.min(...dernier.series.map(reps))) : max + (grosCran ? 4 : 0);
  const atteint = (p?: Passage) =>
    p !== undefined && p.series.length >= exo.series && p.series.every((s) => (charge === undefined || s.charge === charge) && reps(s) >= haut);
  const sous = (p?: Passage) =>
    p !== undefined && p.series.filter((s) => (charge === undefined || s.charge === charge) && reps(s) < min).length >= 2;
  const memes = Array.from({ length: exo.series }, (_, i) => {
    const s = dernier.series[i];
    if (!s || (charge !== undefined && (s.charge ?? 0) < charge)) return min;
    return charge !== undefined && s.charge! > charge ? max : Math.min(reps(s), haut);
  });
  const monter = (raison: string): Objectif =>
    charge === undefined
      ? { valeurs: plein(haut + 2), hausse: "+2 reps", raison: haut >= max + 4 ? "Tenu deux fois : prends une variante plus dure, ou 2 répétitions de plus." : raison }
      : { charge: charge + cran, valeurs: plein(exo.repsMin ?? max), hausse: `+${nombre(cran)} kg`, raison };

  if (charge !== undefined && charge > cran && sous(dernier) && (dernier.effort === "dur" || sous(avant)))
    return { charge: charge - cran, valeurs: plein(max), raison: "Trop de séries sous la fourchette : un cran de moins." };
  if (dernier.effort === "dur") return { charge, valeurs: memes, raison: "C'était trop dur : même charge, mêmes répétitions." };
  if (gene > 3) return { charge, valeurs: memes, raison: "Gêne notée la dernière fois : pas de hausse." };
  if (COIFFE.has(exo.id)) {
    const faciles = dernier.effort === "facile" && avant?.effort === "facile" && gene === 0 && dernier.gene === 0 && avant.gene === 0;
    if (faciles && atteint(dernier) && atteint(avant))
      return monter("Facile deux fois de suite : tu montes.");
    // Un cran trop gros se prépare par des répétitions, elles aussi gagnées en deux séances faciles.
    if (faciles && grosCran)
      return { charge, valeurs: memes.map((n) => Math.min(haut, n + 1)), hausse: "+1 rep", raison: "Facile deux fois de suite : une répétition de plus." };
    return { charge, valeurs: memes.map((n) => Math.max(n, max)), raison: "Coiffe : on monte après deux séances « Facile » sans gêne." };
  }
  if (atteint(dernier)) {
    if (dernier.effort === "facile" && max <= 12) return monter("Objectif atteint et facile : tu montes.");
    if (atteint(avant)) return monter("Objectif atteint deux fois de suite : tu montes.");
    return { charge, valeurs: plein(haut), raison: "Objectif atteint une fois. Refais-le et tu montes." };
  }
  memes[memes.indexOf(Math.min(...memes))]++;
  return {
    charge,
    valeurs: memes,
    hausse: "+1 rep",
    raison: grosCran ? `Vise ${haut} partout avant de monter : le cran suivant est gros.` : "Une répétition de plus que la dernière fois."
  };
}

/** Objectif pendant la reprise : les paliers écrits par l'équipe coach passent avant la règle générale. */
export function objectifEtape(
  exo: Exercice,
  varianteId: string,
  sessions: SessionRecord[],
  cran: number,
  etape: Etape,
  debutPlan: number,
  maintenant = Date.now()
): Objectif {
  const libre = objectif(exo, varianteId, sessions, cran, maintenant);
  if (SAUTS.has(exo.id)) return libre;
  const max = (exo.mode === "duree" ? exo.dureeCibleSec : exo.repsMax) ?? 10;
  const plein = (n: number) => Array<number>(exo.series).fill(n);
  const passages = historique(exo.id, varianteId, sessions).filter((p) => p.date >= debutPlan);
  const dernier = passages[passages.length - 1];
  const c = dernier && chargeDeTravail(dernier.series);
  const tenu = (p?: Passage) =>
    p !== undefined &&
    p.effort !== "dur" &&
    p.gene <= 3 &&
    p.series.length >= exo.series &&
    p.series.every((s) => s.charge === c && ((exo.mode === "duree" ? s.dureeSec : s.reps) ?? 0) >= max);
  const moinsUn = (x: number): Objectif => ({ charge: x > cran ? x - cran : x, valeurs: plein(max), raison: "C'était trop dur : un cran de moins." });

  const ecriteIci = (etape.varianteId ?? varianteId) === varianteId;
  if (aCharge(exo, varianteId)) {
    if (etape.charge !== undefined && ecriteIci) {
      const ecrite = etape.charge;
      if (c === undefined || dernier.date < etape.depuis) {
        // Nouveau palier : après un « Trop dur », on ne monte pas.
        const charge = c !== undefined && dernier.effort === "dur" ? Math.min(c, ecrite) : ecrite;
        const nouvelle = etape.hausse && c !== undefined && charge > c;
        return { charge, valeurs: plein(nouvelle ? (exo.repsMin ?? max) : max), raison: "Charge écrite dans ton programme de reprise." };
      }
      if (etape.puis !== undefined && c < etape.puis && tenu(dernier))
        return { charge: etape.puis, valeurs: plein(exo.repsMin ?? max), hausse: `+${nombre(etape.puis - c)} kg`, raison: "Objectif tenu partout : tu passes à la charge suivante du programme." };
      if (!etape.hausse) {
        if (dernier.effort === "dur" && etape.baisse) return moinsUn(c);
        return { charge: etape.garde ? c : Math.min(c, ecrite), valeurs: plein(max), raison: "Charge fixée par ton programme cette semaine." };
      }
      return libre;
    }
    // Un cran de plus permis cette semaine, une seule fois.
    if (etape.monte && c !== undefined && dernier.date < etape.semaineDepuis && tenu(dernier)) {
      const faciles = [dernier, passages[passages.length - 2]].every((p) => p?.effort === "facile" && p.gene === 0);
      if (!COIFFE.has(exo.id) || faciles)
        return { charge: c + cran, valeurs: plein(exo.repsMin ?? max), hausse: `+${nombre(cran)} kg`, raison: "Ton programme prévoit un cran de plus cette semaine." };
    }
  }
  if (aCharge(exo, varianteId) && c === undefined && ecriteIci && etape.defaut !== undefined)
    return { charge: etape.defaut, valeurs: plein(max), raison: "Charge écrite dans ton programme de reprise." };
  if (etape.hausse) return libre;
  if (etape.baisse && c !== undefined && dernier.effort === "dur") return moinsUn(c);
  // Pas de hausse : ni charge, ni répétitions au-dessus de la fourchette.
  const monte = c !== undefined && libre.charge !== undefined && libre.charge > c;
  return {
    charge: monte ? c : libre.charge,
    valeurs: monte || etape.baisse ? plein(max) : libre.valeurs.map((n) => Math.min(n, max)),
    raison: libre.hausse ? "Pas de hausse prévue cette semaine." : libre.raison
  };
}

/** « 3 × 8 » ou « 11 · 10 · 10 ». */
export function formatValeurs(v: number[], unite = ""): string {
  return v.every((x) => x === v[0]) ? `${v.length} × ${v[0]}${unite}` : v.join(" · ") + unite;
}
