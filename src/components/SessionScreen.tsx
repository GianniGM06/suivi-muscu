import { useEffect, useMemo, useRef, useState } from "react";
import { gestesDeLaSeance, getGeste, preparerGestes } from "../3d/demos";
import { getConseil } from "../data/conseils";
import { getRepere, imageFiche, urlImage } from "../data/muscles";
import { seanceDuJour } from "../data/plan";
import { getRoutine } from "../data/program";
import { useEcranAllume } from "../hooks/useEcranAllume";
import type { TimerApi } from "../hooks/useTimer";
import { aCharge, nombre } from "../progression";
import {
  blocs,
  blocSuivant,
  cloturer,
  derniereFois,
  nbSeriesFaites,
  changerCran,
  monteeEnCharge,
  nouvelleSession,
  objectifDuJour,
  REPOS_DUO_SEC,
  reconcilierBrouillon,
  passer,
  reposApres,
  ressentisManquants,
  resume,
  secondesRestantes,
  serieSuivante,
  seriesPrevues,
  type SerieVisee
} from "../seance";
import type { AppData, Effort, Exercice, ExoLog, RoutineItem, Seance, SeanceId, SessionRecord, SetLog } from "../types";
import { FeuilleEchauffement, FeuilleGeste, FeuilleMachine, FeuilleSerie } from "./FeuillesExercice";

type FeuilleOuverte =
  | { type: "geste"; exo: Exercice }
  | { type: "echauffement"; item: RoutineItem }
  | { type: "serie"; exo: Exercice; serie: number }
  | { type: "machine"; exo: Exercice };

const EFFORTS: [Effort, string, string][] = [
  ["facile", "Facile", "3 de plus"],
  ["bien", "Bien", "1 ou 2 de plus"],
  ["dur", "Trop dur", "aucune de plus"]
];

const chrono = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const minutesSecondes = (s: number) => [s >= 60 && `${Math.floor(s / 60)} min`, (s % 60 || s < 60) && `${s % 60}${s < 60 ? " s" : ""}`].filter(Boolean).join(" ");

