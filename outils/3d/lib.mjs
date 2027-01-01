import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import fs from 'fs';
globalThis.self=globalThis;globalThis.ProgressEvent=class{};
/** Copie locale de https://github.com/Kevmorales/3d-exercise-library */
export const R=(process.env.BIBLIOTHEQUE??'3d-exercise-library').replace(/\/?$/,'/');
export const SORTIE=process.env.SORTIE??'/tmp/gestes-3d';
export const load=async p=>{const b=fs.readFileSync(p);return new Promise((ok,ko)=>new GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'',ok,ko))};
export {THREE,fs};
