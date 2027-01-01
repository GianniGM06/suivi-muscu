import { useEffect } from "react";

/** Garde l'écran allumé pendant la séance. iOS relâche le verrou à chaque passage en arrière-plan. */
export function useEcranAllume(actif: boolean): void {
  useEffect(() => {
    if (!actif || !("wakeLock" in navigator)) return;
    let verrou: WakeLockSentinel | null = null;
    let fini = false;
    const demander = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const v = await navigator.wakeLock.request("screen");
        if (fini) await v.release();
        else verrou = v;
      } catch {
        /* refusé (économie d'énergie…) : l'app marche quand même */
      }
    };
    void demander();
    document.addEventListener("visibilitychange", demander);
    return () => {
      fini = true;
      document.removeEventListener("visibilitychange", demander);
      void verrou?.release();
    };
  }, [actif]);
}
