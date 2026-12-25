import { describe, expect, it } from "vitest";
import { getConseil } from "../src/data/conseils";
import { getSeance, getSeances } from "../src/data/program";
import { objectif } from "../src/progression";
import { blocs, blocSuivant, cloturer, nouvelleSession, reposApres, secondesRestantes, serieSuivante } from "../src/seance";
import type { AppData, Effort, Exercice, SessionRecord } from "../src/types";
import { toSyncPayload } from "../src/sync/filter";

const vide = (): AppData => ({
  schemaVersion: 1,
  settings: { github: { owner: "", repo: "", branch: "main", path: "", pathMaison: "", token: "" }, theme: "auto", son: true },
  exerciseState: {},
  sessions: [],
  tests: [],
  sync: { statut: "jamais" }
});

const JOUR = 24 * 3600 * 1000;
const maintenant = Date.parse("2027-02-01T12:00:00Z");
const exo = (o: Partial<Exercice> = {}) =>
  ({ id: "x", nom: "X", mode: "reps", series: 3, repsMin: 8, repsMax: 10, reposSec: 90, variantes: [{ id: "v", nom: "V", rang: 1 }], ...o }) as Exercice;

interface Fait { ilYa: number; charge?: number; reps: number[]; effort?: Effort; gene?: number }
const seancesDe = (id: string, faits: Fait[], cle: "reps" | "dureeSec" = "reps"): SessionRecord[] =>
  faits.map((f, i) => ({
    id: `s${i}`,
    type: "H",
    dateDebut: new Date(maintenant - f.ilYa * JOUR).toISOString(),
    statut: "terminee",
    routineFaite: true,
    cardio: { fait: false },
    gene: f.gene === undefined ? undefined : { zone: "Épaule", note: f.gene },
    exercices: [{ exerciceId: id, varianteId: "v", saute: false, effort: f.effort, series: f.reps.map((n) => ({ charge: f.charge, [cle]: n, faite: true })) }]
  }));
const calcul = (faits: Fait[], e = exo(), cran = 2.5) =>
  objectif(e, "v", seancesDe(e.id, faits, e.mode === "duree" ? "dureeSec" : "reps"), cran, maintenant);

describe("Objectif du jour", () => {
  it("ne propose pas de charge la première fois", () => {
    const o = calcul([]);
    expect(o.charge).toBeUndefined();
    expect(o.valeurs).toEqual([10, 10, 10]);
  });
  it("ajoute une répétition tant que le haut de la fourchette n'est pas atteint", () => {
    expect(calcul([{ ilYa: 7, charge: 50, reps: [9, 9, 8] }])).toMatchObject({ charge: 50, valeurs: [9, 9, 9] });
  });
  it("monte tout de suite si c'était facile, sinon après deux séances pleines", () => {
    const plein = { charge: 50, reps: [10, 10, 10] };
    expect(calcul([{ ilYa: 7, ...plein, effort: "facile" }])).toMatchObject({ charge: 52.5, valeurs: [8, 8, 8] });
    expect(calcul([{ ilYa: 7, ...plein, effort: "bien" }]).charge).toBe(50);
    expect(calcul([{ ilYa: 10, ...plein }, { ilYa: 7, ...plein }]).charge).toBe(52.5);
  });
  it("ne monte ni après « Trop dur », ni après une gêne au-dessus de 3", () => {
    const plein = { charge: 50, reps: [10, 10, 10] };
    expect(calcul([{ ilYa: 10, ...plein }, { ilYa: 7, ...plein, effort: "dur" }]).charge).toBe(50);
    expect(calcul([{ ilYa: 10, ...plein }, { ilYa: 7, ...plein, gene: 4 }]).charge).toBe(50);
    expect(calcul([{ ilYa: 10, ...plein }, { ilYa: 7, ...plein, gene: 3 }]).charge).toBe(52.5);
  });
  it("baisse d'un cran quand les séries passent sous la fourchette", () => {
    expect(calcul([{ ilYa: 7, charge: 50, reps: [8, 7, 6], effort: "dur" }]).charge).toBe(47.5);
  });
  it("allège après une absence, sans jamais dépasser l'ancienne charge", () => {
    expect(calcul([{ ilYa: 20, charge: 50, reps: [10, 10, 10] }]).charge).toBe(45);
    expect(calcul([{ ilYa: 60, charge: 50, reps: [10, 10, 10] }]).charge).toBe(37.5);
    expect(calcul([{ ilYa: 60, charge: 2, reps: [10, 10, 10] }]).charge).toBe(2);
  });
  it("demande 4 répétitions de plus avant un cran supérieur à 10 %", () => {
    const f = { charge: 10, reps: [10, 10, 10], effort: "facile" as const };
    expect(calcul([{ ilYa: 7, ...f }]).charge).toBe(10);
    expect(calcul([{ ilYa: 7, ...f, reps: [14, 14, 14] }], exo(), 2).charge).toBe(12);
  });
  it("ne monte la coiffe qu'après deux séances faciles", () => {
    const coiffe = exo({ id: "rotation-ext-a", repsMin: 15, repsMax: 15 });
    const f = { charge: 30, reps: [15, 15, 15] };
    expect(calcul([{ ilYa: 10, ...f }, { ilYa: 7, ...f, effort: "facile" }], coiffe).charge).toBe(30);
    expect(calcul([{ ilYa: 10, ...f, effort: "facile" }, { ilYa: 7, ...f, effort: "facile" }], coiffe).charge).toBe(32.5);
  });
  it("allonge les tenues de 5 secondes", () => {
    const tenue = exo({ mode: "duree", dureeCibleSec: 40, repsMin: undefined, repsMax: undefined });
    expect(calcul([{ ilYa: 7, charge: 60, reps: [30, 30, 30] }], tenue).valeurs).toEqual([35, 35, 35]);
  });
});

