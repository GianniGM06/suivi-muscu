// ===== Programme (statique) =====

export type Contrainte = "aucune" | "faible" | "modérée" | "élevée";

export interface Variante {
  id: string;
  rang: number; // 1 = prioritaire ; 99 = interdite (affichée barrée, non sélectionnable)
  nom: string;
  machine?: string; // nom anglais Technogym / Hammer Strength
  materiel?: string;
  contrainte: Contrainte;
  note?: string;
  interdit?: boolean;
  sansCharge?: boolean; // élastique, poids du corps : rien à saisir en kg
}

export type ModeExo = "reps" | "duree";

export interface Exercice {
  id: string;
  nom: string;
  mode: ModeExo;
  series: number;
  repsMin?: number;
  repsMax?: number;
  dureeCibleSec?: number; // pour mode "duree"
  rpe?: string;
  reposSec: number;
  superset?: string; // exercices voisins de même groupe : enchaînés, un seul repos par tour
  optionnel?: boolean; // proposé en fin de séance ; non fait, il n'est pas compté comme sauté
  sansCharge?: boolean; // CMJ, gainage… pas de champ charge
  parCote?: boolean;
  progression?: string;
  adaptations?: string;
  arret?: string;
  variantes: Variante[];
  etape?: Etape; // posé par data/plan.ts pendant la reprise, absent du programme statique
}

/** Ce que le plan de reprise impose à un exercice pour la semaine en cours. */
export interface Etape {
  depuis: number; // début de l'étape (ms) : l'historique d'avant ne vaut plus pour sa charge
  semaineDepuis: number; // début de la semaine en cours (ms)
  charge?: number;
  defaut?: number; // charge de départ si l'exercice n'a pas encore été fait depuis la reprise
  varianteId?: string; // machine pour laquelle la charge est écrite
  hausse: boolean; // false : la charge ne monte pas cette semaine
  baisse?: boolean; // « Trop dur » fait descendre d'un cran
  garde?: boolean; // semaine légère : dernière charge utilisée, même au-dessus de celle écrite
  puis?: number; // charge suivante, une fois le haut de la fourchette tenu partout
  monte?: boolean; // semaine où un cran de plus est permis
  montee?: number; // séries légères avant la première série
  consigne?: string;
}

export interface RoutineItem {
  id: string;
  nom: string;
  detail: string;
  mode: ModeExo;
  dureeSec?: number;
}

export interface Routine {
  id: string;
  nom: string;
  quand: string;
  items: RoutineItem[];
}

export interface Cardio {
  pente: string;
  dureeMin: number;
  note?: string;
}

export interface Seance {
  id: SeanceId;
  lettre: string;
  nom: string;
  dominante: string;
  objectif: string;
  routineId?: string;
  routinePosition?: "debut" | "fin";
  exercices: Exercice[];
  cardio?: Cardio; // absent depuis la v4 : le cardio se fait hors salle
  piscine?: PiscineBloc; // mode Maison : bloc optionnel en fin de séance
  signauxArret: string[];
}

export interface PiscineBloc {
  consigne: string;
  reglesEpaule: string[];
}

export type SeanceId = "H" | "A" | "B" | "C" | "D" | "E" | "O" | "M1" | "M2" | "M3" | "M4";

export type Mode = "salle" | "maison";

export interface TestDef {
  id: string;
  nom: string;
  protocole: string;
  unite: "reps" | "sec" | "cm";
  chargeFixe: boolean;
}

// ===== État local (localStorage) =====

export interface SetLog {
  charge?: number;
  reps?: number;
  dureeSec?: number;
  rpe?: number;
  faite: boolean;
}

/** Ressenti de la dernière série : 3 reps de plus possibles, 1 ou 2, aucune. Sans réponse = « bien ». */
export type Effort = "facile" | "bien" | "dur";

export const ZONES_GENE = ["Épaule", "Cheville", "Poignet", "Coude", "Autre"] as const;

export interface ExoLog {
  exerciceId: string;
  varianteId: string;
  saute: boolean;
  effort?: Effort;
  series: SetLog[];
}

