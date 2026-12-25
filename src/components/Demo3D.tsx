import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { EX, Rig } from "../3d/poses.js";
import type { Demo } from "../3d/demos";

const IMAGES = 60;
const COULEURS = { neutre: 0xb9bcc4, appui: 0xffa184, principal: 0xff3b26 };

const adoucir = (x: number) => x * x * (3 - 2 * x);
/** Une répétition : 1,4 s d'effort, 1 s tenue, 2,4 s de retour, courte pause. */
const position = (t: number) => (t < 1.4 ? adoucir(t / 1.4) : t < 2.4 ? 1 : t < 4.8 ? 1 - adoucir((t - 2.4) / 2.4) : 0);

export default function Demo3D({ demo, nom }: { demo: Demo; nom: string }) {
  const cadre = useRef<HTMLDivElement>(null);
  const lecture = useRef(!matchMedia("(prefers-reduced-motion: reduce)").matches);
  const ralenti = useRef(false);
  const [boutons, setBoutons] = useState({ lecture: lecture.current, ralenti: false });
  const [message, setMessage] = useState<string | null>("Chargement du geste…");

  useEffect(() => {
    const hote = cadre.current!;
    let rendu: THREE.WebGLRenderer | undefined;
    let taille: ResizeObserver | undefined;
    let fini = false;
    const scene = new THREE.Scene();

    const lancer = async () => {
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      rendu = r;
      r.setPixelRatio(Math.min(devicePixelRatio, 2));
      r.domElement.setAttribute("role", "img");
      r.domElement.setAttribute("aria-label", `${nom} : le geste en 3D, muscles principaux en rouge`);
      const chargeur = new GLTFLoader();
      chargeur.setMeshoptDecoder(MeshoptDecoder);
      const corps = (await chargeur.loadAsync(`${import.meta.env.BASE_URL}3d/body.glb`)).scene;
      if (fini) return;

      scene.add(new THREE.HemisphereLight(0xffffff, 0x777780, 1.9), corps);
      const soleil = new THREE.DirectionalLight(0xffffff, 2.4);
      soleil.position.set(2, 4, 3);
      scene.add(soleil);
      const matiere = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.62 });
      const m = { neutre: matiere(COULEURS.neutre), appui: matiere(COULEURS.appui), principal: matiere(COULEURS.principal) };
      corps.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.frustumCulled = false;
        if ((o.material as THREE.Material).name !== "muscle") return;
        const muscle = o.name.replace(/_(left|right)$/, "");
        o.material = demo.principaux.includes(muscle) ? m.principal : demo.appuis.includes(muscle) ? m.appui : m.neutre;
      });

      const rig = new Rig(corps);
      const geste = EX[demo.geste];
      const machines: THREE.Group[] = [];
      let affichee = -1;
      const poser = (i: number) => {
        if (i === affichee) return;
        const pose = geste.pose(i / IMAGES);
        rig.solve(pose);
        if (machines[affichee]) machines[affichee].visible = false;
        if (!machines[i]) {
          machines[i] = new THREE.Group();
          geste.props(machines[i], pose);
          scene.add(machines[i]);
        }
        machines[i].visible = true;
        affichee = i;
      };

      const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 50);
      const cible = new THREE.Vector3(...demo.cible);
      let angle = demo.angle;
      let doigt: number | null = null;
      const toile = r.domElement;
      toile.onpointerdown = (e) => {
        doigt = e.clientX;
        toile.setPointerCapture(e.pointerId);
      };
      toile.onpointermove = (e) => {
        if (doigt === null) return;
        angle -= (e.clientX - doigt) * 0.01;
        doigt = e.clientX;
      };
      toile.onpointerup = toile.onpointercancel = () => {
        doigt = null;
      };
      hote.prepend(toile);
      taille = new ResizeObserver(() => {
        const { clientWidth: l, clientHeight: h } = hote;
        if (!l || !h) return;
        r.setSize(l, h);
        camera.aspect = l / h;
        camera.updateProjectionMatrix();
      });
      taille.observe(hote);

      let temps = 0;
      let avant = 0;
      poser(0);
      setMessage(null);
      r.setAnimationLoop((t) => {
        const dt = Math.min(0.1, (t - avant) / 1000);
        avant = t;
        if (lecture.current) {
          temps = (temps + dt * (ralenti.current ? 0.4 : 1)) % 5.2;
          poser(Math.round(position(temps) * IMAGES));
        }
        camera.position.set(cible.x + Math.sin(angle) * demo.recul, cible.y + 0.5, cible.z + Math.cos(angle) * demo.recul);
        camera.lookAt(cible);
        r.render(scene, camera);
      });
    };
    lancer().catch(() => !fini && setMessage("La 3D ne se charge pas. Les conseils restent juste en dessous."));

    return () => {
      fini = true;
      taille?.disconnect();
      rendu?.setAnimationLoop(null);
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        for (const mat of [o.material].flat()) mat.dispose();
      });
      rendu?.domElement.remove();
      rendu?.dispose();
      rendu?.forceContextLoss();
    };
  }, [demo, nom]);

  return (
    <div className="demo" ref={cadre}>
      {message ? (
        <p role="status">{message}</p>
      ) : (
        <div className="demo-boutons">
          <button onClick={() => setBoutons({ ...boutons, lecture: (lecture.current = !lecture.current) })}>
            {boutons.lecture ? "Pause" : "Lecture"}
          </button>
          <button aria-pressed={boutons.ralenti} onClick={() => setBoutons({ ...boutons, ralenti: (ralenti.current = !ralenti.current) })}>
            Ralenti
          </button>
        </div>
      )}
    </div>
  );
}
