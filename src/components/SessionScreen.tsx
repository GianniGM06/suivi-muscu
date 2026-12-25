import { useEffect, useRef, useState } from "react";
import { getDemo } from "../3d/demos";
import { getConseil } from "../data/conseils";
import { getRoutine, getSeance } from "../data/program";
import { useEcranAllume } from "../hooks/useEcranAllume";
import type { TimerApi } from "../hooks/useTimer";
import { aCharge, formatValeurs, nombre, type Objectif } from "../progression";
import {
  blocs,
  blocSuivant,
  cloturer,
  nbSeriesFaites,
  changerCran,
  nouvelleSession,
  objectifDuJour,
  reconcilierBrouillon,
  passer,
  reposApres,
  ressentisManquants,
  secondesRestantes,
  serieSuivante,
  seriesPrevues,
  type SerieVisee
} from "../seance";
import type { AppData, Effort, Exercice, ExoLog, SeanceId, SessionRecord, SetLog } from "../types";
import { FeuilleGeste, FeuilleMachine, FeuilleSerie } from "./FeuillesExercice";

type FeuilleOuverte =
  | { type: "geste"; exo: Exercice }
  | { type: "serie"; exo: Exercice; serie: number }
  | { type: "machine"; bloc: number };

const EFFORTS: [Effort, string, string][] = [
  ["facile", "Facile", "3 de plus"],
  ["bien", "Bien", "1 ou 2 de plus"],
  ["dur", "Trop dur", "aucune de plus"]
];

const chrono = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function decrire(exo: Exercice, s: SetLog, varianteId: string): string {
  const v = exo.mode === "reps" ? `${s.reps ?? "–"}` : `${s.dureeSec ?? "–"} s`;
  if (!aCharge(exo, varianteId)) return exo.mode === "reps" ? `${v} reps` : v;
  return `${s.charge === undefined ? "–" : nombre(s.charge)} kg × ${v}`;
}

function Raison({ objectif }: { objectif: Objectif }) {
  return (
    <p className="raison">
      {objectif.hausse && <mark>{objectif.hausse}</mark>} {objectif.raison}
    </p>
  );
}

