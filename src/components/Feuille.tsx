import { useEffect, useId, useRef, type ReactNode } from "react";

/** Panneau qui monte du bas de l'écran. Se ferme par le bouton, le fond ou la touche Échap. */
export function Feuille({ titre, onFermer, children }: { titre: string; onFermer: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="feuille"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onFermer();
      }}
      onClick={(e) => e.target === ref.current && onFermer()}
    >
      <div className="feuille-tete">
        <h2 id={id}>{titre}</h2>
        <button className="lien" onClick={onFermer}>Fermer</button>
      </div>
      <div className="feuille-corps">{children}</div>
    </dialog>
  );
}
