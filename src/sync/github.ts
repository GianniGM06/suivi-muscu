import type { AppData, GithubConfig, Mode, SyncPayload } from "../types";
import { dateHeureLocale } from "../dates";
import { toSyncPayload, verifierPayload } from "./filter";
import { fusionner, lireSauvegarde } from "./fusion";

export type SyncResult =
  | {
      ok: true;
      sha: string | null; // null : rien à sauvegarder pour ce mode
      /** Données lues sur GitHub, à fusionner dans l'état local. */
      distantes: AppData | null;
    }
  | { ok: false; message: string };

const API = "https://api.github.com";

/** Erreur dont le message est destiné à l'utilisateur. */
class ErreurSync extends Error {}

export function configValide(c: GithubConfig): boolean {
  return Boolean(c.owner && c.repo && c.branch && c.path && c.token);
}

/** Chemin du fichier selon le mode. */
export function cheminPour(c: GithubConfig, mode: Mode): string {
  return mode === "maison" ? c.pathMaison || "data/suivi-maison.json" : c.path;
}

/** Base64 d'un texte UTF-8, par blocs : passer tous les octets d'un coup dépasse la pile d'appels. */
export function toBase64(str: string): string {
  const octets = new TextEncoder().encode(str);
  let binaire = "";
  for (let i = 0; i < octets.length; i += 8192) binaire += String.fromCharCode(...octets.subarray(i, i + 8192));
  return btoa(binaire);
}

function depuisBase64(b64: string): string {
  const binaire = atob(b64.replace(/\n/g, ""));
  return new TextDecoder().decode(Uint8Array.from(binaire, (c) => c.charCodeAt(0)));
}

async function appel(c: GithubConfig, url: string, init: RequestInit = {}, accept = "application/vnd.github+json") {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      cache: "no-store", // une réponse en cache donnerait une version périmée du fichier
      headers: {
        Authorization: `Bearer ${c.token}`,
        Accept: accept,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(init.body ? { "Content-Type": "application/json" } : {})
      }
    });
  } catch {
    throw new ErreurSync("Réseau indisponible. Réessaie plus tard.");
  }
  if (res.status === 401) throw new ErreurSync("Token invalide ou expiré (401). Crée-en un nouveau dans Réglages.");
  if (res.status === 403)
    throw new ErreurSync("Droits insuffisants (403). Vérifie « Contents: Read and write » sur ce dépôt.");
  return res;
}

const urlFichier = (c: GithubConfig, mode: Mode) => `${API}/repos/${c.owner}/${c.repo}/contents/${cheminPour(c, mode)}`;

async function lireDistant(c: GithubConfig, mode: Mode): Promise<{ sha: string | null; data: AppData | null }> {
  const url = `${urlFichier(c, mode)}?ref=${encodeURIComponent(c.branch)}`;
  const res = await appel(c, url);
  if (res.status === 404) return { sha: null, data: null }; // fichier pas encore créé
  if (!res.ok) throw new ErreurSync(`Erreur GitHub ${res.status}.`);
  const json = (await res.json()) as { sha: string; content?: string };

  let texte = json.content ? depuisBase64(json.content) : "";
  if (!texte) {
    // Au-delà de 1 Mo, GitHub ne renvoie plus le contenu ici : il faut demander la version brute.
    const brut = await appel(c, url, {}, "application/vnd.github.raw+json");
    if (!brut.ok) throw new ErreurSync(`Erreur GitHub ${brut.status}.`);
    texte = await brut.text();
  }

  let lue = null;
  try {
    lue = lireSauvegarde(JSON.parse(texte));
  } catch {
    /* traité juste en dessous */
  }
  if (!lue) throw new ErreurSync(`Le fichier ${cheminPour(c, mode)} sur GitHub est illisible : rien n'a été modifié.`);
  return { sha: json.sha, data: lue.data };
}

const contenuUtile = (p: SyncPayload) => JSON.stringify([p.sessions, p.chargesReference, p.tests]);

function messageCommit(payload: SyncPayload, mode: Mode): string {
  const derniere = payload.sessions[payload.sessions.length - 1];
  const prefixe = mode === "maison" ? "suivi maison" : "suivi";
  return derniere
    ? `${prefixe}: séance ${derniere.type} — ${dateHeureLocale(derniere.dateFin ?? derniere.dateDebut)}`
    : `${prefixe}: mise à jour — ${dateHeureLocale(new Date())}`;
}

/**
 * Synchronise UN fichier (salle OU maison) : lit la version GitHub, la fusionne avec les données
 * locales, puis écrit le résultat. Une séance présente d'un seul côté n'est donc jamais effacée.
 */
export async function synchroniser(data: AppData, mode: Mode): Promise<SyncResult> {
  const c = data.settings.github;
  if (!configValide(c))
    return { ok: false, message: "Configuration GitHub incomplète (Réglages > Sauvegarde GitHub)." };

  try {
    // Deux essais : si le fichier change entre la lecture et l'écriture (409), on relit et on refusionne.
    for (let essai = 0; essai < 2; essai++) {
      const distant = await lireDistant(c, mode);
      const payload = toSyncPayload(distant.data ? fusionner(data, distant.data) : data, mode);
      verifierPayload(payload); // garde-fou confidentialité

      const vide = payload.sessions.length + payload.chargesReference.length + payload.tests.length === 0;
      const inchange = distant.data !== null && contenuUtile(payload) === contenuUtile(toSyncPayload(distant.data, mode));
      if (vide || inchange) return { ok: true, sha: distant.sha, distantes: distant.data };

      const res = await appel(c, urlFichier(c, mode), {
        method: "PUT",
        body: JSON.stringify({
          message: messageCommit(payload, mode),
          content: toBase64(JSON.stringify(payload, null, 2)),
          branch: c.branch,
          ...(distant.sha ? { sha: distant.sha } : {})
        })
      });
      if (res.status === 409) continue;
      if (res.status === 404) throw new ErreurSync("Dépôt ou branche introuvable (404). Vérifie les Réglages.");
      if (!res.ok) throw new ErreurSync(`Erreur GitHub ${res.status}.`);
      const json = (await res.json()) as { content: { sha: string } };
      return { ok: true, sha: json.content.sha, distantes: distant.data };
    }
    return { ok: false, message: "Le fichier GitHub vient d'être modifié ailleurs. Réessaie." };
  } catch (e) {
    if (e instanceof ErreurSync) return { ok: false, message: e.message };
    return { ok: false, message: `Sauvegarde impossible : ${e instanceof Error ? e.message : String(e)}` };
  }
}
