import { describe, expect, it } from "vitest";
import { getGeste, TOUS_LES_GESTES } from "../src/3d/demos";
import { getRoutine, SEANCES_MAISON, SEANCES_SALLE } from "../src/data/program";

const ACTIVES = [...SEANCES_SALLE, ...SEANCES_MAISON];
const fichiers = Object.keys(import.meta.glob("../public/3d/gestes/*.glb")).map((f) => f.split("/").pop()!.replace(".glb", ""));

describe("Gestes 3D", () => {
  it("montre un geste pour chaque variante proposée", () => {
    const sans = ACTIVES.flatMap((s) => s.exercices.flatMap((e) => e.variantes.filter((v) => !v.interdit && !getGeste(v.id)).map((v) => v.id)));
    expect(sans).toEqual([]);
  });

  it("montre un geste pour chaque mouvement d'échauffement", () => {
    const sans = ACTIVES.flatMap((s) => getRoutine(s.routineId)?.items ?? []).filter((i) => !getGeste(i.id)).map((i) => i.id);
    expect(sans).toEqual([]);
  });

  it("a exactement les fichiers dont l'app se sert", () => {
    expect(fichiers.sort()).toEqual(TOUS_LES_GESTES);
  });
});
