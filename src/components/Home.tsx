import { useEffect } from "react";
import { gestesDeLaSeance, preparerGestes } from "../3d/demos";
import { dateCourte, dateHeureLocale, debutSemaine, jourLocal } from "../dates";
import { DEBUT_PLAN, DERNIERE_SEMAINE, seanceDuJour, seanceSuggeree, semaineDuPlan, texteSemaine } from "../data/plan";
import { getSeances } from "../data/program";
import { getRepere, urlImage } from "../data/muscles";
import { nouvelleSession, resume, secondesRestantes } from "../seance";
import type { AppData, Mode, Seance, SeanceId } from "../types";

const OBJECTIF_SEMAINE = 3;

function joursConsecutifs(data: AppData): number {
  const jours = new Set(data.sessions.filter((s) => s.statut === "terminee").map((s) => jourLocal(s.dateDebut)));
  const d = new Date();
  let n = 0;
  for (;;) {
    d.setDate(d.getDate() - 1);
    if (!jours.has(jourLocal(d))) return n;
    n++;
  }
}

const TEXTE_SYNC = {
  ok: "Sauvegardé sur GitHub",
  "local-modifie": "Séances à sauvegarder",
  erreur: "La sauvegarde a échoué",
  jamais: "Jamais sauvegardé sur GitHub"
};

export function Home({
  data,
  mode,
  syncEnCours,
  onStart,
  onAbandonner,
  onChangeMode,
  onSync
}: {
  data: AppData;
  mode: Mode;
  syncEnCours: boolean;
  onStart: (id: SeanceId) => void;
  onAbandonner: () => void;
  onChangeMode: (m: Mode) => void;
  /** undefined : rien à sauvegarder ni à restaurer. */
  onSync?: () => void;
}) {
  const maintenant = new Date();
  const terminees = data.sessions.filter((s) => s.statut === "terminee");
  const { draft } = data;
  const enAvant = draft
    ? seanceDuJour(draft.type, data, new Date(draft.dateDebut), draft.courte)
    : seanceDuJour(seanceSuggeree(mode, data, maintenant), data, maintenant);
  const autres = getSeances(mode).filter((s) => s.id !== enAvant.id).map((s) => seanceDuJour(s.id, data, maintenant));
  const semaine = mode === "salle" ? semaineDuPlan(data, maintenant) : null;

  // Les gestes de la prochaine séance se chargent ici, avant d'arriver en salle.
  useEffect(() => void preparerGestes(gestesDeLaSeance(enAvant)), [enAvant.id]); // eslint-disable-line

  const derniereFois = new Map(terminees.map((s) => [s.type, s.dateDebut]));
  const cetteSemaine = terminees.filter((s) => new Date(s.dateDebut) >= debutSemaine(new Date())).length;
  const consecutifs = joursConsecutifs(data);
  const derniere = terminees[terminees.length - 1];
  // Bras juste après le haut du corps : biceps et avant-bras ont déjà travaillé au tirage.
  const brasTropTot =
    enAvant.id === "D" && derniere?.type === "H" && Date.now() - new Date(derniere.dateDebut).getTime() < 36 * 3600 * 1000;
  const duree = (s: Seance) => Math.round(secondesRestantes(s, nouvelleSession(s, data)) / 60);
  const prevue = nouvelleSession(enAvant, data);
  const quand = (s: Seance) => (derniereFois.has(s.id) ? `Dernière le ${dateCourte(derniereFois.get(s.id)!)}` : "Jamais faite");

  return (
    <div className="screen">
      <section className="une">
        <p>{data.draft ? "Séance en cours" : "Prochaine séance"}</p>
        <h1>{enAvant.nom}</h1>
        <p>{enAvant.dominante}</p>
        {!data.draft && (
          <p>
            {enAvant.exercices.filter((e) => !e.optionnel).length} exercices, environ {duree(enAvant)} min
          </p>
        )}
        <button className="principal" onClick={() => onStart(enAvant.id)}>{data.draft ? "Reprendre" : "Ouvrir la séance"}</button>
        {data.draft && <button className="lien large" onClick={onAbandonner}>Abandonner cette séance</button>}
      </section>

      {!data.draft && (
        <ul className="contenu">
          {prevue.exercices.map((log, i) => {
            const exo = enAvant.exercices[i];
            const repere = getRepere(exo.id);
            return (
              <li key={exo.id} className="ligne">
                {repere ? <img src={urlImage(repere.image)} alt="" /> : <span />}
                <span>
                  {exo.nom}
                  {exo.optionnel && <small>Si tu as le temps</small>}
                </span>
                <span className="doux">{resume(exo, log)}</span>
              </li>
            );
          })}
        </ul>
      )}

      {semaine !== null && (
        <p className="semaine-plan">
          <b>{maintenant < DEBUT_PLAN ? `Reprise le ${dateCourte(DEBUT_PLAN)}` : `Semaine ${semaine} sur ${DERNIERE_SEMAINE}`}</b> {texteSemaine(semaine)}
        </p>
      )}

      {brasTropTot && <p className="alerte">Tu as fait le haut du corps il y a moins de 36 h : tes bras sont encore fatigués.</p>}
      {mode === "salle" && consecutifs >= 2 && (
        <p className="alerte">Tu t'es entraîné {consecutifs} jours d'affilée. Le programme prévoit un repos avant le troisième.</p>
      )}

      <div className="semaine">
        <span>Cette semaine</span>
        <span>
          {cetteSemaine} séance{cetteSemaine > 1 ? "s" : ""} sur {OBJECTIF_SEMAINE}
        </span>
        <progress max={OBJECTIF_SEMAINE} value={Math.min(cetteSemaine, OBJECTIF_SEMAINE)} aria-hidden="true" />
      </div>

      <h2 className="titre-groupe">Autres séances</h2>
      {autres.map((s) => (
        <button key={s.id} className="ligne ligne-seance" onClick={() => onStart(s.id)}>
          <span>
            {s.nom}
            <small>{s.id === "O" && semaine !== null && semaine < 3 ? "À partir de la semaine 3" : quand(s)}</small>
          </span>
          <span className="doux">{duree(s)} min</span>
        </button>
      ))}

      <div className="bascule" role="group" aria-label="Lieu d'entraînement">
        {(["salle", "maison"] as const).map((m) => (
          <button key={m} aria-pressed={mode === m} onClick={() => onChangeMode(m)}>
            {m === "salle" ? "À la salle" : "À la maison"}
          </button>
        ))}
      </div>

      <div className="sync">
        <span>
          <b>{TEXTE_SYNC[data.sync.statut]}</b>
          <small>
            {data.sync.statut === "erreur"
              ? data.sync.lastError
              : data.sync.lastSyncAt && `Dernière sauvegarde : ${dateHeureLocale(data.sync.lastSyncAt)}`}
          </small>
        </span>
        {onSync && (
          <button className="discret" onClick={onSync} disabled={syncEnCours}>
            {syncEnCours ? "En cours…" : data.sessions.length > 0 ? "Sauvegarder" : "Restaurer depuis GitHub"}
          </button>
        )}
      </div>
    </div>
  );
}
