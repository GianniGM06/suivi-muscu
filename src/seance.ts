// Logique d'une séance, sans interface : création, reprise d'un brouillon, performances.

import { aCharge, chargeDeTravail, cranParDefaut, demandeRessenti, formatValeurs, nombre, objectif, objectifEtape, type Objectif } from "./progression";
import { DEBUT_PLAN } from "./data/plan";
import type { AppData, Exercice, ExoLog, Seance, SessionRecord, SetLog } from "./types";

export function nbSeriesFaites(session: SessionRecord): number {
  return session.exercices
    .filter((e) => !e.saute)
    .reduce((n, e) => n + e.series.filter((s) => s.faite).length, 0);
}

function varianteParDefaut(exo: Exercice): string {
  return exo.variantes.filter((v) => !v.interdit).sort((a, b) => a.rang - b.rang)[0].id;
}

export function objectifDuJour(
  exo: Exercice,
  varianteId: string,
  data: AppData,
  cran = data.exerciseState[exo.id]?.parVariante[varianteId]?.cran
): Objectif {
  const pas = cran ?? cranParDefaut(exo.variantes.find((v) => v.id === varianteId));
  return exo.etape
    ? objectifEtape(exo, varianteId, data.sessions, pas, exo.etape, DEBUT_PLAN.getTime())
    : objectif(exo, varianteId, data.sessions, pas);
}

/** Dernier passage sur cette machine, à la charge de travail : « 50 × 9, 9, 8 ». */
export function derniereFois(exo: Exercice, varianteId: string, sessions: SessionRecord[]): string | undefined {
  const passages = sessions
    .filter((s) => s.statut === "terminee")
    .sort((a, b) => a.dateDebut.localeCompare(b.dateDebut))
    .flatMap((s) => s.exercices.filter((e) => e.exerciceId === exo.id && e.varianteId === varianteId && !e.saute))
    .map((e) => e.series.filter((s) => s.faite))
    .filter((series) => series.length > 0);
  const series = passages[passages.length - 1];
  if (!series) return undefined;
  const charge = aCharge(exo, varianteId) ? chargeDeTravail(series) : undefined;
  const valeurs = series.filter((s) => charge === undefined || s.charge === charge).flatMap((s) => (exo.mode === "reps" ? s.reps : s.dureeSec) ?? []);
  const texte = (new Set(valeurs).size === 1 ? valeurs.slice(0, 1) : valeurs).join(", ") + (exo.mode === "duree" ? " s" : "");
  return charge === undefined ? texte : `${nombre(charge)} × ${texte}`;
}

/** Séries préremplies avec l'objectif du jour. */
export function seriesPrevues(exo: Exercice, varianteId: string, data: AppData): SetLog[] {
  const o = objectifDuJour(exo, varianteId, data);
  // Historique vide mais charge connue (données restaurées d'une ancienne version)
  const charge = o.charge ?? (exo.etape ? undefined : data.exerciseState[exo.id]?.parVariante[varianteId]?.derniereCharge);
  return o.valeurs.map((n) => ({
    charge: aCharge(exo, varianteId) ? charge : undefined,
    reps: exo.mode === "reps" ? n : undefined,
    dureeSec: exo.mode === "duree" ? n : undefined,
    faite: false
  }));
}

/** Machine du programme, tant qu'une autre n'a pas été choisie depuis le début de l'étape. */
function varianteDeLEtape(exo: Exercice, data: AppData): string | undefined {
  const { varianteId, depuis = 0 } = exo.etape ?? {};
  const choisie = data.sessions.some(
    (s) => s.statut === "terminee" && Date.parse(s.dateDebut) >= depuis && s.exercices.some((e) => e.exerciceId === exo.id && !e.saute)
  );
  return choisie ? undefined : varianteId;
}

/** Charges des séries légères qui précèdent la première série. */
export function monteeEnCharge(exo: Exercice, log: ExoLog): number[] {
  const charge = log.series[0]?.charge;
  if (!exo.etape?.montee || charge === undefined || log.saute || log.series.some((s) => s.faite)) return [];
  const pas = charge >= 100 ? 10 : 2.5;
  return [0.5, 0.75].slice(-exo.etape.montee).map((part) => Math.round((charge * part) / pas) * pas);
}

function nouvelExoLog(exo: Exercice, data: AppData): ExoLog {
  const st = data.exerciseState[exo.id];
  const memorisee = exo.variantes.find((v) => v.id === st?.varianteActive && !v.interdit);
  const varianteId = varianteDeLEtape(exo, data) ?? memorisee?.id ?? varianteParDefaut(exo);
  return { exerciceId: exo.id, varianteId, saute: false, series: seriesPrevues(exo, varianteId, data) };
}