const heure = (d: Date) => `${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`;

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
  const brouillon = data.draft?.type === seanceId ? data.draft : undefined;
  // Une séance commencée garde la semaine et le format de son ouverture.
  const [courte, setCourte] = useState(brouillon?.courte ?? false);
  const [ouverture] = useState(() => new Date(brouillon?.dateDebut ?? Date.now()));
  const [entiere, reduite] = useMemo(
    () => [false, true].map((c) => seanceDuJour(seanceId, data, ouverture, c)),
    // L'historique ne change pas pendant la séance.
    [seanceId, ouverture] // eslint-disable-line
  );
  const seance = courte ? reduite : entiere;
  const routine = getRoutine(seance.routineId);
  const [log, setLog] = useState<SessionRecord>(() =>
    brouillon ? reconcilierBrouillon(brouillon, seance, data) : nouvelleSession(seance, data)
  );
  const liste = blocs(seance, log.separes);
  const premierDe = (i: number, l: SessionRecord) => (serieSuivante(liste[i], l)?.exo ?? liste[i][0]).id;
  const [ouvertId, setOuvertId] = useState<string>(() => premierDe(blocSuivant(liste, liste.length - 1, log) ?? 0, log));
  const [feuille, setFeuille] = useState<FeuilleOuverte | null>(null);
  const [echauffementFerme, setEchauffementFerme] = useState(false);
  const premierRendu = useRef(true);
  useEcranAllume(log.demarree === true);

  const logDe = (id: string): ExoLog => log.exercices.find((e) => e.exerciceId === id)!;
  const exo = seance.exercices.find((e) => e.id === ouvertId)!;
  const exoLog = logDe(exo.id);
  const iBloc = liste.findIndex((b) => b.includes(exo));
  const partenaires = liste[iBloc].filter((e) => e !== exo && !logDe(e.id).saute);
  const serie = exoLog.saute ? -1 : exoLog.series.findIndex((s) => !s.faite);
  const prevus = seance.exercices.filter((e) => !e.optionnel && !logDe(e.id).saute);
  const total = prevus.reduce((n, e) => n + logDe(e.id).series.length, 0);
  const faites = prevus.reduce((n, e) => n + logDe(e.id).series.filter((s) => s.faite).length, 0);
  const secondes = secondesRestantes(seance, log);

  useEffect(() => void preparerGestes(gestesDeLaSeance(entiere)), [entiere]);

  useEffect(() => {
    if (premierRendu.current) premierRendu.current = false;
    else window.scrollTo(0, 0);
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
    continuer(i, l);
  };

  /** Ouvre la suite : l'autre exercice du duo, sinon le prochain bloc à faire. */
  const continuer = (i: number, l: SessionRecord) => {
    const n = serieSuivante(liste[i], l) ? i : blocSuivant(liste, i, l);
    if (n !== null) setOuvertId(premierDe(n, l));
  };

  const modifierSerie = (exo: Exercice, serie: number, patch: Partial<SetLog>) =>
    maj((l) => {
      const series = exoDans(l, exo.id).series;
      Object.assign(series[serie], patch);
      if (patch.faite === false) delete exoDans(l, exo.id).effort;
      if ("charge" in patch) for (const s of series.slice(serie + 1)) if (!s.faite) s.charge = patch.charge;
    });

  const minutesPour = (s: Seance) => Math.round(secondesRestantes(s, nouvelleSession(s, data)) / 60);
  const basculerCourte = () => {
    const s = courte ? entiere : reduite;
    const l = { ...nouvelleSession(s, data), courte: !courte };
    setCourte(!courte);
    setLog(l);
    setOuvertId(s.exercices[0].id);
  };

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
  const valideOuChoisit = (i: number) =>
    aCharge(exo, exoLog.varianteId) && exoLog.series[i].charge === undefined ? setFeuille({ type: "serie", exo, serie: i }) : valider({ exo, serie: i });
  const echauffement = routine !== undefined && log.demarree && !log.routineFaite && faites === 0 && !echauffementFerme;

  // Toucher un exercice ferme l'échauffement sans le déclarer fait.
  const ouvrir = (id: string) => {
    if (log.demarree) setEchauffementFerme(true);
    setOuvertId(id);
    window.scrollTo(0, 0);
  };

  const kilos = aCharge(exo, exoLog.varianteId);
  const variante = exo.variantes.find((v) => v.id === exoLog.varianteId);
  const conseil = getConseil(exo.id);
  const montee = monteeEnCharge(exo, exoLog);
  const repere = getRepere(exo.id);
  const image = imageFiche(exo.id, exoLog.varianteId);
  // Prise et geste ne sont écrits que pour la variante de rang 1.
  const principale = variante?.rang === 1;
  const faits: [string, string | undefined][] = [
    ["Muscle", repere?.muscle],
    ["Prise", principale ? repere?.prise : undefined],
    ["Repos", minutesSecondes(partenaires.length > 0 ? REPOS_DUO_SEC : exo.reposSec)],
    ["Dernière fois", derniereFois(exo, exoLog.varianteId, data.sessions) ?? "jamais"]
  ];

  const estFini = (e: Exercice) => logDe(e.id).saute || logDe(e.id).series.every((s) => s.faite);
  const autres = seance.exercices.filter((e) => echauffement || e !== exo);
  const aFaire = autres.filter((e) => !estFini(e));
  const finis = autres.filter(estFini);
  const noteEnCours = ressentisManquants(seance, log)[0];
  const prochain = blocSuivant(liste, iBloc, log);
  const t = timer.state;

  const ligne = (e: Exercice) => {
    const r = getRepere(e.id);
    return (
      <button key={e.id} className="ligne" onClick={() => ouvrir(e.id)}>
        {r ? <img src={urlImage(r.image)} alt="" /> : <span />}
        <span>
          {e.nom}
          {(partenaires.includes(e) && !echauffement) || e.optionnel ? <small>{e.optionnel ? "Si tu as le temps" : "Enchaîné avec l'exercice en cours"}</small> : null}
        </span>
        <span className="doux">{resume(e, logDe(e.id))}</span>
      </button>
    );
  };

  return (
    <div className="screen screen-session">
      <header className="tete-seance">
        <button className="lien" onClick={onQuit} aria-label="Revenir à l'accueil, la séance reste en cours">‹</button>
        <span>
          {seance.nom}, {echauffement ? "échauffement" : `${seance.exercices.indexOf(exo) + 1} sur ${seance.exercices.length}`}
        </span>
        <span className="doux">
          {secondes > 0 && (log.demarree ? `fin vers ${heure(new Date(Date.now() + secondes * 1000))}` : `${Math.round(secondes / 60)} min`)}
        </span>
        <progress max={total || 1} value={faites} aria-label={`${faites} séries sur ${total}`} />
      </header>

      {echauffement ? (
        <section aria-label={routine.nom}>
          <h1>{routine.nom}</h1>
          <ul className="echauffement">
            {routine.items.map((it) => (
              <li key={it.id}>
                <button className="mouvement" onClick={() => setFeuille({ type: "echauffement", item: it })}>
                  <b>{it.nom}</b>
                  <small>{it.detail}</small>
                </button>
                {it.dureeSec && (
                  <button className="discret" onClick={() => timer.start(it.nom, it.dureeSec!, "exo")}>
                    {minutesSecondes(it.dureeSec)}
                    <span className="sr">Lancer le chrono</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section aria-label={exo.nom}>
          <div className="fiche">
            <button className="fiche-image" onClick={() => setFeuille({ type: "geste", exo })}>
              {image && <img src={urlImage(image)} alt="" />}
              <span>{getGeste(exoLog.varianteId, exo.parCote) ? "Geste en 3D" : "Conseils"}</span>
            </button>
            <div>
              <h1>{exo.nom}</h1>
              <p className="doux petit machine">{variante?.nom}</p>
              <dl>
                {faits.map(([nom, v]) => v && (
                  <div key={nom}>
                    <dt>{nom}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
          {conseil && <p className="consigne">{principale ? conseil.mouvement : `À sentir : ${conseil.sentir}`}</p>}
          {exo.etape?.consigne && <p className="consigne">{exo.etape.consigne}</p>}
          {montee.length > 0 && (
            <p className="consigne doux">
              Avant : {montee.length > 1 ? "2 séries légères" : "1 série légère"}, {montee.map(nombre).join(" puis ")} kg.
            </p>
          )}
          {partenaires.length > 0 && <p className="consigne doux">Enchaîne avec {partenaires.map((e) => e.nom).join(" et ")}, repos après.</p>}

          {exoLog.saute ? (
            <p className="passe">Passé aujourd'hui.</p>
          ) : (
            <div className={`series ${kilos ? "" : "series-sans-charge"}`}>
              <div className="series-tete" aria-hidden="true">
                <span>Série</span>
                {kilos && <span>Kilos</span>}
                <span>{exo.mode === "duree" ? "Sec." : exo.parCote ? "Rép. / côté" : "Rép."}</span>
                <span>Faite</span>
              </div>
              {exoLog.series.map((x, i) => {
                const valeur = (exo.mode === "reps" ? x.reps : x.dureeSec) ?? "–";
                const texte = `${kilos ? `${x.charge === undefined ? "charge à choisir" : `${nombre(x.charge)} kilos`}, ` : ""}${valeur} ${exo.mode === "reps" ? "répétitions" : "secondes"}`;
                return (
                  <div key={i} className={`serie ${i === serie ? "serie-active" : ""}`}>
                    <button className="serie-valeurs" aria-label={`Modifier la série ${i + 1} : ${texte}`} onClick={() => setFeuille({ type: "serie", exo, serie: i })}>
                      <span>{i + 1}</span>
                      {kilos && <span>{x.charge === undefined ? "choisir" : nombre(x.charge)}</span>}
                      <span>{valeur}</span>
                    </button>
                    <button
                      className="coche"
                      role="checkbox"
                      aria-checked={x.faite}
                      aria-label={`Série ${i + 1} faite`}
                      onClick={() => (x.faite ? modifierSerie(exo, i, { faite: false }) : valideOuChoisit(i))}
                    >
                      <span>
                        {x.faite && (
                          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 18 18">
                            <path d="M3 9.5 7.2 14 15 4.5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {aFaire.length > 0 && (
        <>
          <h2 className="titre-groupe">{echauffement ? "La séance" : "Le reste de la séance"}</h2>
          {aFaire.map(ligne)}
        </>
      )}
      {(finis.length > 0 || (routine && log.demarree && !echauffement)) && (
        <>
          <h2 className="titre-groupe">Terminé</h2>
          {routine && log.demarree && !echauffement && (
            <button
              className="ligne"
              disabled={faites > 0}
              onClick={() => {
                setEchauffementFerme(false);
                maj((l) => void (l.routineFaite = false));
              }}
            >
              <span />
              <span>{routine.nom}</span>
              <span className="doux">{log.routineFaite ? "Fait" : "Pas fait"}</span>
            </button>
          )}
          {finis.map(ligne)}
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
        {noteEnCours && (
          <div className="ressenti" role="group" aria-label={`Dernière série : ${noteEnCours.nom}`}>
            <p>
              <b>{noteEnCours.nom}</b>, la dernière série ?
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
        )}
        {!log.demarree ? (
          <>
            <button className="principal" onClick={() => maj(() => undefined)}>Commencer</button>
            {minutesPour(reduite) < minutesPour(entiere) && (
              <button className="lien large" onClick={basculerCourte}>
                {courte ? "Revenir à la séance complète" : `En retard ? Version courte, ${minutesPour(reduite)} min`}
              </button>
            )}
          </>
        ) : t && !t.finished ? (
          <div className="repos">
            <span>
              {t.mode === "repos" ? "Repos" : "Chrono"} <b role="timer">{chrono(timer.remaining)}</b>
            </span>
            <button className="discret" onClick={() => timer.addSec(30)}>+ 30 s</button>
            <button className="principal" onClick={timer.dismiss}>{t.mode === "repos" ? "Reprendre" : "Arrêter"}</button>
          </div>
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
        ) : serie >= 0 ? (
          <div className="valider">
            <button className="discret" onClick={() => setFeuille({ type: "machine", exo })}>{kilos ? "Machine prise" : "Changer"}</button>
            {exo.mode === "duree" && (
              <button className="discret" onClick={() => timer.start(exo.nom, exoLog.series[serie].dureeSec ?? 30, "exo")}>Chrono</button>
            )}
            <button className="principal" onClick={() => valideOuChoisit(serie)}>
              {kilos && exoLog.series[serie].charge === undefined ? "Choisir la charge" : `Série ${serie + 1} faite`}
            </button>
          </div>
        ) : prochain !== null ? (
          <div className="valider">
            {exoLog.saute && <button className="discret" onClick={() => maj((l) => passer(exoDans(l, exo.id)))}>Remettre</button>}
            <button className="principal" onClick={() => continuer(iBloc, log)}>Exercice suivant</button>
          </div>
        ) : (
          <button className="principal" onClick={terminer}>Terminer la séance</button>
        )}
        <span className="sr" role="status">{t?.finished ? (t.mode === "repos" ? "Repos terminé" : "Temps écoulé") : ""}</span>
      </div>

      {feuille?.type === "geste" && (
        <FeuilleGeste exo={feuille.exo} varianteId={logDe(feuille.exo.id).varianteId} onFermer={() => setFeuille(null)} />
      )}
      {feuille?.type === "echauffement" && <FeuilleEchauffement item={feuille.item} onFermer={() => setFeuille(null)} />}
      {feuille?.type === "serie" && (
        <FeuilleSerie
          exo={feuille.exo}
          log={logDe(feuille.exo.id)}
          serie={feuille.serie}
          cran={data.exerciseState[feuille.exo.id]?.parVariante[logDe(feuille.exo.id).varianteId]?.cran}
          raison={objectifDuJour(feuille.exo, logDe(feuille.exo.id).varianteId, data).raison}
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
          exo={feuille.exo}
          log={logDe(feuille.exo.id)}
          etats={data.exerciseState[feuille.exo.id]?.parVariante ?? {}}
          separe={feuille.exo.superset ? (log.separes?.includes(feuille.exo.superset) ?? false) : undefined}
          onChoisir={(v) => choisirVariante(feuille.exo, v)}
          onSeparer={() => {
            const g = feuille.exo.superset!;
            maj((l) => {
              l.separes = l.separes?.includes(g) ? l.separes.filter((x) => x !== g) : [...(l.separes ?? []), g];
            });
            setFeuille(null);
          }}
          onPasser={() => {
            const l = maj((x) => passer(exoDans(x, feuille.exo.id)));
            setFeuille(null);
            continuer(iBloc, l);
          }}
          onFermer={() => setFeuille(null)}
        />
      )}
    </div>
  );
}