describe("Déroulé de la séance", () => {
  const seance = getSeance("H")!;
  const valider = (s: SessionRecord, id: string, n: number) => {
    s.exercices.find((e) => e.exerciceId === id)!.series[n].faite = true;
  };

  it("groupe les duos, et les sépare sur demande", () => {
    const duo = blocs(seance).find((b) => b.length === 2)!;
    expect(blocs(seance, [duo[0].superset!]).length).toBe(blocs(seance).length + 1);
  });
  it("alterne les deux exercices et ne donne le repos qu'à la fin du tour", () => {
    const duo = blocs(seance).find((b) => b.length === 2)!;
    const s = nouvelleSession(seance, vide());
    const [a, b] = duo;
    valider(s, a.id, 0);
    expect(serieSuivante(duo, s)).toMatchObject({ exo: { id: b.id }, serie: 0 });
    expect(reposApres(duo, { exo: a, serie: 0 }, s)).toBe(0);
    valider(s, b.id, 0);
    expect(reposApres(duo, { exo: b, serie: 0 }, s)).toBe(75);
    s.exercices.find((e) => e.exerciceId === b.id)!.saute = true;
    expect(reposApres(duo, { exo: a, serie: 1 }, s)).toBe(a.reposSec);
  });
  it("revient aux exercices laissés plus haut, jamais à l'optionnel", () => {
    const liste = blocs(seance);
    const s = nouvelleSession(seance, vide());
    const dernier = liste.findIndex((b) => b[0].optionnel);
    expect(blocSuivant(liste, dernier - 1, s)).toBe(0);
    for (const e of s.exercices) if (e.exerciceId !== liste[dernier][0].id) for (const x of e.series) x.faite = true;
    expect(blocSuivant(liste, 0, s)).toBeNull();
    s.routineFaite = true;
    expect(secondesRestantes(seance, s)).toBe(0);
  });
  it("retire l'optionnel non commencé à la clôture, et garde le reste", () => {
    const s = nouvelleSession(seance, vide());
    const optionnel = seance.exercices.find((e) => e.optionnel)!;
    expect(cloturer(s, seance).exercices.length).toBe(seance.exercices.length - 1);
    valider(s, optionnel.id, 0);
    expect(cloturer(s, seance).exercices.length).toBe(seance.exercices.length);
  });
  it("tient dans la pause de midi pour chaque séance en salle", () => {
    for (const id of ["H", "D", "B"] as const) {
      const minutes = secondesRestantes(getSeance(id)!, nouvelleSession(getSeance(id)!, vide())) / 60;
      expect(minutes, id).toBeLessThan(60);
    }
  });
});

describe("Conseils et confidentialité", () => {
  it("chaque exercice actif a sa fiche", () => {
    const sans = [...getSeances("salle"), ...getSeances("maison")].flatMap((s) => s.exercices).filter((e) => !getConseil(e.id)).map((e) => e.id);
    expect(sans).toEqual([]);
  });
  it("publie le ressenti mais jamais la gêne", () => {
    const d = vide();
    d.sessions = seancesDe("x", [{ ilYa: 1, charge: 50, reps: [10], effort: "facile", gene: 5 }]);
    const texte = JSON.stringify(toSyncPayload(d));
    expect(texte).toContain('"effort":"facile"');
    expect(texte).not.toMatch(/gene|Épaule/);
  });
});
