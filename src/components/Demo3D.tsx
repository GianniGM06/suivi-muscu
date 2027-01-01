import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { CORPS, urlGeste } from "../3d/demos";

/** Écrit dans chaque fichier de geste par 3d-exercise-library ou outils/3d. */
interface Fiche {
  muscles: { name: string; weight: number; side?: "left" | "right" }[];
  camera: { position: [number, number, number]; target: [number, number, number] };
  /** Zone à cadrer quand le geste est petit (une main). */
  cadre?: [[number, number, number], [number, number, number]];
}

/** Hauteur occupée par les boutons en bas de l'image, en pixels. */
const BOUTONS = 56;
const HAUT = new THREE.Vector3(0, 1, 0);

/** Colore les muscles du geste : la texture du corps va du neutre au rouge le long de u. */
function colorer(corps: THREE.SkinnedMesh, muscles: Fiche["muscles"]) {
  const { geometry } = corps;
  const noms: string[] = geometry.userData.muscles ?? corps.userData.muscles;
  const uv = geometry.getAttribute("uv");
  const pos = geometry.getAttribute("position");
  const masques = muscles.map(({ name, weight, side }) => {
    const i = noms.indexOf(name);
    return { masque: geometry.getAttribute(`_muscles_${i >> 2}`), canal: i % 4, weight, sens: side === "left" ? 1 : side ? -1 : 0 };
  });
  for (let v = 0; v < uv.count; v++) {
    let chaleur = 0;
    for (const { masque, canal, weight, sens } of masques) {
      const h = masque.getComponent(v, canal) * weight;
      if (h > chaleur) chaleur = Math.max(chaleur, sens ? h * THREE.MathUtils.smoothstep(pos.getX(v) * sens, -0.004, 0.012) : h);
    }
    uv.setX(v, chaleur * 0.96 + 0.02);
  }
  uv.needsUpdate = true;
}

/** Tout ce que le corps et le matériel atteignent pendant le geste. */
function etendue(corps: THREE.SkinnedMesh, materiel: THREE.Object3D | undefined, objet: THREE.Object3D, mixer: THREE.AnimationMixer, duree: number) {
  const boite = new THREE.Box3();
  const p = new THREE.Vector3();
  const n = corps.geometry.getAttribute("position").count;
  for (let k = 0; k < 10; k++) {
    mixer.setTime((duree * k) / 10);
    objet.updateMatrixWorld(true);
    corps.skeleton.update();
    for (let i = k; i < n; i += 41) boite.expandByPoint(corps.getVertexPosition(i, p).applyMatrix4(corps.matrixWorld));
    if (materiel) boite.union(new THREE.Box3().setFromObject(materiel));
  }
  mixer.setTime(0);
  return boite;
}

