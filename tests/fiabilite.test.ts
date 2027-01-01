import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sauvegarde from "../data/suivi.json";
import { getSeance } from "../src/data/program";
import { dateHeureLocale, jourLocal } from "../src/dates";
import { appliquerPerformances, nouvelleSession, reconcilierBrouillon } from "../src/seance";
import { defaultData, KEY_ILLISIBLE, lireIllisible, loadData, oublierIllisible, saveData } from "../src/storage";
import { toSyncPayload } from "../src/sync/filter";
import { fusionner, lireSauvegarde } from "../src/sync/fusion";
import { synchroniser, toBase64 } from "../src/sync/github";
import type { AppData, SessionRecord } from "../src/types";

const decoder = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

const seance = getSeance("H")!;

function session(id: string, jour: string, charge = 50): SessionRecord {
  return {
    id,
    type: "H",
    dateDebut: `${jour}T10:00:00.000Z`,
    dateFin: `${jour}T11:00:00.000Z`,
    statut: "terminee",
    routineFaite: true,
    cardio: { fait: false },
    exercices: [
      { exerciceId: "tirage-vertical", varianteId: "tg-vertical", saute: false, series: [{ charge, reps: 9, faite: true }] }
    ]
  };
}

function donnees(...sessions: SessionRecord[]): AppData {
  const d = defaultData();
  d.settings.github = { ...d.settings.github, owner: "moi", token: "t" };
  return { ...d, sessions };
}

const publier = (d: AppData) => JSON.parse(JSON.stringify(toSyncPayload(d)));

describe("Historique versionné", () => {
  it("contient les séances du 2 au 6 août, un temps écrasées", () => {
    const debut = sauvegarde.sessions.filter((s) => s.dateDebut < "2026-08-07").map((s) => s.type);
    expect(debut).toEqual(["B", "C", "D", "E"]);
  });
});

describe("Aller-retour du fichier public", () => {
  it("ne perd ni séance, ni charge, ni test", () => {
    const p = publier(lireSauvegarde(sauvegarde)!.data);
    expect(p.sessions).toHaveLength(sauvegarde.sessions.length);
    expect(p.chargesReference).toHaveLength(sauvegarde.chargesReference.length);
    expect(p.tests).toHaveLength(sauvegarde.tests.length);
  });
});

describe("Lecture et fusion des sauvegardes", () => {
  it("lit le fichier public de GitHub, sans exerciseState", () => {
    const lue = lireSauvegarde(sauvegarde)!;
    expect(lue.partielle).toBe(true);
    expect(lue.data.sessions).toHaveLength(sauvegarde.sessions.length);
    expect(Object.keys(lue.data.exerciseState).length).toBeGreaterThan(0);
  });

  it("refuse un contenu non reconnu", () => {
    for (const x of [null, [], {}, { schemaVersion: 1, sessions: [{}] }, { schemaVersion: 1, sessions: [] }])
      expect(lireSauvegarde(x)).toBeNull();
  });

  it("garde les séances des deux côtés, la version locale gagnant en cas de doublon", () => {
    const local = donnees({ ...session("a", "2026-10-02"), note: "privée" }, session("c", "2026-10-05"));
    const autre = donnees(session("a", "2026-10-02"), session("b", "2026-10-03"));
    const f = fusionner(local, autre);
    expect(f.sessions.map((s) => s.id)).toEqual(["a", "b", "c"]);
    expect(f.sessions[0].note).toBe("privée");
  });

  it("complète les charges par variante sans remplacer celles du téléphone", () => {
    const local = donnees();
    local.exerciseState = { x: { varianteActive: "v1", parVariante: { v1: { derniereCharge: 50 } } } };
    const autre = donnees();
    autre.exerciseState = { x: { varianteActive: "v2", parVariante: { v1: { derniereCharge: 10 }, v2: { derniereCharge: 20 } } } };
    expect(fusionner(local, autre).exerciseState.x).toEqual({
      varianteActive: "v1",
      parVariante: { v1: { derniereCharge: 50 }, v2: { derniereCharge: 20 } }
    });
  });
});

