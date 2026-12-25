import { getExercice, getSeance } from "../data/program";
import { estSaut, formatValeurs, nombre } from "../progression";
import { nbSeriesFaites, objectifDuJour } from "../seance";
import { ZONES_GENE, type AppData, type SessionRecord } from "../types";
import { Pas } from "./Pas";

export function SummaryScreen({
  data,
  session,
  onGene,
  onSauvegarderGithub,
  onAccueil,
  syncEnCours
}: {
  data: AppData;
  session: SessionRecord;
  onGene: (gene: SessionRecord["gene"]) => void;
  onSauvegarderGithub: () => void;
  onAccueil: () => void;
  syncEnCours: boolean;
}) {
  const gene = data.sessions.find((s) => s.id === session.id)?.gene;
  const n = nbSeriesFaites(session);
  const minutes = Math.round((new Date(session.dateFin!).getTime() - new Date(session.dateDebut).getTime()) / 60000);
  const faits = session.exercices.filter((e) => !e.saute && e.series.some((s) => s.faite));

  return (
    <div className="screen">
      <section className="une">
        <p>{getSeance(session.type)?.nom ?? session.type}</p>
        <h1>
          {n} série{n > 1 ? "s" : ""} en {minutes} min
        </h1>
        <p>C'est enregistré sur ton téléphone.</p>
      </section>

      <h2 className="titre-groupe">Une gêne pendant la séance ?</h2>
      <div className="bascule" role="group" aria-label="Gêne">
        <button aria-pressed={gene?.note === 0} onClick={() => onGene({ zone: "", note: 0 })}>Aucune</button>
        <button aria-pressed={gene !== undefined && gene.note > 0} onClick={() => onGene({ zone: ZONES_GENE[0], note: 3 })}>Oui</button>
      </div>
      {gene !== undefined && gene.note > 0 && (
        <div className="carte">
          <div className="zones" role="group" aria-label="Zone">
            {ZONES_GENE.map((zone) => (
              <button key={zone} aria-pressed={gene.zone === zone} onClick={() => onGene({ ...gene, zone })}>{zone}</button>
            ))}
          </div>
          <Pas label="Intensité" unite="sur 10" valeur={gene.note} pas={1} min={1} onChange={(v) => onGene({ ...gene, note: Math.min(10, v ?? 1) })} />
          <p className="doux petit">
            Au-dessus de 3, aucune charge ne monte la prochaine fois. Cette réponse reste sur ton téléphone, elle ne part pas sur GitHub.
          </p>
        </div>
      )}

      <h2 className="titre-groupe">La prochaine fois</h2>
      <ul className="prochains">
        {faits.map((e) => {
          const exo = getExercice(e.exerciceId);
          if (!exo || estSaut(exo.id)) return null;
          const o = objectifDuJour(exo, e.varianteId, data);
          return (
            <li key={e.exerciceId}>
              <span>
                <b>{exo.nom}</b>
                <small>{o.raison}</small>
              </span>
              <span className="chiffres">
                {o.charge !== undefined && <b>{nombre(o.charge)} kg</b>}
                <span>{formatValeurs(o.valeurs, exo.mode === "duree" ? " s" : "")}</span>
                {o.hausse && <mark>{o.hausse}</mark>}
              </span>
            </li>
          );
        })}
      </ul>

      <div className="barre">
        {data.sync.statut === "erreur" && <p className="alerte" role="alert">{data.sync.lastError}</p>}
        {data.sync.statut === "ok" ? (
          <p className="ok" role="status">Sauvegardé sur GitHub ✓</p>
        ) : (
          <button className="principal" onClick={onSauvegarderGithub} disabled={syncEnCours}>
            {syncEnCours ? "Sauvegarde en cours…" : "Sauvegarder sur GitHub"}
          </button>
        )}
        <button className="lien large" onClick={onAccueil}>Retour à l'accueil</button>
      </div>
    </div>
  );
}
