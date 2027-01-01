import { describe, expect, it } from "vitest";
import { getConseil } from "../src/data/conseils";
import { seanceDuJour } from "../src/data/plan";
import { getSeance, getSeances } from "../src/data/program";
import { objectif } from "../src/progression";
import { blocs, blocSuivant, changerCran, cloturer, derniereFois, nouvelleSession, passer, reposApres, ressentisManquants, resume, secondesRestantes, serieSuivante } from "../src/seance";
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
  it("ignore une séance raccourcie, dans un sens comme dans l'autre", () => {
    const plein = { charge: 50, reps: [10, 10, 10] };
    const court = { charge: 50, reps: [7] };
    expect(calcul([{ ilYa: 10, ...plein }, { ilYa: 7, ...court }, { ilYa: 5, ...plein }]).charge).toBe(52.5);
    expect(calcul([{ ilYa: 10, ...plein }, { ilYa: 7, ...plein }, { ilYa: 5, ...court }]).charge).toBe(52.5);
  });
  it("continue de progresser sans charge au-delà de la fourchette", () => {
    const f = (n: number) => ({ reps: [n, n, n] });
    const sans = exo({ sansCharge: true });
    expect(calcul([{ ilYa: 9, ...f(10) }, { ilYa: 7, ...f(10) }], sans).valeurs).toEqual([12, 12, 12]);
    expect(calcul([{ ilYa: 9, ...f(10) }, { ilYa: 7, ...f(12) }], sans).valeurs).toEqual([12, 12, 12]);
    expect(calcul([{ ilYa: 9, ...f(12) }, { ilYa: 7, ...f(12) }], sans).valeurs).toEqual([14, 14, 14]);
  });
  it("ne prend pas un changement de machine pour un arrêt", () => {
    const e = exo({ variantes: [{ id: "v", nom: "V", rang: 1 }, { id: "w", nom: "W", rang: 2 }] as Exercice["variantes"] });
    const s = seancesDe("x", [{ ilYa: 20, charge: 50, reps: [10, 10, 10] }, { ilYa: 3, charge: 30, reps: [10, 10, 10] }]);
    s[1].exercices[0].varianteId = "w";
    expect(objectif(e, "v", s, 2.5, maintenant).charge).toBe(50);
  });
  it("bloque la coiffe dès qu'une gêne est notée", () => {
    const coiffe = exo({ id: "rotation-ext-a", repsMin: 15, repsMax: 15 });
    const f = { charge: 30, reps: [15, 15, 15], effort: "facile" as const };
    expect(calcul([{ ilYa: 10, ...f, gene: 1 }, { ilYa: 7, ...f }], coiffe).charge).toBe(30);
  });
  it("allonge les tenues de 5 secondes, en partant 10 secondes sous la cible", () => {
    const tenue = exo({ mode: "duree", dureeCibleSec: 40, repsMin: undefined, repsMax: undefined });
    expect(calcul([], tenue).valeurs).toEqual([30, 30, 30]);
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
  it("arrêter un exercice en route garde ses séries, passer un exercice intact le note passé", () => {
    const s = nouvelleSession(seance, vide());
    valider(s, "tirage-vertical", 0);
    const log = s.exercices.find((e) => e.exerciceId === "tirage-vertical")!;
    passer(log);
    expect([log.saute, log.series.length]).toEqual([false, 1]);
    passer(s.exercices[0]);
    expect(s.exercices[0].saute).toBe(true);
  });
  it("redemande le ressenti tant qu'il manque", () => {
    const s = nouvelleSession(seance, vide());
    const log = s.exercices.find((e) => e.exerciceId === "tirage-vertical")!;
    for (const x of log.series) x.faite = true;
    expect(ressentisManquants(seance, s).map((e) => e.id)).toEqual(["tirage-vertical"]);
    log.effort = "bien";
    expect(ressentisManquants(seance, s)).toEqual([]);
  });
  it("recalcule les séries à faire quand le cran change, sans toucher à un réglage manuel", () => {
    const e = seance.exercices.find((x) => x.id === "tirage-vertical")!;
    const d = vide();
    const passe = seancesDe(e.id, [{ ilYa: 0, charge: 50, reps: [8, 8, 8], effort: "facile" }]);
    passe[0].dateDebut = new Date(Date.now() - 5 * JOUR).toISOString();
    passe[0].exercices[0].varianteId = "tg-vertical";
    d.sessions = passe;
    const log = nouvelleSession(seance, d).exercices.find((x) => x.exerciceId === e.id)!;
    expect(log.series[0].charge).toBe(52.5);
    log.series[2].charge = 47;
    changerCran(log, e, d, 5);
    expect(log.series.map((x) => x.charge)).toEqual([55, 55, 47]);
  });
  it("retire l'optionnel non commencé à la clôture, et garde le reste", () => {
    const s = nouvelleSession(seance, vide());
    const optionnel = seance.exercices.find((e) => e.optionnel)!;
    expect(cloturer(s, seance).exercices.length).toBe(seance.exercices.length - 1);
    valider(s, optionnel.id, 0);
    expect(cloturer(s, seance).exercices.length).toBe(seance.exercices.length);
  });
  it("tient dans la pause de midi pour chaque séance en salle", () => {
    for (let semaine = 0; semaine < 11; semaine++)
      for (const [id, jour] of [["D", 5], ["B", 6], ["O", 7], ["H", 9]] as const) {
        const date = new Date(2027, 0, jour + 7 * semaine, 12);
        const d = vide();
        d.sessions = [{ id: "d", type: "D", dateDebut: new Date(2027, 0, 5 + 7 * semaine, 11).toISOString(), statut: "terminee", exercices: [], routineFaite: false, cardio: { fait: false } }];
        const minutes = (courte: boolean) => {
          const s = seanceDuJour(id, d, date, courte);
          return secondesRestantes(s, nouvelleSession(s, d)) / 60;
        };
        expect(minutes(false), `${id} semaine ${semaine + 1}`).toBeLessThan(55);
        expect(minutes(true), `${id} courte`).toBeLessThan(50);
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

describe("Fiche de séance", () => {
  it("rappelle le dernier passage à la charge de travail", () => {
    const passages = (f: Fait[]) => derniereFois(exo(), "v", seancesDe("x", f));
    expect(passages([])).toBeUndefined();
    expect(passages([{ ilYa: 9, charge: 40, reps: [8, 8, 8] }, { ilYa: 2, charge: 42.5, reps: [9, 9, 8] }])).toBe("42,5 × 9, 9, 8");
    expect(passages([{ ilYa: 2, charge: 40, reps: [8, 8, 8] }])).toBe("40 × 8");
    expect(derniereFois(exo(), "autre", seancesDe("x", [{ ilYa: 2, charge: 40, reps: [8] }]))).toBeUndefined();
  });

  it("résume un exercice fermé selon son avancement", () => {
    const e = exo();
    const log = { exerciceId: "x", varianteId: "v", saute: false, series: [1, 2, 3].map(() => ({ charge: 37.5, reps: 8, faite: false })) };
    expect(resume(e, log)).toBe("3 × 8, 37,5 kg");
    expect(resume(e, { ...log, series: log.series.map((x) => ({ ...x, charge: undefined })) })).toBe("3 × 8, à choisir");
    log.series[0].faite = true;
    expect(resume(e, log)).toBe("1 sur 3");
    expect(resume(e, { ...log, series: log.series.map((x) => ({ ...x, faite: true })) })).toBe("Fait");
    expect(resume(e, { ...log, saute: true })).toBe("Passé");
  });
});