export function nouvelleSession(seance: Seance, data: AppData): SessionRecord {
  return {
    id: `s-${Date.now()}`,
    type: seance.id,
    dateDebut: new Date().toISOString(), // re-fixée au clic sur « Commencer »
    demarree: false,
    statut: "en-cours",
    exercices: seance.exercices.map((exo) => nouvelExoLog(exo, data)),
    routineFaite: false,
    cardio: { fait: false }
  };
}

/**
 * Remet un brouillon en phase avec le programme, qui a pu changer depuis son ouverture.
 * Résultat : un log par exercice de la séance, DANS L'ORDRE de la séance (l'écran s'appuie
 * dessus), puis les exercices retirés du programme s'ils contiennent des séries faites.
 */
export function reconcilierBrouillon(brouillon: SessionRecord, seance: Seance, data: AppData): SessionRecord {
  const parId = new Map(brouillon.exercices.map((e) => [e.exerciceId, e]));
  const exercices = seance.exercices.map((exo) => {
    const log = parId.get(exo.id);
    if (!log) return nouvelExoLog(exo, data);
    const varianteConnue = exo.variantes.some((v) => v.id === log.varianteId);
    // Variante disparue : on repart à neuf, sauf si des séries y sont déjà rattachées.
    if (!varianteConnue && !log.series.some((s) => s.faite)) return nouvelExoLog(exo, data);
    return log;
  });
  const ids = new Set(seance.exercices.map((e) => e.id));
  const retires = brouillon.exercices.filter((e) => !ids.has(e.exerciceId) && e.series.some((s) => s.faite));
  return { ...brouillon, exercices: [...exercices, ...retires] };
}

/** Met à jour variante active, dernière charge et record à partir d'une séance terminée. */
export function appliquerPerformances(data: AppData, session: SessionRecord): AppData {
  const exerciseState = structuredClone(data.exerciseState);
  const date = session.dateFin ?? session.dateDebut;

  for (const e of session.exercices) {
    if (e.saute) continue;
    const st = (exerciseState[e.exerciceId] ??= { varianteActive: e.varianteId, parVariante: {} });
    st.varianteActive = e.varianteId;
    const faites = e.series.filter((s) => s.faite);
    if (faites.length === 0) continue;
    const vs = (st.parVariante[e.varianteId] ??= {});
    const charges = faites.flatMap((s) => (s.charge !== undefined ? [s.charge] : []));
    const durees = faites.flatMap((s) => (s.dureeSec !== undefined ? [s.dureeSec] : []));

    if (charges.length > 0) {
      vs.derniereCharge = Math.max(...charges);
      vs.chargeReference = chargeDeTravail(faites);
    }
    // Record réel uniquement : charge max, ou durée max quand l'exercice n'a pas de charge.
    const unite = charges.length > 0 ? "kg" : "sec";
    const valeurs = charges.length > 0 ? charges : durees;
    if (valeurs.length === 0) continue;
    const max = Math.max(...valeurs);
    if (!vs.meilleurePerf || (vs.meilleurePerf.unite === unite && max > vs.meilleurePerf.valeur))
      vs.meilleurePerf = { valeur: max, unite, date };
  }
  return { ...data, exerciseState };
}

/** « 3 × 10, 15 kg » : ce qu'il reste à savoir d'un exercice qui n'est pas ouvert. */
export function resume(exo: Exercice, log: ExoLog): string {
  if (log.saute) return "Passé";
  const n = log.series.filter((s) => s.faite).length;
  if (n === log.series.length) return "Fait";
  if (n > 0) return `${n} sur ${log.series.length}`;
  const valeurs = log.series.map((s) => (exo.mode === "reps" ? s.reps : s.dureeSec) ?? 0);
  const { charge } = log.series[0];
  return (
    formatValeurs(valeurs, exo.mode === "duree" ? " s" : "") +
    (aCharge(exo, log.varianteId) ? (charge === undefined ? ", à choisir" : `, ${nombre(charge)} kg`) : "")
  );
}

/** Abandonne la suite d'un exercice : les séries faites restent, sinon il est noté passé. */
export function passer(log: ExoLog): void {
  if (log.series.some((s) => s.faite)) log.series = log.series.filter((s) => s.faite);
  else log.saute = !log.saute;
}

