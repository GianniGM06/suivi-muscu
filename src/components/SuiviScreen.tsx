import { useState } from "react";
import { getExercice, getSeance, libelleExoVariante, SEANCES, TESTS } from "../data/program";
import type { AppData, TestRecord } from "../types";
import { dateCourte, debutSemaine } from "../dates";
import { chargeDeTravail, formatValeurs, nombre } from "../progression";
import { objectifDuJour } from "../seance";

const SEMAINES = 12;

export function SuiviScreen({ data, onAjoutTest }: { data: AppData; onAjoutTest: (t: TestRecord) => void }) {
  return (
    <div className="screen">
      <Semaines data={data} />
      <Exercices data={data} />
      <h2 className="titre-groupe">Séances</h2>
      <Historique data={data} />
      <h2 className="titre-groupe">Tests</h2>
      <Tests data={data} onAjoutTest={onAjoutTest} />
    </div>
  );
}

function Semaines({ data }: { data: AppData }) {
  const lundis = Array.from({ length: SEMAINES }, (_, i) => {
    const l = debutSemaine(new Date());
    l.setDate(l.getDate() - 7 * (SEMAINES - 1 - i));
    return l;
  });
  const comptes = lundis.map((debut, i) => {
    const fin = lundis[i + 1] ?? new Date(8.64e15);
    return data.sessions.filter((s) => s.statut === "terminee" && new Date(s.dateDebut) >= debut && new Date(s.dateDebut) < fin).length;
  });
  const total = comptes.reduce((a, b) => a + b, 0);
  const max = Math.max(3, ...comptes);
  return (
    <section>
      <h1>Progrès</h1>
      <p>
        {total} séance{total > 1 ? "s" : ""} en {SEMAINES} semaines. Ton objectif : 3 par semaine.
      </p>
      <div className="semaines" role="img" aria-label={`Séances par semaine, de la plus ancienne à la plus récente : ${comptes.join(", ")}`}>
        {comptes.map((n, i) => (
          <span key={i}>
            <b>{n}</b>
            <i style={{ height: `${(n / max) * 80}px` }} />
          </span>
        ))}
      </div>
      <p className="bornes doux petit">
        <span>{dateCourte(lundis[0])}</span>
        <span>Cette semaine</span>
      </p>
    </section>
  );
}

function Exercices({ data }: { data: AppData }) {
  const terminees = data.sessions.filter((s) => s.statut === "terminee");
  const faits = new Set(terminees.flatMap((s) => s.exercices.filter((e) => e.series.some((x) => x.faite && x.charge !== undefined)).map((e) => e.exerciceId)));
  // Les séances archivées viennent en dernier : un exercice partagé reste dans sa séance actuelle.
  const exos = [...new Map(SEANCES.flatMap((s) => s.exercices).filter((e) => faits.has(e.id)).map((e) => [e.id, e])).values()];
  const [choisi, setChoisi] = useState(exos[0]?.id ?? "");
  const exo = exos.find((e) => e.id === choisi);
  if (!exo) return null;

  const passages = terminees.flatMap((s) =>
    s.exercices
      .filter((e) => e.exerciceId === exo.id && !e.saute)
      .map((e) => ({ date: s.dateDebut, varianteId: e.varianteId, series: e.series.filter((x) => x.faite && x.charge !== undefined) }))
      .filter((p) => p.series.length > 0)
  );
  // Deux machines ne se comparent pas : une série de barres par machine, la plus récente d'abord.
  const variantes = [...new Set([...passages].reverse().map((p) => p.varianteId))];
  return (
    <section>
      <h2 className="titre-groupe"><label htmlFor="exo-progres">Charges</label></h2>
      <select id="exo-progres" value={choisi} onChange={(e) => setChoisi(e.target.value)}>
        {exos.map((e) => (
          <option key={e.id} value={e.id}>{e.nom}</option>
        ))}
      </select>
      {variantes.map((v) => {
        const lignes = passages
          .filter((p) => p.varianteId === v)
          .slice(-8)
          .map((p) => {
            const charge = chargeDeTravail(p.series)!;
            return { ...p, charge, reps: p.series.filter((s) => s.charge === charge).map((s) => s.reps ?? s.dureeSec) };
          });
        const max = Math.max(...lignes.map((l) => l.charge)) || 1;
        const o = objectifDuJour(exo, v, data);
        return (
          <div key={v} className="carte">
            <h3>{exo.variantes.find((x) => x.id === v)?.nom ?? v}</h3>
            <ul className="barres">
              {lignes.map((l) => (
                <li key={l.date}>
                  <span className="doux">{dateCourte(l.date)}</span>
                  <span className="chiffres">
                    <i style={{ width: `${(l.charge / max) * 100}%` }} />
                    <b>{nombre(l.charge)} kg</b> × {l.reps.join(", ")}
                  </span>
                </li>
              ))}
            </ul>
            <p>
              Prochain objectif :{" "}
              <b>
                {o.charge !== undefined && `${nombre(o.charge)} kg, `}
                {formatValeurs(o.valeurs, exo.mode === "duree" ? " s" : "")}
              </b>
              . {o.raison}
            </p>
          </div>
        );
      })}
    </section>
  );
}