describe("Séance faite sur un téléphone vide, avant la restauration", () => {
  it("garde le record de la sauvegarde et les charges des exercices non faits", () => {
    const autre = donnees();
    const complet = { chargeReference: 50, derniereCharge: 50, meilleurePerf: { valeur: 50, unite: "kg" as const, date: "2026-10-02" } };
    autre.exerciseState = {
      "tirage-vertical": { varianteActive: "tg-vertical", parVariante: { "tg-vertical": complet } },
      "dev-incline": { varianteActive: "v", parVariante: { v: complet } }
    };
    const s = session("a", "2026-12-30", 20);
    s.exercices.push({ exerciceId: "dev-incline", varianteId: "v", saute: false, series: [{ charge: 5, faite: false }] });
    const f = fusionner(appliquerPerformances(donnees(), s), autre).exerciseState;
    expect(f["tirage-vertical"].parVariante["tg-vertical"]).toEqual({ ...complet, derniereCharge: 20, chargeReference: 20 });
    expect(f["dev-incline"].parVariante.v).toEqual(complet);
  });
});

describe("Synchronisation GitHub", () => {
  let distant: { sha: string; texte: string } | null;
  let ecrits: string[];
  let statutsPut: number[];
  let statutGet: number;

  beforeEach(() => {
    distant = null;
    ecrits = [];
    statutsPut = [];
    statutGet = 200;
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const accept = (init.headers as Record<string, string>).Accept;
      if (init.method === "PUT") {
        const statut = statutsPut.shift() ?? 200;
        if (statut !== 200) return new Response("{}", { status: statut });
        const corps = JSON.parse(init.body as string);
        expect(corps.sha).toBe(distant?.sha);
        ecrits.push(decoder(corps.content));
        return Response.json({ content: { sha: "nouveau" } });
      }
      if (statutGet !== 200) return new Response("{}", { status: statutGet });
      if (!distant) return new Response("{}", { status: 404 });
      if (accept.includes("raw")) return new Response(distant.texte);
      const gros = distant.texte.length > 1_000_000;
      return Response.json({ sha: distant.sha, content: gros ? "" : toBase64(distant.texte) });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const publierDistant = (d: AppData) => (distant = { sha: "ancien", texte: JSON.stringify(publier(d)) });
  const idsEcrits = () => JSON.parse(ecrits[ecrits.length - 1]).sessions.map((s: { id: string }) => s.id);

  it("ne supprime jamais une séance présente seulement sur GitHub", async () => {
    publierDistant(donnees(session("ancienne", "2026-08-02")));
    const res = await synchroniser(donnees(session("neuve", "2026-10-30")), "salle");
    expect(res.ok && res.distantes?.sessions.map((s) => s.id)).toEqual(["ancienne"]);
    expect(idsEcrits()).toEqual(["ancienne", "neuve"]);
  });

  it("restaure un téléphone vide sans rien écrire", async () => {
    publierDistant(donnees(session("ancienne", "2026-08-02")));
    const res = await synchroniser(donnees(), "salle");
    expect(res.ok && res.distantes?.sessions).toHaveLength(1);
    expect(ecrits).toHaveLength(0);
  });

  it("relit et refusionne si le fichier change pendant l'envoi", async () => {
    publierDistant(donnees(session("ancienne", "2026-08-02")));
    statutsPut = [409];
    expect((await synchroniser(donnees(session("neuve", "2026-10-30")), "salle")).ok).toBe(true);
    expect(ecrits).toHaveLength(1);
  });

  it("n'écrit rien si le fichier distant est illisible", async () => {
    distant = { sha: "ancien", texte: "<<<<<<< conflit" };
    const res = await synchroniser(donnees(session("neuve", "2026-10-30")), "salle");
    expect(res).toMatchObject({ ok: false, message: expect.stringContaining("illisible") });
    expect(ecrits).toHaveLength(0);
  });

  it("signale un token expiré comme tel", async () => {
    statutGet = 401;
    expect(await synchroniser(donnees(), "salle")).toMatchObject({ ok: false, message: expect.stringContaining("401") });
  });

  it("supporte un historique de plusieurs années (plus de 1 Mo)", async () => {
    const modele = session("s", "2026-08-02");
    modele.exercices = Array.from({ length: 8 }, () => ({ ...modele.exercices[0], series: Array(3).fill(modele.exercices[0].series[0]) }));
    const beaucoup = Array.from({ length: 1000 }, (_, i) => ({ ...modele, id: `s${i}` }));
    publierDistant(donnees(...beaucoup));
    expect(distant!.texte.length).toBeGreaterThan(1_000_000);
    const res = await synchroniser(donnees(session("neuve", "2026-10-30")), "salle");
    expect(res).toMatchObject({ ok: true });
    expect(idsEcrits()).toHaveLength(1001);
  });

  it("encode correctement les accents à cheval sur deux blocs", () => {
    const texte = "a" + "é".repeat(20_000);
    expect(decoder(toBase64(texte))).toBe(texte);
  });
});

describe("Brouillon et changement de programme", () => {
  it("rattache les séries par exercice quand l'ordre change", () => {
    const b = nouvelleSession(seance, donnees());
    b.exercices.reverse();
    const cible = b.exercices.find((e) => e.exerciceId === "tirage-vertical")!;
    cible.series[0] = { charge: 50, reps: 9, faite: true };
    const r = reconcilierBrouillon(b, seance, donnees());
    expect(r.exercices.map((e) => e.exerciceId)).toEqual(seance.exercices.map((e) => e.id));
    expect(r.exercices.find((e) => e.exerciceId === "tirage-vertical")!.series[0].faite).toBe(true);
  });

  it("ajoute les nouveaux exercices et garde les séries faites d'un exercice retiré", () => {
    const b = nouvelleSession(seance, donnees());
    b.exercices = [
      { exerciceId: "retire-fait", varianteId: "v", saute: false, series: [{ charge: 10, faite: true }] },
      { exerciceId: "retire-vide", varianteId: "v", saute: false, series: [{ faite: false }] }
    ];
    const ids = reconcilierBrouillon(b, seance, donnees()).exercices.map((e) => e.exerciceId);
    expect(ids).toEqual([...seance.exercices.map((e) => e.id), "retire-fait"]);
  });
});

describe("Performances", () => {
  it("met à jour dernière charge et record sans baisser le record", () => {
    let d = appliquerPerformances(donnees(), session("a", "2026-10-02", 50));
    d = appliquerPerformances(d, session("b", "2026-10-05", 45));
    const v = d.exerciseState["tirage-vertical"].parVariante["tg-vertical"];
    expect(v.derniereCharge).toBe(45);
    expect(v.meilleurePerf).toMatchObject({ valeur: 50, unite: "kg" });
  });
});

describe("Stockage local", () => {
  let stock: Map<string, string>;
  beforeEach(() => {
    stock = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => stock.get(k) ?? null,
      setItem: (k: string, v: string) => void stock.set(k, v),
      removeItem: (k: string) => void stock.delete(k)
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("met de côté un contenu illisible au lieu de l'écraser", () => {
    stock.set("suivi-muscu:v1", '{"schemaVersion":1,"sessions":[tronqué');
    saveData(loadData());
    expect(stock.get(KEY_ILLISIBLE)).toContain("tronqué");
  });

  it("garde aussi un deuxième contenu illisible", () => {
    for (const t of ["{premier", "{second"]) {
      stock.set("suivi-muscu:v1", t);
      saveData(loadData());
    }
    expect(lireIllisible()).toContain("{premier");
    expect(lireIllisible()).toContain("{second");
  });

  it("n'écrase pas l'original si la mise de côté est impossible", () => {
    stock.set("suivi-muscu:v1", "{tronqué");
    const setItem = localStorage.setItem;
    localStorage.setItem = () => {
      throw new DOMException("plein", "QuotaExceededError");
    };
    const d = loadData();
    localStorage.setItem = setItem;
    expect(saveData(d)).toBe(false);
    expect(stock.get("suivi-muscu:v1")).toBe("{tronqué");
    expect(lireIllisible()).toBe("{tronqué");
    oublierIllisible();
    expect(saveData(d)).toBe(true);
  });

  it("redemande une synchronisation au téléphone venant de l'ancienne version", () => {
    stock.set("suivi-muscu:v1", JSON.stringify({ ...defaultData(), sync: { statut: "ok", lastSha: "abc" } }));
    saveData(loadData());
    expect(loadData().sync).toEqual({ statut: "local-modifie" });
  });

  it("signale une écriture refusée sans planter", () => {
    vi.stubGlobal("localStorage", {
      setItem: () => {
        throw new DOMException("plein", "QuotaExceededError");
      }
    });
    expect(saveData(defaultData())).toBe(false);
  });
});

describe("Dates", () => {
  it("utilise le jour local, pas le jour UTC", () => {
    const minuitTrente = new Date(2026, 11, 25, 0, 30);
    expect(jourLocal(minuitTrente.toISOString())).toBe("2026-12-25");
    expect(dateHeureLocale(minuitTrente)).toBe("2026-12-25 00:30");
  });
});