/** Remet les séries à faire sur le nouvel objectif, sauf celles réglées à la main. */
export function changerCran(log: ExoLog, exo: Exercice, data: AppData, cran: number): void {
  const ancien = objectifDuJour(exo, log.varianteId, data);
  const nouveau = objectifDuJour(exo, log.varianteId, data, cran);
  log.series.forEach((s, i) => {
    if (s.faite || s.charge === undefined || s.charge !== ancien.charge) return;
    s.charge = nouveau.charge;
    if (exo.mode === "reps" && s.reps === ancien.valeurs[i]) s.reps = nouveau.valeurs[i];
  });
}

/** Exercices terminés au format complet dont le ressenti manque. Déduit du brouillon : survit à un rechargement. */
export function ressentisManquants(seance: Seance, session: SessionRecord): Exercice[] {
  return seance.exercices.filter((exo) => {
    const log = logDe(session, exo.id);
    return demandeRessenti(exo) && !log.saute && !log.effort && log.series.length >= exo.series && log.series.every((s) => s.faite);
  });
}

// ===== Déroulé : blocs, série suivante, durée =====

export const REPOS_DUO_SEC = 75;
const SERIE_SEC = 45;
const INSTALLATION_SEC = 60;
const ECHAUFFEMENT_SEC = 7 * 60;
const MONTEE_SEC = 60;

/** Exercices regroupés : seuls, ou enchaînés quand ils partagent un superset non séparé. */
export function blocs(seance: Seance, separes: string[] = []): Exercice[][] {
  const out: Exercice[][] = [];
  for (const exo of seance.exercices) {
    const prec = out[out.length - 1];
    if (exo.superset && !separes.includes(exo.superset) && prec?.[0].superset === exo.superset) prec.push(exo);
    else out.push([exo]);
  }
  return out;
}

export interface SerieVisee {
  exo: Exercice;
  serie: number;
}

const logDe = (session: SessionRecord, id: string) => session.exercices.find((e) => e.exerciceId === id)!;

/** Première série à faire d'un bloc, tour par tour. */
export function serieSuivante(bloc: Exercice[], session: SessionRecord): SerieVisee | null {
  const tours = Math.max(...bloc.map((e) => logDe(session, e.id).series.length));
  for (let serie = 0; serie < tours; serie++)
    for (const exo of bloc) {
      const log = logDe(session, exo.id);
      if (!log.saute && log.series[serie] && !log.series[serie].faite) return { exo, serie };
    }
  return null;
}

/** Bloc à ouvrir après `actuel` : le suivant dans l'ordre, sinon un bloc laissé plus haut. Jamais un optionnel. */
export function blocSuivant(liste: Exercice[][], actuel: number, session: SessionRecord): number | null {
  const ordre = [...liste.keys()].map((i) => (i + actuel + 1) % liste.length);
  return ordre.find((i) => !liste[i][0].optionnel && serieSuivante(liste[i], session)) ?? null;
}

/** Repos après une série cochée ; 0 si on enchaîne sur l'autre exercice du même tour. */
export function reposApres(bloc: Exercice[], { exo, serie }: SerieVisee, session: SessionRecord): number {
  const actifs = bloc.filter((e) => !logDe(session, e.id).saute);
  if (actifs.length < 2) return exo.reposSec;
  const suivante = serieSuivante(bloc, session);
  return suivante && suivante.serie <= serie ? 0 : REPOS_DUO_SEC;
}

/** Temps restant estimé, hors exercices optionnels non commencés. */
export function secondesRestantes(seance: Seance, session: SessionRecord): number {
  let total = seance.exercices.reduce((n, e) => n + (monteeEnCharge(e, logDe(session, e.id)).length * MONTEE_SEC), 0);
  total += seance.routineId && !session.routineFaite ? ECHAUFFEMENT_SEC : 0;
  for (const bloc of blocs(seance, session.separes)) {
    const actifs = bloc.filter((e) => !logDe(session, e.id).saute);
    for (const exo of actifs) {
      const log = logDe(session, exo.id);
      const restantes = log.series.filter((s) => !s.faite).length;
      if (restantes === 0 || (exo.optionnel && restantes === log.series.length)) continue;
      const repos = actifs.length > 1 ? REPOS_DUO_SEC / actifs.length : exo.reposSec;
      total += INSTALLATION_SEC + restantes * (SERIE_SEC + repos);
    }
  }
  return total;
}

/** Séance prête à enregistrer : un optionnel non commencé disparaît, il ne compte pas comme sauté. */
export function cloturer(session: SessionRecord, seance: Seance): SessionRecord {
  const optionnels = new Set(seance.exercices.filter((e) => e.optionnel).map((e) => e.id));
  return {
    ...session,
    exercices: session.exercices.filter((e) => !optionnels.has(e.exerciceId) || e.series.some((s) => s.faite)),
    dateFin: new Date().toISOString(),
    statut: "terminee"
  };
}
