export interface Demo {
  /** Clé du geste dans poses.js. */
  geste: string;
  /** Muscles du modèle, sans le suffixe _left / _right. */
  principaux: string[];
  appuis: string[];
  angle: number;
  recul: number;
  cible: [number, number, number];
}

/** Gestes disponibles, par variante : une machine différente n'est pas montrée avec le mauvais geste. */
const DEMOS: Record<string, Demo> = {
  "tg-vertical": {
    geste: "lat_pulldown_neutral",
    principaux: ["latissimus_dorsi", "teres_major"],
    appuis: [
      "brachialis",
      "brachioradialis",
      "biceps_brachii_long_head",
      "biceps_brachii_short_head",
      "trapezius_lower",
      "trapezius_middle",
      "rhomboid_major",
      "rhomboid_minor",
      "deltoid_posterior"
    ],
    angle: 2.45,
    recul: 3.6,
    cible: [0, 1.1, 0.12]
  },
  "tg-legpress": {
    geste: "leg_press_45",
    principaux: ["vastus_lateralis", "vastus_medialis", "vastus_intermedius", "rectus_femoris", "gluteus_maximus"],
    appuis: ["adductor_magnus", "soleus"],
    angle: 1.22,
    recul: 3.4,
    cible: [0, 0.68, 0.15]
  }
};

export const getDemo = (varianteId: string): Demo | undefined => DEMOS[varianteId];
