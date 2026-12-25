import type { AppData } from "./types";

const KEY = "suivi-muscu:v1";

export function defaultData(): AppData {
  return {
    schemaVersion: 1,
    settings: {
      github: {
        owner: "",
        repo: "suivi-muscu",
        branch: "main",
        path: "data/suivi.json",
        pathMaison: "data/suivi-maison.json",
        token: ""
      },
      theme: "auto",
      son: true
    },
    exerciseState: {},
    sessions: [],
    tests: [],
    sync: { statut: "jamais" }
  };
}

/** Le contenu illisible est mis de côté sous cette clé, jamais écrasé. */
export const KEY_ILLISIBLE = `${KEY}:illisible`;

/** true si la mise de côté a échoué (stockage plein) : on n'écrit plus rien, pour ne pas perdre l'original. */
let ecritureBloquee = false;

function mettreDeCote(raw: string): void {
  const deja = localStorage.getItem(KEY_ILLISIBLE);
  if (deja?.includes(raw)) return;
  try {
    localStorage.setItem(KEY_ILLISIBLE, deja === null ? raw : `${deja}\n\n${raw}`);
  } catch {
    ecritureBloquee = true;
  }
}

/** L'ancienne version pouvait afficher « sauvegardé » sans avoir lu GitHub : on redemande une synchronisation. */
function migrerSync(sync: AppData["sync"] & { lastSha?: string; lastShaMaison?: string }): AppData["sync"] {
  const { lastSha, lastShaMaison, ...reste } = sync;
  return lastSha || lastShaMaison ? { ...reste, statut: "local-modifie" } : reste;
}

export function loadData(): AppData {
  const raw = localStorage.getItem(KEY);
  if (!raw) return defaultData();
  try {
    const parsed = JSON.parse(raw) as AppData;
    if (!Array.isArray(parsed.sessions)) throw new Error("Contenu non reconnu");
    if (parsed.schemaVersion !== 1) {
      // Emplacement des futures migrations de schéma.
      return { ...defaultData(), ...parsed, schemaVersion: 1 };
    }
    // Fusion défensive avec les valeurs par défaut (champs ajoutés plus tard).
    const d = defaultData();
    return {
      ...d,
      ...parsed,
      settings: {
        ...d.settings,
        ...parsed.settings,
        github: { ...d.settings.github, ...parsed.settings?.github }
      },
      sync: migrerSync({ ...d.sync, ...parsed.sync })
    };
  } catch {
    mettreDeCote(raw);
    return defaultData();
  }
}

/** Renvoie false si le téléphone refuse l'écriture (stockage plein, navigation privée…). */
export function saveData(data: AppData): boolean {
  if (ecritureBloquee) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function lireIllisible(): string | null {
  const contenus = [localStorage.getItem(KEY_ILLISIBLE), ecritureBloquee ? localStorage.getItem(KEY) : null];
  return contenus.filter((c) => c !== null).join("\n\n") || null;
}

export function oublierIllisible(): void {
  localStorage.removeItem(KEY_ILLISIBLE);
  ecritureBloquee = false;
}

export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
  } catch {
    /* non bloquant */
  }
}
