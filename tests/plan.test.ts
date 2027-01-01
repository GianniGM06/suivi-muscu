import { describe, expect, it, vi, afterEach } from "vitest";
import { seanceDuJour, seanceSuggeree, semaineDuPlan } from "../src/data/plan";
import { monteeEnCharge, nouvelleSession, objectifDuJour } from "../src/seance";
import { defaultData } from "../src/storage";
import type { AppData, Effort, SeanceId, SessionRecord } from "../src/types";

/** Midi, le jour `j` (1 = lundi) de la semaine `s` du programme. */
const le = (s: number, j: number) => new Date(2027, 0, 3 + j + 7 * (s - 1), 12);
const JOUR: Partial<Record<SeanceId, number>> = { D: 2, B: 3, O: 4, H: 6 };
afterEach(() => void vi.useRealTimers());

const passe = (type: SeanceId, date: Date, exerciceId: string, varianteId: string, charge: number | undefined, reps: number[], effort?: Effort): SessionRecord => ({
  id: `${type}-${date.getTime()}-${exerciceId}`,
  type,
  dateDebut: date.toISOString(),
  statut: "terminee",
  routineFaite: true,
  cardio: { fait: false },
  exercices: [{ exerciceId, varianteId, saute: false, effort, series: reps.map((r) => ({ charge, reps: r, faite: true })) }]
});
const avec = (...sessions: SessionRecord[]): AppData => ({ ...defaultData(), sessions });

/** Ce que l'app affiche pour un exercice, cette semaine-là. */
function prevu(id: SeanceId, exerciceId: string, semaine: number, data = defaultData()) {
  const date = le(semaine, JOUR[id]!);
  vi.useFakeTimers({ now: date });
  const seance = seanceDuJour(id, data, date);
  const i = seance.exercices.findIndex((e) => e.id === exerciceId);
  if (i < 0) return null;
  const log = nouvelleSession(seance, data).exercices[i];
  return { varianteId: log.varianteId, charge: log.series[0].charge, reps: log.series.map((x) => x.reps ?? x.dureeSec), exo: seance.exercices[i], log };
}
const ligne = (id: SeanceId, exo: string, s: number, data?: AppData) => {
  const p = prevu(id, exo, s, data);
  return p && [p.charge, p.reps.join(" ")];
};

describe("Calendrier de la reprise", () => {
  it("compte les semaines depuis le lundi 4 janvier", () => {
    const d = defaultData();
    expect(semaineDuPlan(d, new Date(2027, 0, 1))).toBe(1);
    expect(semaineDuPlan(d, new Date(2027, 0, 10, 23, 59))).toBe(1);
    expect(semaineDuPlan(d, new Date(2027, 0, 11))).toBe(2);
    expect(semaineDuPlan(d, new Date(2027, 2, 7, 20))).toBe(9);
    expect(semaineDuPlan(d, new Date(2027, 2, 8))).toBeNull();
    expect(semaineDuPlan(d, new Date(2027, 2, 29, 12))).toBeNull(); // changement d'heure
  });
  it("une semaine refaite décale toute la suite", () => {
    const d = defaultData();
    d.settings.semainesRefaites = 1;
    expect(semaineDuPlan(d, le(3, 2))).toBe(2);
    expect(semaineDuPlan(d, le(10, 2))).toBe(9);
  });
  it("propose mardi bras, mercredi jambes, samedi haut du corps", () => {
    const fait = (type: SeanceId, s: number) => passe(type, new Date(le(s, JOUR[type]!).getTime() - 3600e3), "x", "v", 1, [1]);
    const sugg = (s: number, j: number, ...f: SeanceId[]) => seanceSuggeree("salle", avec(...f.map((t) => fait(t, s))), le(s, j));
    expect(seanceSuggeree("salle", avec(passe("B", new Date(2026, 9, 24), "x", "v", 1, [1])), new Date(2027, 0, 1))).toBe("D");
    expect(sugg(1, 2)).toBe("D");
    expect(sugg(1, 3, "D")).toBe("B");
    expect(sugg(1, 3)).toBe("B");
    expect(sugg(1, 4, "D", "B")).toBe("H"); // pas d'optionnelle avant la semaine 3
    expect(sugg(3, 4, "D", "B")).toBe("O");
    expect(sugg(3, 6, "D")).toBe("H");
    expect(sugg(3, 7, "D", "B", "H")).toBe("D");
  });
});

