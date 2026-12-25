import { lazy, Suspense } from "react";
import { getDemo } from "../3d/demos";
import { getConseil, REGLE_COMMUNE } from "../data/conseils";
import { aCharge, cranParDefaut, nombre } from "../progression";
import type { Exercice, ExoLog, SetLog, VarianteState } from "../types";
import { Feuille } from "./Feuille";
import { Pas } from "./Pas";

// Après une mise à jour, l'ancien fichier peut avoir disparu : la fiche doit rester lisible.
const Demo3D = lazy(() =>
  import("./Demo3D").catch(() => ({
    default: () => <div className="demo"><p>La 3D ne se charge pas. Ferme et rouvre l'app pour la retrouver.</p></div>
  }))
);
const CRANS = [1, 1.25, 2, 2.5, 5];

export function FeuilleGeste({ exo, varianteId, onFermer }: { exo: Exercice; varianteId: string; onFermer: () => void }) {
  const conseil = getConseil(exo.id);
  const variante = exo.variantes.find((v) => v.id === varianteId);
  const demo = getDemo(varianteId);
  // La fiche décrit la variante de rang 1 : ailleurs, prise et geste seraient faux.
  const principale = variante?.rang === 1;
  return (
    <Feuille titre={exo.nom} onFermer={onFermer}>
      {demo && (
        <Suspense fallback={<div className="demo"><p>Chargement du geste…</p></div>}>
          <Demo3D demo={demo} nom={exo.nom} />
        </Suspense>
      )}
      {conseil ? (
        <dl className="conseils">
          <div className="conseil-sentir">
            <dt>À sentir</dt>
            <dd>{conseil.sentir}</dd>
          </div>
          {principale && (
            <>
              <div><dt>Prise</dt><dd>{conseil.prise}</dd></div>
              <div><dt>Geste</dt><dd>{conseil.mouvement}</dd></div>
              <div><dt>À éviter</dt><dd>{conseil.eviter}</dd></div>
            </>
          )}
          <div><dt>Muscle</dt><dd>{conseil.muscle}</dd></div>
        </dl>
      ) : (
        <p>{exo.adaptations}</p>
      )}
      {variante?.note && <p className="doux">{variante.note}</p>}
      <p className="doux petit">{REGLE_COMMUNE}</p>
      {demo && (
        <p className="doux petit">
          Modèle adapté de <a href="https://github.com/cadenburleson/fitnit-anatomy">Fitnit Anatomy by Caden Burleson</a>,{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. BodyParts3D, © The Database Center for Life
          Science licensed under CC Attribution 4.0 International.
        </p>
      )}
    </Feuille>
  );
}

export function FeuilleSerie({
  exo,
  log,
  serie,
  cran,
  onChange,
  onValider,
  onCran,
  onFermer
}: {
  exo: Exercice;
  log: ExoLog;
  serie: number;
  cran: number | undefined;
  onChange: (patch: Partial<SetLog>) => void;
  onValider: () => void;
  onCran: (cran: number) => void;
  onFermer: () => void;
}) {
  const s = log.series[serie];
  const pas = cran ?? cranParDefaut(exo.variantes.find((v) => v.id === log.varianteId));
  const reps = exo.mode === "reps";
  const kilos = aCharge(exo, log.varianteId);
  return (
    <Feuille titre={`${exo.nom}, série ${serie + 1}`} onFermer={onFermer}>
      {kilos && (
        <>
          <Pas label="Charge" unite="kg" valeur={s.charge} pas={pas} onChange={(charge) => onChange({ charge })} />
          <div className="crans" role="group" aria-label="Plus petit saut de charge">
            <span>Cran</span>
            {CRANS.map((c) => (
              <button key={c} aria-pressed={c === pas} onClick={() => onCran(c)}>{nombre(c)}</button>
            ))}
          </div>
        </>
      )}
      {reps ? (
        <Pas label="Répétitions" unite={exo.parCote ? "reps par côté" : "reps"} valeur={s.reps} pas={1} onChange={(r) => onChange({ reps: r })} />
      ) : (
        <Pas label="Durée" unite="secondes" valeur={s.dureeSec} pas={5} onChange={(d) => onChange({ dureeSec: d })} />
      )}
      {kilos && !s.faite && <p className="doux petit">La charge s'applique aussi aux séries suivantes.</p>}
      <button className="principal" onClick={onFermer}>C'est bon</button>
      <button
        className="lien large"
        onClick={() => {
          if (s.faite) onChange({ faite: false });
          else onValider();
          onFermer();
        }}
      >
        {s.faite ? "Décocher cette série" : "Valider cette série maintenant"}
      </button>
    </Feuille>
  );
}

export function FeuilleMachine({
  bloc,
  logs,
  etats,
  separe,
  onChoisir,
  onSeparer,
  onPasser,
  onFermer
}: {
  bloc: Exercice[];
  logs: ExoLog[];
  etats: (exerciceId: string) => Record<string, VarianteState>;
  /** undefined : l'exercice ne fait partie d'aucun duo. */
  separe?: boolean;
  onChoisir: (exo: Exercice, varianteId: string) => void;
  onSeparer: () => void;
  onPasser: (exo: Exercice) => void;
  onFermer: () => void;
}) {
  return (
    <Feuille titre="Adapter" onFermer={onFermer}>
      <p>Machine prise ? Ferme et touche un autre exercice : tu reviendras sur celui-ci après. Ou change ici.</p>
      {separe !== undefined && (
        <button className="choix" onClick={onSeparer}>
          <b>{separe ? "Remettre en duo" : "Séparer le duo"}</b>
          <span>{separe ? "Un seul repos pour les deux" : "Un exercice après l'autre"}</span>
        </button>
      )}
      {bloc.map((exo, i) => (
        <section key={exo.id}>
          <h3>{exo.nom}</h3>
          {[...exo.variantes]
            .filter((v) => !v.interdit)
            .sort((a, b) => a.rang - b.rang)
            .map((v) => {
              const active = v.id === logs[i].varianteId;
              const derniere = etats(exo.id)[v.id]?.derniereCharge;
              return (
                <button key={v.id} className="choix" aria-pressed={active} onClick={() => onChoisir(exo, v.id)}>
                  <b>{v.nom}</b>
                  <span>
                    {[active && "Choisie", v.machine ?? v.materiel, derniere !== undefined && `${nombre(derniere)} kg la dernière fois`]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </button>
              );
            })}
          <button className="lien large" onClick={() => onPasser(exo)}>
            {logs[i].saute
              ? "Remettre dans la séance"
              : logs[i].series.some((s) => s.faite)
                ? "Arrêter là, garder les séries faites"
                : "Passer aujourd'hui"}
          </button>
        </section>
      ))}
    </Feuille>
  );
}
