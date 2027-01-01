import fiches from "./conseils.json";

export interface Conseil {
  muscle: string;
  prise: string;
  mouvement: string;
  sentir: string;
  eviter: string;
}

/** Fiche écrite par l'équipe coach. Prise et mouvement ne valent que pour la variante de rang 1. */
export function getConseil(exerciceId: string): Conseil | undefined {
  return (fiches.exercices as Record<string, Conseil>)[exerciceId];
}

export const REGLE_COMMUNE: string = fiches.regleCommune;