export interface SessionRecord {
  id: string;
  type: SeanceId;
  dateDebut: string; // ISO — fixée au clic sur « Commencer la séance »
  dateFin?: string;
  demarree?: boolean; // false tant que « Commencer » n'a pas été pressé
  statut: "en-cours" | "terminee";
  exercices: ExoLog[];
  routineFaite: boolean;
  cardio: { fait: boolean; dureeMin?: number };
  piscine?: { fait: boolean; allersRetours?: number; nage?: string };
  rpeGlobal?: number;
  // ---- Champs LOCAUX UNIQUEMENT (jamais synchronisés — voir sync/filter.ts) ----
  geneEpaule?: number;
  geneCheville?: number;
  note?: string;
  gene?: { zone: string; note: number }; // note 0 = aucune gêne
  separes?: string[]; // duos séparés pendant cette séance
  courte?: boolean; // version raccourcie, choisie avant de commencer
}

export interface PerfRecord {
  valeur: number;
  unite: "kg" | "sec";
  date: string;
}

export interface VarianteState {
  chargeReference?: number;
  derniereCharge?: number;
  meilleurePerf?: PerfRecord;
  cran?: number; // plus petit saut de charge de la machine
}

export interface ExerciceState {
  varianteActive: string;
  parVariante: Record<string, VarianteState>;
}

export interface TestRecord {
  id: string;
  testId: string;
  date: string;
  chargeFixe?: number;
  valeur: number;
  unite: string;
}

export interface GithubConfig {
  owner: string;
  repo: string;
  branch: string;
  path: string; // séances SALLE
  pathMaison: string; // séances MAISON — fichier séparé
  token: string; // stocké UNIQUEMENT en localStorage, jamais synchronisé ni affiché en clair
}

export interface Settings {
  github: GithubConfig;
  theme: "auto" | "clair" | "sombre";
  son: boolean; // bip de fin de chrono (casque Bluetooth inclus)
  semainesRefaites?: number; // semaines du programme recommencées : décale le calendrier
}
// NB : le mode (salle/maison) n'est PAS persisté — l'app rouvre toujours sur « Salle ».

export type SyncStatut = "jamais" | "ok" | "erreur" | "local-modifie";

export interface SyncState {
  statut: SyncStatut;
  lastSyncAt?: string;
  lastError?: string;
}

export interface AppData {
  schemaVersion: 1;
  settings: Settings;
  exerciseState: Record<string, ExerciceState>;
  sessions: SessionRecord[];
  tests: TestRecord[];
  sync: SyncState;
  draft?: SessionRecord;
  dernierRappelExport?: string;
}

// ===== Payload synchronisé vers GitHub (public) =====
// Ce type est LA garantie de confidentialité : il ne contient ni gêne, ni note,
// ni poids, ni token, ni réglages. Toute tentative d'y ajouter un champ sensible
// doit échouer au test tests/filter.test.ts.

export interface SyncSet {
  charge?: number;
  reps?: number;
  dureeSec?: number;
  rpe?: number;
  faite: boolean;
}

export interface SyncExo {
  exerciceId: string;
  varianteId: string;
  saute: boolean;
  effort?: Effort;
  series: SyncSet[];
}

export interface SyncSession {
  id: string;
  type: SeanceId;
  dateDebut: string;
  dateFin?: string;
  statut: string;
  exercices: SyncExo[];
  routineFaite: boolean;
  cardio: { fait: boolean; dureeMin?: number };
  piscine?: { fait: boolean; allersRetours?: number; nage?: string };
  rpeGlobal?: number;
}

export interface SyncChargeRef {
  exerciceId: string;
  varianteId: string;
  chargeReference?: number;
  derniereCharge?: number;
  meilleurePerf?: PerfRecord;
  cran?: number;
}

export interface SyncPayload {
  app: "suivi-muscu";
  schemaVersion: 1;
  exporteLe: string;
  sessions: SyncSession[];
  chargesReference: SyncChargeRef[];
  tests: TestRecord[];
}
