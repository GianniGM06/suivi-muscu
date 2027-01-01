/** Repères courts de la fiche de séance : image du muscle (public/muscles), nom, prise de la variante de rang 1. */
export interface Repere {
  image: string;
  muscle: string;
  prise?: string;
}

const r = (image: string, muscle: string, prise?: string): Repere => ({ image, muscle, prise });

const REPERES: Record<string, Repere> = {
  "pullover-activation": r("dos", "côtés du dos", "largeur d'épaules"),
  "tirage-vertical": r("dos", "côtés du dos", "neutre"),
  "dev-incline": r("haut-pecs", "haut des pecs", "poignets droits"),
  rowing: r("haut-dos", "milieu du dos", "neutre"),
  "dev-epaules": r("epaules", "épaules", "neutre"),
  "face-pull-h": r("arriere-epaule", "arrière d'épaule", "pouces vers toi"),
  "rotation-ext-a": r("coiffe", "coiffe", "coude au corps"),
  "elev-lat-a": r("cote-epaule", "côté d'épaule", "neutre"),
  "rot-ext-d": r("coiffe", "coiffe", "coude au corps"),
  "face-pull-d": r("arriere-epaule", "arrière d'épaule", "pouces vers toi"),
  "scaption-d": r("epaules", "épaules, coiffe", "pouces en haut"),
  "hammer-curl": r("biceps", "biceps, avant-bras", "pouces en haut"),
  "pushdown-d": r("triceps", "triceps", "pouces en haut"),
  "curl-etirement": r("biceps", "biceps", "paumes en haut"),
  "extenseurs-doigts": r("avant-bras-dessus", "extenseurs", "élastique aux doigts"),
  "reverse-curl": r("avant-bras-dessus", "avant-bras", "paumes en bas"),
  "wrist-curl": r("avant-bras-dessous", "avant-bras", "paume en haut"),
  "reverse-wrist-curl": r("avant-bras-dessus", "avant-bras", "paume en bas"),
  "grip-long": r("prise", "prise", "pouce verrouillé"),
  "sautillements-b": r("mollets", "mollets, cheville"),
  "equilibre-b": r("pied", "pied, cheville"),
  cmj: r("jambes", "détente"),
  "saut-elan": r("jambes", "détente"),
  "bonds-lateraux": r("cote-hanche", "fessiers, cheville"),
  presse: r("cuisses", "cuisses, fessiers", "pieds au milieu"),
  "leg-curl": r("ischios", "arrière des cuisses"),
  mollets: r("mollets", "mollets"),
  "fente-bulgare": r("cuisses", "cuisses, fessiers"),
  "chest-press-o": r("pecs", "pectoraux", "neutre"),
  "tirage-uni-o": r("dos", "côtés du dos", "neutre"),
  ecarte: r("pecs", "pectoraux", "coudes fléchis"),
  "rowing-large-o": r("haut-dos", "haut du dos", "large"),
  "extension-45": r("fessiers", "fessiers, lombaires"),
  pallof: r("obliques", "abdominaux", "mains au sternum"),
  "scaption-o": r("epaules", "épaules, coiffe", "pouces en haut"),
  "planche-laterale": r("obliques", "obliques"),
  "m-squat-elas": r("cuisses", "cuisses, fessiers"),
  "m-hip-thrust": r("fessiers", "fessiers"),
  "m-fente-v2": r("cuisses", "cuisses, fessiers"),
  "m-kickback": r("fessiers", "fessiers"),
  "m-pas-lateraux": r("cote-hanche", "côté des fessiers"),
  "m-planche-v2": r("abdos", "abdominaux"),
  "m-rdl": r("ischios", "arrière des cuisses"),
  "m-pull-through": r("fessiers", "fessiers"),
  "m-nordic": r("ischios", "arrière des cuisses"),
  "m-pont-uni": r("fessiers", "fessiers"),
  "m-abduction-v2": r("cote-hanche", "côté des fessiers"),
  "m-planche-lat": r("obliques", "obliques"),
  "m-dead-bug": r("abdos", "abdominaux"),
  "m-tirage-v2": r("dos", "côtés du dos"),
  "m-rowing-v2": r("haut-dos", "milieu du dos", "neutre"),
  "m-dev-epaules-v2": r("epaules", "épaules", "neutre"),
  "m-face-pull": r("arriere-epaule", "arrière d'épaule", "pouces vers toi"),
  "m-rot-ext-v2": r("coiffe", "coiffe", "coude au corps"),
  "m-pallof": r("obliques", "abdominaux", "mains au sternum"),
  "m-planche-c": r("abdos", "abdominaux"),
  "m-equilibre-v2": r("pied", "pied, cheville")
};

export const getRepere = (exerciceId: string): Repere | undefined => REPERES[exerciceId];

/** Le geste lui-même quand il existe pour cette machine, sinon le muscle. */
export const imageFiche = (exerciceId: string, varianteId: string): string | undefined =>
  varianteId === "tg-vertical" ? "geste-tirage" : REPERES[exerciceId]?.image;

export const urlImage = (image: string): string => `${import.meta.env.BASE_URL}muscles/${image}.webp`;
