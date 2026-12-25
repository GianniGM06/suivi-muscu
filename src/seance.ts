// Logique d'une séance, sans interface : création, reprise d'un brouillon, performances.

import type { AppData, Exercice, ExoLog, Seance, SessionRecord, SetLog } from "./types";

export function nbSeriesFaites(session: SessionRecord): number {
  return session.exercices
    .filter((e) => !e.saute)
    .reduce((n, e) => n + e.series.filter((s) => s.faite).length, 0);
}

function varianteParDefaut(exo: Exercice): string {
  return exo.variantes.filter((v) => !v.interdit).sort((a, b) => a.rang - b.rang)[0].id;
}

function nouvelExoLog(exo: Exercice, data: AppData): ExoLog {
  const st = data.exerciseState[exo.id];
  const memorisee = exo.variantes.find((v) => v.id === st?.varianteActive && !v.interdit);
  const varianteId = memorisee?.id ?? varianteParDefaut(exo);
  const derniere = st?.parVariante[varianteId]?.derniereCharge;
  const series: SetLog[] = Array.from({ length: exo.series }, () => ({
    charge: exo.sansCharge ? undefined : derniere,
    reps: exo.mode === "reps" ? exo.repsMax : undefined,
    dureeSec: exo.mode === "duree" ? exo.dureeCibleSec : undefined,
    faite: false
  }));
  return { exerciceId: exo.id, varianteId, saute: false, series };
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

    if (charges.length > 0) vs.derniereCharge = Math.max(...charges);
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