export default function Demo3D({ geste, nom }: { geste: string; nom: string }) {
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
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 0.84;
      r.shadowMap.enabled = true;
      r.shadowMap.type = THREE.PCFShadowMap;
      const toile = r.domElement;
      toile.setAttribute("role", "img");
      toile.setAttribute("aria-label", `${nom} : le geste en 3D, muscles qui travaillent en rouge`);

      const chargeur = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const [figure, mouvement] = await Promise.all([chargeur.loadAsync(CORPS), chargeur.loadAsync(urlGeste(geste))]);
      if (fini) return;
      const fiche = mouvement.scene.userData as Fiche;

      const studio = new THREE.PMREMGenerator(r);
      scene.environment = studio.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.5;
      studio.dispose();
      const lampe = (couleur: string, force: number, x: number, y: number, z: number) => {
        const l = new THREE.DirectionalLight(couleur, force);
        l.position.set(x, y, z);
        scene.add(l);
        return l;
      };
      scene.add(new THREE.HemisphereLight("#ffffff", "#2a2422", 0.9));
      const soleil = lampe("#fff6ee", 2.4, 1.1, 4.4, 2.1);
      soleil.castShadow = true;
      soleil.shadow.mapSize.set(1024, 1024);
      Object.assign(soleil.shadow.camera, { left: -2.6, right: 2.6, top: 2.8, bottom: -2.6, near: 0.5, far: 10 });
      soleil.shadow.bias = -0.0002;
      soleil.shadow.normalBias = 0.02;
      // Deux lampes dans le dos détachent le corps du fond sombre.
      lampe("#ffffff", 1.8, -3, 2.4, -2.5);
      lampe("#ffe2cf", 1.4, 3, 1.8, -2.5);
      const sol = new THREE.Mesh(new THREE.CircleGeometry(2.9, 48), new THREE.ShadowMaterial({ opacity: 0.42, depthWrite: false }));
      sol.rotation.x = -Math.PI / 2;
      sol.receiveShadow = true;
      scene.add(sol);

      const objet = new THREE.Group();
      objet.add(figure.scene);
      scene.add(objet);
      let corps!: THREE.SkinnedMesh;
      figure.scene.traverse((o) => {
        if (o instanceof THREE.SkinnedMesh) corps = o;
      });
      corps.frustumCulled = false;
      corps.castShadow = true;
      colorer(corps, fiche.muscles);

      // Le fichier du geste contient aussi un squelette vide : l'animation retrouve les os du corps par leur nom.
      const materiel = mouvement.scene.getObjectByName("Equipment");
      if (materiel) {
        materiel.traverse((o) => {
          if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
        });
        objet.add(materiel);
      }
      const [clip] = mouvement.animations;
      const mixer = new THREE.AnimationMixer(objet);
      mixer.clipAction(clip).play();

      const zone = fiche.cadre
        ? new THREE.Box3(new THREE.Vector3(...fiche.cadre[0]), new THREE.Vector3(...fiche.cadre[1]))
        : etendue(corps, materiel, objet, mixer, clip.duration);
      mixer.setTime(0);
      const centre = zone.getCenter(new THREE.Vector3());
      const coins = [zone.min.x, zone.max.x].flatMap((x) =>
        [zone.min.y, zone.max.y].flatMap((y) => [zone.min.z, zone.max.z].map((z) => new THREE.Vector3(x, y, z)))
      );
      const direction = new THREE.Vector3(...fiche.camera.position).sub(new THREE.Vector3(...fiche.camera.target)).normalize();
      const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
      let angle = 0;
      let recul = 5;
      let bas = -1;
      const placer = (distance: number) => {
        camera.position.copy(direction).applyAxisAngle(HAUT, angle).multiplyScalar(distance).add(centre);
        camera.lookAt(centre);
        camera.updateMatrixWorld();
      };
      /** Distance la plus courte où tout le geste tient dans l'image, sous l'angle de départ. */
      const cadrer = () => {
        const garde = angle;
        angle = 0;
        let pres = 0.3;
        let loin = 40;
        const p = new THREE.Vector3();
        for (let i = 0; i < 24; i++) {
          const d = (pres + loin) / 2;
          placer(d);
          const tient = coins.every((c) => {
            p.copy(c).project(camera);
            return Math.abs(p.x) <= 0.94 && p.y <= 0.94 && p.y >= bas && p.z < 1;
          });
          if (tient) loin = d;
          else pres = d;
        }
        recul = loin;
        angle = garde;
      };

      let doigt: number | null = null;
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
        // Le geste remonte pour que les boutons ne cachent pas les pieds.
        camera.setViewOffset(l, h, 0, BOUTONS / 2, l, h);
        bas = -1 + (2 * BOUTONS) / h;
        camera.updateProjectionMatrix();
        cadrer();
      });
      taille.observe(hote);

      let avant = 0;
      setMessage(null);
      r.setAnimationLoop((t) => {
        const dt = Math.min(0.1, (t - avant) / 1000);
        avant = t;
        if (lecture.current) mixer.update(dt * (ralenti.current ? 0.4 : 1));
        placer(recul);
        r.render(scene, camera);
      });
    };
    lancer().catch(() => !fini && setMessage("La 3D ne se charge pas. Les conseils restent juste en dessous."));

    return () => {
      fini = true;
      taille?.disconnect();
      rendu?.setAnimationLoop(null);
      scene.environment?.dispose();
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        for (const mat of [o.material].flat()) {
          mat.map?.dispose();
          mat.dispose();
        }
      });
      rendu?.domElement.remove();
      rendu?.dispose();
      rendu?.forceContextLoss();
    };
  }, [geste, nom]);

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
