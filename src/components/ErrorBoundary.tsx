import { Component, type ReactNode } from "react";
import { exportJsonComplet } from "../export/exports";
import { loadData, saveData } from "../storage";

/** Dernier filet : une erreur d'affichage ne doit jamais laisser un écran blanc sans issue. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { erreur: Error | null }> {
  state = { erreur: null as Error | null };

  static getDerivedStateFromError(erreur: Error) {
    return { erreur };
  }

  render() {
    const { erreur } = this.state;
    if (!erreur) return this.props.children;
    const data = loadData();
    return (
      <div className="screen">
        <header className="app-header">
          <h1>L'app a rencontré un problème</h1>
        </header>
        <div className="card">
          <p>Tes séances enregistrées sont toujours sur ce téléphone.</p>
          <p className="muted small">Détail : {erreur.message}</p>
        </div>
        <div className="btn-col">
          <button className="btn btn-primary" onClick={() => location.reload()}>Relancer l'app</button>
          <button className="btn" onClick={() => exportJsonComplet(data)}>⬇ Exporter mes données</button>
          {data.draft && (
            <button
              className="btn"
              onClick={() => {
                if (!window.confirm("Abandonner la séance en cours ? Ses séries seront perdues.")) return;
                saveData({ ...data, draft: undefined });
                location.reload();
              }}
            >
              Abandonner la séance en cours
              <span className="btn-sub">Si l'erreur revient à chaque ouverture</span>
            </button>
          )}
        </div>
      </div>
    );
  }
}