function Historique({ data }: { data: AppData }) {
  const sessions = [...data.sessions.filter((s) => s.statut === "terminee")].reverse();
  if (sessions.length === 0) return <p className="muted">Aucune séance terminée.</p>;
  return (
    <div>
      {sessions.map((s) => {
        const faites = s.exercices.filter((e) => !e.saute).reduce((n, e) => n + e.series.filter((x) => x.faite).length, 0);
        return (
          <details key={s.id} className="card">
            <summary>
              <span>{getSeance(s.type)?.nom ?? s.type}</span>
              <span className="doux">
                {dateCourte(s.dateDebut)}, {faites} séries
              </span>
            </summary>
            <ul>
              {s.exercices.map((e, i) => {
                const exo = getExercice(e.exerciceId);
                if (e.saute) return <li key={i} className="muted">{exo?.nom ?? e.exerciceId} — sauté</li>;
                return (
                  <li key={i}>
                    {libelleExoVariante(e.exerciceId, e.varianteId)} :{" "}
                    {e.series
                      .filter((x) => x.faite)
                      .map((x) => (x.charge !== undefined ? `${nombre(x.charge)} kg × ${x.reps ?? x.dureeSec ?? "?"}` : `${x.reps ?? x.dureeSec ?? "?"}`))
                      .join(", ") || "—"}
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </div>
  );
}

function Tests({ data, onAjoutTest }: { data: AppData; onAjoutTest: (t: TestRecord) => void }) {
  const [testId, setTestId] = useState(TESTS[0].id);
  const [valeur, setValeur] = useState("");
  const [chargeFixe, setChargeFixe] = useState("");
  const def = TESTS.find((t) => t.id === testId)!;

  return (
    <div>
      <div className="card">
        <h3>Saisir un test</h3>
        <p className="muted small">{def.protocole}</p>
        <div className="form-row">
          <select value={testId} onChange={(e) => setTestId(e.target.value)}>
            {TESTS.map((t) => (
              <option key={t.id} value={t.id}>{t.nom}</option>
            ))}
          </select>
        </div>
        <div className="form-row">
          {def.chargeFixe && (
            <input
              type="number"
              inputMode="decimal"
              placeholder="Charge fixe (kg)"
              value={chargeFixe}
              onChange={(e) => setChargeFixe(e.target.value)}
            />
          )}
          <input
            type="number"
            inputMode="decimal"
            placeholder={`Résultat (${def.unite})`}
            value={valeur}
            onChange={(e) => setValeur(e.target.value)}
          />
          <button
            className="btn btn-primary"
            disabled={valeur === "" || (def.chargeFixe && chargeFixe === "")}
            onClick={() => {
              onAjoutTest({
                id: `t-${Date.now()}`,
                testId,
                date: new Date().toISOString(),
                valeur: Number(valeur),
                unite: def.unite,
                ...(def.chargeFixe ? { chargeFixe: Number(chargeFixe) } : {})
              });
              setValeur("");
            }}
          >
            Enregistrer
          </button>
        </div>
      </div>

      {TESTS.map((t) => {
        const historique = data.tests.filter((x) => x.testId === t.id);
        if (historique.length === 0) return null;
        return (
          <div key={t.id} className="card">
            <strong>{t.nom}</strong>
            <ul>
              {historique.map((h) => (
                <li key={h.id}>
                  {dateCourte(h.date)} : {h.valeur} {h.unite}
                  {h.chargeFixe ? ` @ ${h.chargeFixe} kg` : ""}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
