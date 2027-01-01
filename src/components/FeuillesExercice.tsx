import { lazy, Suspense } from "react";
import { getGeste } from "../3d/demos";
import { getConseil, REGLE_COMMUNE, type Conseil } from "../data/conseils";
import { aCharge, cranParDefaut, nombre } from "../progression";
import type { Exercice, ExoLog, RoutineItem, SetLog, VarianteState } from "../types";
import { Feuille } from "./Feuille";
import { Pas } from "./Pas";

// Après une mise à jour, l'ancien fichier peut avoir disparu : la fiche doit rester lisible.
const Demo3D = lazy(() =>
  import("./Demo3D").catch(() => ({
    default: () => <div className="demo"><p>La 3D ne se charge pas. Ferme et rouvre l'app pour la retrouver.</p></div>
  }))
);
const CRANS = [1, 1.25, 2, 2.5, 5];

function Demo({ geste, nom }: { geste: string | undefined; nom: string }) {
  if (!geste) return null;
  return (
    <Suspense fallback={<div className="demo"><p>Chargement du geste…</p></div>}>
      <Demo3D geste={geste} nom={nom} />
    </Suspense>
  );
}

function Conseils({ conseil, complet }: { conseil: Conseil; complet: boolean }) {
  return (
    <dl className="conseils">
      <div className="conseil-sentir">
        <dt>À sentir</dt>
        <dd>{conseil.sentir}</dd>
      </div>
      {complet && (
        <>
          <div><dt>Prise</dt><dd>{conseil.prise}</dd></div>
          <div><dt>Geste</dt><dd>{conseil.mouvement}</dd></div>
          <div><dt>À éviter</dt><dd>{conseil.eviter}</dd></div>
        </>
      )}
      <div><dt>Muscle</dt><dd>{conseil.muscle}</dd></div>
    </dl>
  );
}

export function FeuilleGeste({ exo, varianteId, onFermer }: { exo: Exercice; varianteId: string; onFermer: () => void }) {
  const conseil = getConseil(exo.id);
  const variante = exo.variantes.find((v) => v.id === varianteId);
  return (
    <Feuille titre={exo.nom} onFermer={onFermer}>
      <Demo geste={getGeste(varianteId, exo.parCote)} nom={exo.nom} />
      {/* La fiche décrit la variante de rang 1 : ailleurs, prise et geste seraient faux. */}
      {conseil ? <Conseils conseil={conseil} complet={variante?.rang === 1} /> : <p>{exo.adaptations}</p>}
      {variante?.note && <p className="doux">{variante.note}</p>}
      <p className="doux petit">{REGLE_COMMUNE}</p>
      <p className="doux petit">
        Animation calculée par ordinateur : en cas de doute, la fiche écrite passe avant. Images de muscles adaptées de{" "}
        <a href="https://github.com/cadenburleson/fitnit-anatomy">Fitnit Anatomy by Caden Burleson</a>,{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. BodyParts3D, © The Database Center for Life
        Science licensed under CC Attribution 4.0 International.
      </p>
    </Feuille>
  );
}

export function FeuilleEchauffement({ item, onFermer }: { item: RoutineItem; onFermer: () => void }) {
  const conseil = getConseil(item.id);
  return (
    <Feuille titre={item.nom} onFermer={onFermer}>
      <Demo geste={getGeste(item.id)} nom={item.nom} />
      <p>{item.detail}</p>
      {conseil && <Conseils conseil={conseil} complet />}
    </Feuille>
  );
}

export function FeuilleSerie({
  exo,
  log,
  serie,
  cran,
  raison,
  onChange,
  onValider,
  onCran,
  onFermer
}: {
  exo: Exercice;
  log: ExoLog;
  serie: number;
  cran: number | undefined;
  /** Pourquoi cet objectif aujourd'hui. */
  raison: string;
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
        <Pas label="Charge" unite="kg" valeur={s.charge} pas={pas} onChange={(charge) => onChange({ charge })} />
      )}
      {reps ? (
        <Pas label="Répétitions" unite={exo.parCote ? "reps par côté" : "reps"} valeur={s.reps} pas={1} onChange={(r) => onChange({ reps: r })} />
      ) : (
        <Pas label="Durée" unite="secondes" valeur={s.dureeSec} pas={5} onChange={(d) => onChange({ dureeSec: d })} />
      )}
      {kilos && !s.faite && <p className="doux petit">La charge s'applique aussi aux séries suivantes.</p>}
      <p className="petit">{raison}</p>
      {kilos && (
        <details>
          <summary>Cette machine monte de {nombre(pas)} kg en {nombre(pas)} kg</summary>
          <div className="crans" role="group" aria-label="Plus petit saut de charge, en kilos">
            {CRANS.map((c) => (
              <button key={c} aria-pressed={c === pas} onClick={() => onCran(c)}>{nombre(c)}</button>
            ))}
          </div>
        </details>
      )}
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
  exo,
  log,
  etats,
  separe,
  onChoisir,
  onSeparer,
  onPasser,
  onFermer
}: {
  exo: Exercice;
  log: ExoLog;
  etats: Record<string, VarianteState>;
  /** undefined : l'exercice ne fait partie d'aucun duo. */
  separe?: boolean;
  onChoisir: (varianteId: string) => void;
  onSeparer: () => void;
  onPasser: () => void;
  onFermer: () => void;
}) {
  return (
    <Feuille titre={exo.nom} onFermer={onFermer}>
      <p>Pour attendre que la machine se libère, ferme et touche un autre exercice de la séance. Sinon, remplace-la :</p>
      {[...exo.variantes]
        .filter((v) => !v.interdit)
        .sort((a, b) => a.rang - b.rang)
        .map((v) => {
          const active = v.id === log.varianteId;
          const derniere = etats[v.id]?.derniereCharge;
          return (
            <button key={v.id} className="choix" aria-pressed={active} onClick={() => onChoisir(v.id)}>
              <b>{v.nom}</b>
              <span>
                {[active && "Choisie", v.machine ?? v.materiel, derniere !== undefined && `${nombre(derniere)} kg la dernière fois`]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </button>
          );
        })}
      {separe !== undefined && (
        <button className="choix" onClick={onSeparer}>
          <b>{separe ? "Remettre en duo" : "Séparer le duo"}</b>
          <span>{separe ? "Un seul repos pour les deux exercices" : "Un exercice après l'autre, chacun son repos"}</span>
        </button>
      )}
      <button className="lien large" onClick={onPasser}>
        {log.saute
          ? "Remettre dans la séance"
          : log.series.some((s) => s.faite)
            ? "Arrêter là, garder les séries faites"
            : "Passer aujourd'hui"}
      </button>
    </Feuille>
  );
}