describe("Paliers écrits", () => {
  it("suit le tableau des charges et des séries", () => {
    expect(ligne("D", "hammer-curl", 1)).toEqual([8, "10 10"]);
    expect(ligne("D", "hammer-curl", 3)).toEqual([10, "10 10 10"]);
    expect(ligne("D", "rot-ext-d", 1)).toEqual([10, "15 15"]);
    expect(ligne("D", "rot-ext-d", 5)).toEqual([10, "15 15 15"]);
    expect(ligne("B", "presse", 2)).toEqual([150, "8 8"]);
    expect(ligne("H", "tirage-vertical", 1)).toEqual([35, "8 8"]);
    expect(ligne("H", "tirage-vertical", 4)).toEqual([40, "8 8 8"]);
    expect(ligne("H", "tirage-vertical", 6)).toEqual([45, "8 8 8"]);
    expect(prevu("H", "rowing", 1)!.varianteId).toBe("tg-lowrow");
    expect(prevu("H", "rotation-ext-a", 1)!.varianteId).toBe("rot-elastique");
  });
  it("ramène les sauts par étapes", () => {
    const sauts = (s: number) => ["sautillements-b", "equilibre-b", "cmj", "saut-elan", "bonds-lateraux"].map((e) => prevu("B", e, s)?.reps.join(" ") ?? "-");
    expect(sauts(1)).toEqual(["20 20", "30 30 30", "-", "-", "-"]);
    expect(sauts(3)).toEqual(["-", "-", "3 3 3", "-", "4 4"]);
    expect(sauts(6)).toEqual(["-", "-", "3 3 3", "-", "4 4"]);
    expect(sauts(7)).toEqual(["-", "-", "3 3 3", "3 3", "4 4"]);
    expect(sauts(8)).toEqual(["-", "-", "3 3 3 3", "3 3 3", "4 4 4"]);
    expect(sauts(9)).toEqual(["-", "-", "3", "-", "-"]);
    expect(sauts(10)).toEqual(["-", "-", "3 3 3 3", "3 3 3", "4 4 4"]);
  });
  it("ne monte pas pendant les semaines fixes, même après « Facile »", () => {
    const d = avec(passe("H", le(3, 6), "tirage-vertical", "tg-vertical", 40, [8, 8, 8], "facile"));
    expect(ligne("H", "tirage-vertical", 4, d)).toEqual([40, "8 8 8"]);
  });
  it("descend d'un cran après « Trop dur » en semaine fixe, et ne remonte qu'au palier suivant", () => {
    const d = avec(passe("H", le(3, 6), "tirage-vertical", "tg-vertical", 40, [8, 8, 6], "dur"));
    expect(ligne("H", "tirage-vertical", 4, d)).toEqual([37.5, "8 8 8"]);
    d.sessions.push(passe("H", le(4, 6), "tirage-vertical", "tg-vertical", 37.5, [8, 8, 8], "bien"));
    expect(ligne("H", "tirage-vertical", 5, d)![0]).toBe(37.5);
    expect(ligne("H", "tirage-vertical", 6, d)![0]).toBe(45);
  });
  it("passe à la charge suivante du programme dès l'objectif tenu, à partir de la semaine 6", () => {
    const d = avec(passe("H", le(6, 6), "tirage-vertical", "tg-vertical", 45, [8, 8, 8], "bien"));
    expect(ligne("H", "tirage-vertical", 7, d)).toEqual([50, "6 6 6"]);
    const h = avec(passe("D", le(5, 2), "hammer-curl", "hammer-halt", 10, [10, 10, 10], "facile"));
    expect(ligne("D", "hammer-curl", 6, h)![0]).toBe(10);
    h.sessions.push(passe("D", le(6, 2), "hammer-curl", "hammer-halt", 10, [10, 10, 10], "bien"));
    expect(ligne("D", "hammer-curl", 7, h)).toEqual([12, "8 8 8"]);
  });
  it("garde les charges de jambes de la semaine 6 en semaines 7 et 8", () => {
    const d = avec(passe("B", le(6, 3), "presse", "tg-legpress", 200, [8, 8, 8], "facile"));
    expect(ligne("B", "presse", 7, d)![0]).toBe(200);
  });
  it("monte l'incliné en semaines 6 et 8 seulement, après 3 × 10 propres", () => {
    const d = avec(passe("H", le(5, 6), "dev-incline", "hs-incline", 15, [10, 10, 10], "bien"));
    expect(ligne("H", "dev-incline", 6, d)).toEqual([17.5, "8 8 8"]);
    d.sessions.push(passe("H", le(6, 6), "dev-incline", "hs-incline", 17.5, [10, 10, 10], "facile"));
    expect(ligne("H", "dev-incline", 7, d)![0]).toBe(17.5);
    expect(ligne("H", "dev-incline", 8, d)![0]).toBe(20);
    const rate = avec(passe("H", le(5, 6), "dev-incline", "hs-incline", 15, [10, 9, 8], "bien"));
    expect(ligne("H", "dev-incline", 6, rate)![0]).toBe(15);
  });
  it("durcit l'élastique seulement après deux séances faciles", () => {
    const s = (n: number, e: Effort) => passe("H", le(n, 6), "rotation-ext-a", "rot-elastique", 10, [15, 15], e);
    expect(ligne("H", "rotation-ext-a", 6, avec(s(4, "facile"), s(5, "facile")))![0]).toBe(15);
    expect(ligne("H", "rotation-ext-a", 6, avec(s(4, "bien"), s(5, "facile")))![0]).toBe(10);
  });
  it("garde en semaine 9 la charge de la semaine 8", () => {
    const d = avec(passe("H", le(8, 6), "tirage-vertical", "tg-vertical", 50, [8, 8, 8], "facile"));
    expect(ligne("H", "tirage-vertical", 9, d)).toEqual([50, "8 8"]);
  });
  it("une machine choisie reste choisie jusqu'au palier suivant", () => {
    const d = avec(passe("H", le(1, 6), "rowing", "hs-row", 30, [10, 10], "bien"));
    d.exerciseState.rowing = { varianteActive: "hs-row", parVariante: {} };
    expect(prevu("H", "rowing", 2, d)!.varianteId).toBe("hs-row");
    expect(prevu("H", "rowing", 3, d)!.varianteId).toBe("tg-lowrow");
  });
});

