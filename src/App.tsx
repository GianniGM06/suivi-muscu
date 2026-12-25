import { useEffect, useState } from "react";
import { Home } from "./components/Home";
import { SessionScreen } from "./components/SessionScreen";
import { SummaryScreen, type MajCharge } from "./components/SummaryScreen";
import { SuiviScreen } from "./components/SuiviScreen";
import { SettingsScreen } from "./components/SettingsScreen";
import { TimerBar } from "./components/TimerBar";
import { useTimer } from "./hooks/useTimer";
import { lireIllisible, loadData, oublierIllisible, requestPersistentStorage, saveData } from "./storage";
import { initSound } from "./sound";
import { appliquerPerformances, nbSeriesFaites } from "./seance";
import { fusionner } from "./sync/fusion";
import { configValide, synchroniser } from "./sync/github";
import { exportJsonComplet, nomSeance, telecharger } from "./export/exports";
import type { AppData, Mode, SeanceId, SessionRecord, Settings } from "./types";

type Vue =
  | { nom: "home" }
  | { nom: "session"; seanceId: SeanceId }
  | { nom: "recap"; session: SessionRecord }
  | { nom: "suivi" }
  | { nom: "reglages" };

export default function App() {
  const [data, setData] = useState<AppData>(() => loadData());
  const [vue, setVue] = useState<Vue>({ nom: "home" });
  const [syncEnCours, setSyncEnCours] = useState(false);
  const [ecritureOk, setEcritureOk] = useState(true);
  const [illisible, setIllisible] = useState(() => lireIllisible());
  // Le mode n'est PAS persisté : l'app rouvre toujours sur « Salle ».
  const [mode, setMode] = useState<Mode>("salle");
  const timer = useTimer();

  useEffect(() => {
    requestPersistentStorage();
    // iOS exige un geste utilisateur pour débloquer l'audio
    const unlock = () => {
      initSound();
      document.removeEventListener("touchstart", unlock);
      document.removeEventListener("click", unlock);
    };
    document.addEventListener("touchstart", unlock, { once: true });
    document.addEventListener("click", unlock, { once: true });
  }, []);

  useEffect(() => {
    setEcritureOk(saveData(data));
  }, [data]);

  useEffect(() => {
    const theme = data.settings.theme;
    const racine = document.documentElement;
    if (theme === "auto") racine.removeAttribute("data-theme");
    else racine.setAttribute("data-theme", theme);
  }, [data.settings.theme]);

  const marquerModifie = (d: AppData): AppData =>
    ({ ...d, sync: { ...d.sync, statut: "local-modifie", lastError: undefined } });

  const terminerSession = (session: SessionRecord) => {
    // Charges et records sont enregistrés tout de suite : fermer l'app sur le récap ne perd rien.
    setData((d) =>
      marquerModifie(
        appliquerPerformances(
          { ...d, draft: undefined, sessions: [...d.sessions.filter((s) => s.id !== session.id), session] },
          session
        )
      )
    );
    setVue({ nom: "recap", session });
  };

  const validerRecap = (session: SessionRecord, majs: MajCharge[], rpeGlobal?: number) => {
    setData((d) => {
      const copie = structuredClone(d);
      const rec = copie.sessions.find((s) => s.id === session.id);
      if (rec) rec.rpeGlobal = rpeGlobal;
      for (const m of majs) {
        if (!m.appliquer) continue;
        const st = (copie.exerciseState[m.exerciceId] ??= { varianteActive: m.varianteId, parVariante: {} });
        (st.parVariante[m.varianteId] ??= {}).chargeReference = m.nouvelleCharge;
      }
      return marquerModifie(copie);
    });
  };

  /** Synchronise les deux fichiers (salle + maison) et récupère ce qui n'existe que sur GitHub. */
  const lancerSync = async () => {
    setSyncEnCours(true);
    let envoyees = data;
    let erreur: string | undefined;
    let fichierTrouve = false;
    for (const m of ["salle", "maison"] as const) {
      const res = await synchroniser(envoyees, m);
      if (!res.ok) {
        erreur = res.message;
        break;
      }
      const { distantes } = res;
      if (res.sha) fichierTrouve = true;
      if (distantes) {
        envoyees = fusionner(envoyees, distantes);
        setData((d) => fusionner(d, distantes));
      }
    }
    // GitHub répond aussi « introuvable » quand l'identifiant, le dépôt ou le fichier est mal écrit.
    if (!erreur && !fichierTrouve) erreur = "Aucune sauvegarde trouvée. Vérifie l'identifiant, le dépôt et le fichier dans Réglages.";
    setData((d) => {
      if (erreur) return { ...d, sync: { ...d.sync, statut: "erreur", lastError: erreur } };
      // Une séance ou un test ajouté pendant l'envoi reste à sauvegarder.
      const complet = d.sessions.length === envoyees.sessions.length && d.tests.length === envoyees.tests.length;
      return {
        ...d,
        sync: {
          statut: complet ? "ok" : "local-modifie",
          lastSyncAt: new Date().toISOString()
        }
      };
    });
    setSyncEnCours(false);
  };

  const demarrer = (seanceId: SeanceId) => {
    const brouillon = data.draft;
    if (brouillon && brouillon.type !== seanceId) {
      const n = nbSeriesFaites(brouillon);
      const faites = n > 0 ? ` (${n} série${n > 1 ? "s" : ""} cochée${n > 1 ? "s" : ""})` : "";
      if (!window.confirm(`La séance ${nomSeance(brouillon.type)} est en cours${faites}. L'abandonner et en ouvrir une autre ?`))
        return;
      setData((d) => ({ ...d, draft: undefined }));
    }
    setVue({ nom: "session", seanceId });
  };

  const abandonner = () => {
    if (!window.confirm("Abandonner la séance en cours ? Ses séries seront perdues.")) return;
    setData((d) => ({ ...d, draft: undefined }));
  };

  const importer = (imported: AppData, mode: "remplacer" | "fusionner") => {
    setData((d) => {
      const github = d.settings.github; // token et config actuels toujours conservés
      if (mode === "remplacer") {
        return marquerModifie({ ...imported, settings: { ...imported.settings, github }, draft: undefined });
      }
      return marquerModifie(fusionner(d, imported));
    });
  };

  const syncUtile = data.sync.statut !== "ok" && (data.sessions.length > 0 || data.tests.length > 0 || configValide(data.settings.github));

  return (
    <>
      {!ecritureOk && (
        <div className="alert alert-globale" role="alert">
          <strong>Le téléphone refuse d'enregistrer tes données.</strong>
          <span>Exporte-les maintenant, puis libère de l'espace. Ne ferme pas l'app avant.</span>
          <button className="btn" onClick={() => exportJsonComplet(data)}>⬇ Exporter mes données</button>
        </div>
      )}
      {illisible !== null && vue.nom === "home" && (
        <div className="alert alert-globale" role="alert">
          <strong>Les données de ce téléphone étaient illisibles.</strong>
          <span>L'app repart à vide, l'ancien contenu est mis de côté. Pour retrouver tes séances : Réglages, puis Sauvegarde GitHub ou Importer un JSON.</span>
          <button
            className="btn"
            onClick={() => telecharger("suivi-muscu-illisible.txt", illisible.replace(/"token":\s*"[^"]*"?/g, '"token":""'), "text/plain")}
          >
            ⬇ Télécharger l'ancien contenu
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => {
              if (!window.confirm("Supprimer définitivement l'ancien contenu illisible ?")) return;
              oublierIllisible();
              setIllisible(null);
            }}
          >
            Supprimer et masquer ce message
          </button>
        </div>
      )}
      {vue.nom === "home" && (
        <Home
          data={data}
          mode={mode}
          onStart={demarrer}
          onAbandonner={abandonner}
          onNav={(v) => setVue({ nom: v === "suivi" ? "suivi" : "reglages" })}
          onChangeMode={setMode}
        />
      )}
      {vue.nom === "session" && (
        <SessionScreen
          data={data}
          seanceId={vue.seanceId}
          timer={timer}
          onUpdateDraft={(draft) => setData((d) => ({ ...d, draft }))}
          onFinish={terminerSession}
          onQuit={() => setVue({ nom: "home" })}
        />
      )}
      {vue.nom === "recap" && (
        <SummaryScreen
          data={data}
          session={vue.session}
          syncEnCours={syncEnCours}
          onValider={(majs, rpe) => validerRecap(vue.session, majs, rpe)}
          onSauvegarderGithub={lancerSync}
          onAccueil={() => setVue({ nom: "home" })}
        />
      )}
      {vue.nom === "suivi" && (
        <SuiviScreen
          data={data}
          onAjoutTest={(t) => setData((d) => marquerModifie({ ...d, tests: [...d.tests, t] }))}
          onRetour={() => setVue({ nom: "home" })}
        />
      )}
      {vue.nom === "reglages" && (
        <SettingsScreen
          data={data}
          onMajSettings={(s: Settings) =>
            setData((d) => {
              const memeDepot = JSON.stringify(s.github) === JSON.stringify(d.settings.github);
              return memeDepot ? { ...d, settings: s } : marquerModifie({ ...d, settings: s });
            })
          }
          onImport={importer}
          onRetour={() => setVue({ nom: "home" })}
        />
      )}

      {vue.nom === "home" && syncUtile && (
        <button className="fab-sync" onClick={lancerSync} disabled={syncEnCours}>
          {syncEnCours ? "…" : data.sessions.length > 0 ? "☁️ Sauvegarder sur GitHub" : "☁️ Restaurer depuis GitHub"}
        </button>
      )}

      <TimerBar timer={timer} son={data.settings.son} />
    </>
  );
}
