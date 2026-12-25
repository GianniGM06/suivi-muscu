// Fusion de deux jeux de données. Règle : on ne perd jamais une séance ni un test.
// Quand la même donnée existe des deux côtés, la version LOCALE gagne
// (elle seule contient les champs privés : gênes, notes).

import { defaultData } from "../storage";
import type { AppData, SyncPayload, VarianteState } from "../types";

const estObjet = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function estPayload(x: Record<string, unknown>): boolean {
  return x.app === "suivi-muscu" && Array.isArray(x.chargesReference);
}

function depuisPayload(p: SyncPayload): AppData {
  const exerciseState: AppData["exerciseState"] = {};
  for (const { exerciceId, varianteId, ...etat } of p.chargesReference) {
    (exerciseState[exerciceId] ??= { varianteActive: varianteId, parVariante: {} }).parVariante[varianteId] = etat;
  }
  // Le fichier public n'indique pas la variante active : c'est celle de la dernière séance.
  const sessions = [...p.sessions].sort((a, b) => a.dateDebut.localeCompare(b.dateDebut));
  for (const s of sessions)
    for (const e of s.exercices) {
      const st = exerciseState[e.exerciceId];
      if (!e.saute && st?.parVariante[e.varianteId]) st.varianteActive = e.varianteId;
    }
  return {
    ...defaultData(),
    sessions: sessions.map((s) => ({ ...s, statut: "terminee" as const })),
    tests: p.tests ?? [],
    exerciseState
  };
}

export interface SauvegardeLue {
  data: AppData;
  /** true = fichier public GitHub : séances, charges et tests seulement, sans notes ni réglages. */
  partielle: boolean;
}

/** Lit un export complet OU le fichier sauvegardé sur GitHub. null si le contenu n'est pas reconnu. */
export function lireSauvegarde(contenu: unknown): SauvegardeLue | null {
  if (!estObjet(contenu) || contenu.schemaVersion !== 1 || !Array.isArray(contenu.sessions)) return null;
  const sessionsValides = contenu.sessions.every(
    (s) => estObjet(s) && typeof s.id === "string" && typeof s.dateDebut === "string" && Array.isArray(s.exercices)
  );
  if (!sessionsValides) return null;
  if (estPayload(contenu)) return { data: depuisPayload(contenu as unknown as SyncPayload), partielle: true };
  if (!estObjet(contenu.exerciseState) || !Array.isArray(contenu.tests)) return null;
  const d = defaultData();
  const lu = contenu as unknown as AppData;
  return {
    data: { ...d, ...lu, settings: { ...d.settings, ...lu.settings }, sync: { ...d.sync, ...lu.sync } },
    partielle: false
  };
}

function unionParId<T extends { id: string }>(locales: T[], autres: T[]): T[] {
  const ids = new Set(locales.map((x) => x.id));
  return [...locales, ...autres.filter((x) => !ids.has(x.id))];
}

/** Champ par champ : une charge absente du téléphone n'efface pas celle de la sauvegarde. */
function fusionnerVariante(ici: VarianteState, autre: VarianteState): VarianteState {
  const definis = Object.fromEntries(Object.entries(ici).filter(([, v]) => v !== undefined));
  const v: VarianteState = { ...autre, ...definis };
  const [a, b] = [ici.meilleurePerf, autre.meilleurePerf];
  if (a && b && a.unite === b.unite && b.valeur > a.valeur) v.meilleurePerf = b;
  return v;
}

/** Ajoute à `local` ce qui n'existe que dans `autre`. Réglages, brouillon et sync restent locaux. */
export function fusionner(local: AppData, autre: AppData): AppData {
  const exerciseState = { ...local.exerciseState };
  for (const [id, st] of Object.entries(autre.exerciseState)) {
    const ici = exerciseState[id];
    if (!ici) {
      exerciseState[id] = st;
      continue;
    }
    const parVariante = { ...st.parVariante };
    for (const [v, etat] of Object.entries(ici.parVariante)) parVariante[v] = fusionnerVariante(etat, parVariante[v] ?? {});
    exerciseState[id] = { ...ici, parVariante };
  }
  return {
    ...local,
    sessions: unionParId(local.sessions, autre.sessions).sort((a, b) => a.dateDebut.localeCompare(b.dateDebut)),
    tests: unionParId(local.tests, autre.tests).sort((a, b) => a.date.localeCompare(b.date)),
    exerciseState
  };
}