describe("Séances adaptées", () => {
  const ids = (id: SeanceId, data: AppData, date: Date, courte = false) => seanceDuJour(id, data, date, courte).exercices.map((e) => e.id);
  it("met la coiffe à la fin des jambes quand la séance bras a été sautée", () => {
    expect(ids("B", defaultData(), le(3, 3))).toContain("rot-ext-d");
    expect(ids("B", avec(passe("D", le(3, 2), "x", "v", 1, [1])), le(3, 3))).not.toContain("rot-ext-d");
    expect(ids("B", defaultData(), le(3, 2))).not.toContain("rot-ext-d");
  });
  it("raccourcit sans jamais toucher au bloc coiffe", () => {
    const d = ids("D", defaultData(), le(3, 2), true);
    expect(d).toContain("rot-ext-d");
    expect(d).not.toContain("wrist-curl");
    expect(ids("H", defaultData(), le(3, 6), true)).not.toContain("pullover-activation");
  });
  it("alterne le duo de poignet et le farmer hold", () => {
    const optionnels = (s: number) => seanceDuJour("D", defaultData(), le(s, 2)).exercices.filter((e) => e.optionnel).map((e) => e.id);
    expect(optionnels(3)).toEqual(["grip-long"]);
    expect(optionnels(4)).toEqual(["wrist-curl", "reverse-wrist-curl"]);
  });
  it("propose des séries légères avant la presse", () => {
    const p = prevu("B", "presse", 1)!;
    expect(monteeEnCharge(p.exo, p.log)).toEqual([80, 110]);
    p.log.series[0].faite = true;
    expect(monteeEnCharge(p.exo, p.log)).toEqual([]);
  });
  it("ne touche ni aux séances maison, ni au programme après la semaine 9", () => {
    expect(seanceDuJour("M1", defaultData(), le(1, 2)).exercices.every((e) => !e.etape)).toBe(true);
    const h = seanceDuJour("H", defaultData(), le(10, 6)).exercices;
    expect(h.every((e) => !e.etape)).toBe(true);
    expect(objectifDuJour(h[1], "tg-vertical", defaultData()).charge).toBeUndefined();
  });
});
