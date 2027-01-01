// Les dates sont stockées en ISO (UTC) mais toujours affichées et comparées en heure locale.

const deux = (n: number) => n.toString().padStart(2, "0");

/** Jour local au format AAAA-MM-JJ. */
export function jourLocal(date: string | Date): string {
  const d = new Date(date);
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
}

/** Jour et heure locaux au format AAAA-MM-JJ HH:MM. */
export function dateHeureLocale(date: string | Date): string {
  const d = new Date(date);
  return `${jourLocal(d)} ${deux(d.getHours())}:${deux(d.getMinutes())}`;
}

/** « 30 oct. » */
export function dateCourte(d: string | Date): string {
  return new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/** Lundi à minuit, heure locale. */
export function debutSemaine(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
}