export function SessionScreen({
  data,
  seanceId,
  timer,
  onUpdateDraft,
  onCran,
  onFinish,
  onQuit
}: {
  data: AppData;
  seanceId: SeanceId;
  timer: TimerApi;
  onUpdateDraft: (d: SessionRecord) => void;
  onCran: (exerciceId: string, varianteId: string, cran: number) => void;
  onFinish: (d: SessionRecord) => void;
  onQuit: () => void;
}) {
  const seance = getSeance(seanceId)!;
  const routine = getRoutine(seance.routineId);
  const [log, setLog] = useState<SessionRecord>(() =>
    data.draft?.type === seanceId ? reconcilierBrouillon(data.draft, seance, data) : nouvelleSession(seance, data)
  );
  const liste = blocs(seance, log.separes);
  // Bloc ouvert, repéré par son premier exercice : séparer un duo ne le déplace pas.
  const [ouvertId, setOuvertId] = useState<string>(() => {
    const i = blocSuivant(liste, liste.length - 1, log);
    return liste[i ?? 0][0].id;
  });
  const [feuille, setFeuille] = useState<FeuilleOuverte | null>(null);
  const [echauffementFerme, setEchauffementFerme] = useState(false);
  const carteOuverte = useRef<HTMLElement>(null);
  const premierRendu = useRef(true);
  useEcranAllume(log.demarree === true);

  const ouvert = Math.max(0, liste.findIndex((b) => b.some((e) => e.id === ouvertId)));
  const suivante = serieSuivante(liste[ouvert], log);
  const logDe = (id: string): ExoLog => log.exercices.find((e) => e.exerciceId === id)!;
  const prevus = seance.exercices.filter((e) => !e.optionnel && !logDe(e.id).saute);
  const total = prevus.reduce((n, e) => n + logDe(e.id).series.length, 0);
  const faites = prevus.reduce((n, e) => n + logDe(e.id).series.filter((s) => s.faite).length, 0);
  const minutes = Math.round(secondesRestantes(seance, log) / 60);

  useEffect(() => {
    if (premierRendu.current) {
      premierRendu.current = false;
      return;
    }
    const doux = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    carteOuverte.current?.scrollIntoView({ block: "start", behavior: doux });
  }, [ouvertId]);

  const maj = (modifier: (l: SessionRecord) => void) => {
    const l = structuredClone(log);
    if (!l.demarree) Object.assign(l, { demarree: true, dateDebut: new Date().toISOString() });
    modifier(l);
    setLog(l);
    onUpdateDraft(l);
    return l;
  };
  const exoDans = (l: SessionRecord, id: string) => l.exercices.find((e) => e.exerciceId === id)!;

  const valider = (visee: SerieVisee) => {
    const { exo, serie } = visee;
    const i = liste.findIndex((b) => b.includes(exo));
    const l = maj((x) => {
      exoDans(x, exo.id).series[serie].faite = true;
    });
    const repos = reposApres(liste[i], visee, l);
    if (repos > 0) timer.start(`Repos, ${exo.nom}`, repos);
    else timer.dismiss();
    if (serieSuivante(liste[i], l)) setOuvertId(liste[i][0].id);
    else {
      const n = blocSuivant(liste, i, l);
      if (n !== null) setOuvertId(liste[n][0].id);
    }
  };

  const modifierSerie = (exo: Exercice, serie: number, patch: Partial<SetLog>) =>
    maj((l) => {
      const series = exoDans(l, exo.id).series;
      Object.assign(series[serie], patch);
      if (patch.faite === false) delete exoDans(l, exo.id).effort;
      if ("charge" in patch) for (const s of series.slice(serie + 1)) if (!s.faite) s.charge = patch.charge;
    });

  const noter = (id: string, effort: Effort) =>
    maj((l) => {
      exoDans(l, id).effort = effort;
    });

  const choisirVariante = (exo: Exercice, varianteId: string) => {
    const actuel = logDe(exo.id);
    if (actuel.varianteId !== varianteId) {
      // Une charge appartient à une machine : des séries déjà cochées fausseraient la nouvelle.
      if (actuel.series.some((s) => s.faite) && !window.confirm("Les séries déjà cochées sur cet exercice seront remises à zéro. Continuer ?")) return;
      maj((l) => {
        Object.assign(exoDans(l, exo.id), { varianteId, series: seriesPrevues(exo, varianteId, data), effort: undefined });
      });
    }
    setFeuille(null);
  };

  const terminer = () => {
    if (nbSeriesFaites(log) === 0) {
      window.alert("Aucune série cochée : rien à enregistrer. Pour quitter, utilise la flèche en haut.");
      return;
    }
    const restantes = total - faites;
    if (restantes > 0 && !window.confirm(`${restantes} série${restantes > 1 ? "s" : ""} non cochée${restantes > 1 ? "s" : ""}. Terminer quand même ?`)) return;
    timer.dismiss();
    onFinish(cloturer(log, seance));
  };

  // Première fois sur une machine : la charge se choisit avant de valider, sinon rien ne serait suivi.
  const sansCharge =
    suivante && aCharge(suivante.exo, logDe(suivante.exo.id).varianteId) && logDe(suivante.exo.id).series[suivante.serie].charge === undefined;
  const echauffement = routine !== undefined && !log.routineFaite && faites === 0 && !echauffementFerme;

  // Toucher un exercice ferme l'échauffement sans le déclarer fait.
  const ouvrir = (id: string) => {
    if (log.demarree) setEchauffementFerme(true);
    setOuvertId(id);
  };

  const carte = (bloc: Exercice[], i: number) => {
    const logs = bloc.map((e) => logDe(e.id));
    const estOuvert = i === ouvert && !(echauffement && log.demarree);
    const fini = !serieSuivante(bloc, log);
    const nom = bloc.map((e) => e.nom).join(" + ");
    if (!estOuvert) {
      const passe = logs.every((l) => l.saute);
      return (
        <button key={bloc[0].id} className={`ligne ${fini ? "ligne-faite" : ""}`} onClick={() => ouvrir(bloc[0].id)}>
          {bloc.map((e, k) => {
            const n = logs[k].series.filter((s) => s.faite).length;
            const o = logs[k].series;
            const valeurs = o.map((s) => (e.mode === "reps" ? s.reps : s.dureeSec) ?? 0);
            return (
              <span className="ligne-exo" key={e.id}>
                <span>{e.nom}</span>
                <span className="chiffres">
                  {logs[k].saute ? "Passé" : n === o.length ? "✓" : n > 0 ? `${n} sur ${o.length}` : `${o[0]?.charge === undefined ? "" : `${nombre(o[0].charge)} kg, `}${formatValeurs(valeurs, e.mode === "duree" ? " s" : "")}`}
                </span>
              </span>
            );
          })}
          <span className="sr">{passe ? "" : fini ? "Terminé. Rouvrir." : "Ouvrir"}</span>
        </button>
      );
    }
    const groupe = bloc[0].superset;
    const objectifs = bloc.map((e, k) => objectifDuJour(e, logs[k].varianteId, data));
    const raisons = [...new Set(objectifs.filter((_, k) => !logs[k].saute).map((o) => o.raison))];
    return (
      <section key={bloc[0].id} className="carte" ref={carteOuverte} aria-label={nom}>
        {bloc.map((e, k) => {
          const l = logs[k];
          const conseil = getConseil(e.id);
          return (
            <div key={e.id} className={`exo ${suivante?.exo.id === e.id ? "exo-actif" : ""}`}>
              <div className="exo-tete">
                <h2>{e.nom}</h2>
                <button className="geste" onClick={() => setFeuille({ type: "geste", exo: e })}>
                  {getDemo(l.varianteId) ? "Geste 3D" : "Geste"}
                  <span className="sr"> : {e.nom}</span>
                </button>
              </div>
              <p className="doux">{l.saute ? "Passé aujourd'hui" : e.variantes.find((v) => v.id === l.varianteId)?.nom}</p>
              {conseil && !l.saute && <p className="sentir">À sentir : {conseil.sentir.charAt(0).toLowerCase() + conseil.sentir.slice(1)}</p>}
              {!l.saute && (
                <div className="series">
                  {l.series.map((x, serie) => (
                    <button
                      key={serie}
                      className={`serie ${x.faite ? "serie-faite" : ""} ${suivante?.exo.id === e.id && suivante.serie === serie ? "serie-active" : ""}`}
                      aria-label={`${e.nom}, série ${serie + 1}, ${decrire(e, x, l.varianteId)}, ${x.faite ? "faite" : "à faire"}. Modifier`}
                      onClick={() => setFeuille({ type: "serie", exo: e, serie })}
                    >
                      <b className="chiffres">{e.mode === "reps" ? x.reps ?? "–" : `${x.dureeSec ?? "–"} s`}</b>
                      <small className="chiffres">
                        {x.faite && "✓ "}
                        {!aCharge(e, l.varianteId) ? (e.mode === "reps" ? "reps" : "") : x.charge === undefined ? "charge ?" : `${nombre(x.charge)} kg`}
                      </small>
                    </button>
                  ))}
                </div>
              )}
              {raisons.length > 1 && !l.saute && <Raison objectif={objectifs[k]} />}
            </div>
          );
        })}
        {raisons.length === 1 && <Raison objectif={objectifs[0]} />}
        <button className="lien large" onClick={() => setFeuille({ type: "machine", bloc: i })}>
          Changer de machine{groupe ? ", séparer" : ""} ou passer
        </button>
      </section>
    );
  };

  const reguliers = liste.map((b, i) => [b, i] as const).filter(([b]) => !b[0].optionnel);
  const optionnels = liste.map((b, i) => [b, i] as const).filter(([b]) => b[0].optionnel);
  const noteEnCours = ressentisManquants(seance, log)[0];
  const t = timer.state;

  return (
    <div className="screen screen-session">
      <header className="tete-seance">
        <button className="lien" onClick={onQuit} aria-label="Revenir à l'accueil, la séance reste en cours">‹</button>
        <h1>{seance.nom}</h1>
        <span className="chiffres">{minutes > 0 ? `${log.demarree ? "reste " : "≈ "}${minutes} min` : ""}</span>
        <progress max={total || 1} value={faites} aria-label={`${faites} séries sur ${total}`} />
      </header>

      {routine &&
        (echauffement && log.demarree ? (
          <section className="carte" aria-label={routine.nom}>
            <h2>{routine.nom}</h2>
            <ul className="echauffement">
              {routine.items.map((it) => (
                <li key={it.id}>
                  <span>
                    <b>{it.nom}</b>
                    <small>{it.detail}</small>
                  </span>
                  {it.dureeSec && (
                    <button className="discret" onClick={() => timer.start(it.nom, it.dureeSec!, "exo")}>
                      {it.dureeSec >= 120 ? `${Math.round(it.dureeSec / 60)} min` : `${it.dureeSec} s`}
                      <span className="sr">Lancer le chrono</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <button
            className={`ligne ${log.routineFaite ? "ligne-faite" : ""}`}
            onClick={() => {
              setEchauffementFerme(false);
              maj((l) => void (l.routineFaite = false));
            }}
          >
            <span className="ligne-exo">
              <span>{routine.nom}</span>
              <span className="chiffres">{log.routineFaite ? "✓" : faites > 0 ? "Pas fait" : "7 min"}</span>
            </span>
          </button>
        ))}

      {reguliers.map(([b, i]) => carte(b, i))}

      {optionnels.length > 0 && (
        <>
          <h2 className="titre-groupe">Si tu as le temps</h2>
          {optionnels.map(([b, i]) => carte(b, i))}
        </>
      )}

      <details className="consignes">
        <summary>Quand s'arrêter</summary>
        <ul>
          {seance.signauxArret.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </details>
      {log.demarree && faites < total && <button className="lien large" onClick={terminer}>Terminer maintenant</button>}

      <div className="barre">
        {noteEnCours ? (
          <div className="ressenti" role="group" aria-label={`Dernière série : ${noteEnCours.nom}`}>
            <p>
              <b>{noteEnCours.nom}</b> : la dernière série ?
            </p>
            <div>
              {EFFORTS.map(([id, nom, aide]) => (
                <button key={id} onClick={() => noter(noteEnCours.id, id)}>
                  <b>{nom}</b>
                  <small>{aide}</small>
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {t && (
          <div className={`chrono ${t.finished ? "chrono-fini" : ""}`}>
            <span className="chrono-fond" style={{ transform: `scaleX(${t.finished ? 1 : timer.remaining / t.totalSec})` }} />
            <span className="chrono-temps chiffres" role="timer">{t.finished ? "C'est reparti" : chrono(timer.remaining)}</span>
            {!t.finished && <button onClick={() => timer.addSec(30)}>+30 s</button>}
            <button onClick={timer.dismiss}>{t.finished ? "OK" : "Passer"}</button>
          </div>
        )}
        {!log.demarree ? (
          <button className="principal" onClick={() => maj(() => undefined)}>Commencer</button>
        ) : echauffement ? (
          <button
            className="principal"
            onClick={() => {
              timer.dismiss();
              maj((l) => void (l.routineFaite = true));
            }}
          >
            Échauffement fait
          </button>
        ) : suivante ? (
          <div className="valider">
            {suivante.exo.mode === "duree" && (
              <button
                className="discret"
                onClick={() => timer.start(suivante.exo.nom, logDe(suivante.exo.id).series[suivante.serie].dureeSec ?? 30, "exo")}
              >
                Chrono
              </button>
            )}
            <button
              className="principal"
              onClick={() => (sansCharge ? setFeuille({ type: "serie", ...suivante }) : valider(suivante))}
            >
              <small>
                {suivante.exo.nom}, série {suivante.serie + 1}
              </small>
              <span className="chiffres">
                {sansCharge ? "Choisir la charge" : `Valider ${decrire(suivante.exo, logDe(suivante.exo.id).series[suivante.serie], logDe(suivante.exo.id).varianteId)}`}
              </span>
            </button>
          </div>
        ) : (
          <button className="principal" onClick={terminer}>Terminer la séance</button>
        )}
        <span className="sr" role="status">{t?.finished ? "Repos terminé" : ""}</span>
      </div>

      {feuille?.type === "geste" && (
        <FeuilleGeste exo={feuille.exo} varianteId={logDe(feuille.exo.id).varianteId} onFermer={() => setFeuille(null)} />
      )}
      {feuille?.type === "serie" && (
        <FeuilleSerie
          exo={feuille.exo}
          log={logDe(feuille.exo.id)}
          serie={feuille.serie}
          cran={data.exerciseState[feuille.exo.id]?.parVariante[logDe(feuille.exo.id).varianteId]?.cran}
          onChange={(patch) => modifierSerie(feuille.exo, feuille.serie, patch)}
          onValider={() => valider({ exo: feuille.exo, serie: feuille.serie })}
          onCran={(c) => {
            maj((l) => changerCran(exoDans(l, feuille.exo.id), feuille.exo, data, c));
            onCran(feuille.exo.id, logDe(feuille.exo.id).varianteId, c);
          }}
          onFermer={() => setFeuille(null)}
        />
      )}
      {feuille?.type === "machine" && (
        <FeuilleMachine
          bloc={liste[feuille.bloc]}
          logs={liste[feuille.bloc].map((e) => logDe(e.id))}
          etats={(id) => data.exerciseState[id]?.parVariante ?? {}}
          separe={liste[feuille.bloc][0].superset ? log.separes?.includes(liste[feuille.bloc][0].superset!) ?? false : undefined}
          onChoisir={choisirVariante}
          onSeparer={() => {
            const g = liste[feuille.bloc][0].superset!;
            maj((l) => {
              l.separes = l.separes?.includes(g) ? l.separes.filter((x) => x !== g) : [...(l.separes ?? []), g];
            });
            setFeuille(null);
          }}
          onPasser={(exo) => {
            const l = maj((x) => {
              passer(exoDans(x, exo.id));
            });
            setFeuille(null);
            if (!serieSuivante(liste[feuille.bloc], l)) {
              const n = blocSuivant(liste, feuille.bloc, l);
              if (n !== null) setOuvertId(liste[n][0].id);
            }
          }}
          onFermer={() => setFeuille(null)}
        />
      )}
    </div>
  );
}
