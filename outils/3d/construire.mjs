// Compresse le corps et les gestes dont l'app a besoin dans public/3d. Voir README.md.
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS,EXTMeshoptCompression} from '@gltf-transform/extensions';
import {dedup,quantize,reorder,resample} from '@gltf-transform/functions';
import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const [bibliotheque,fabriques,app]=process.argv.slice(2);
if(!app)throw new Error('node construire.mjs <bibliothèque> <gestes fabriqués> <dépôt de l’app>');
await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const compresser=async(de,vers,pattern)=>{const d=await io.read(de);
  await d.transform(dedup(),resample(),reorder({encoder:MeshoptEncoder,target:'size'}),quantize({pattern,patternTargets:/^$/,quantizeNormal:8}));
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER});
  await io.write(vers,d)};

const carte=fs.readFileSync(path.join(app,'src/3d/demos.ts'),'utf8').split('/** Même variante')[0]+fs.readFileSync(path.join(app,'src/3d/demos.ts'),'utf8').match(/UN_COTE.*\{.*\}/)[0];
const noms=[...new Set([...carte.matchAll(/: "([a-z0-9-]+)"/g)].map(m=>m[1]))].sort();
const sortie=path.join(app,'public/3d/gestes');
fs.rmSync(sortie,{recursive:true,force:true});fs.mkdirSync(sortie,{recursive:true});
await compresser(path.join(bibliotheque,'figures/man.glb'),path.join(app,'public/3d/homme.glb'),/^(?!TEXCOORD)/);
for(const n of noms){const f=[fabriques,bibliotheque].map(d=>path.join(d,'motions',n,'man.glb')).find(x=>fs.existsSync(x));
  if(!f){console.error('ABSENT',n);process.exitCode=1;continue}
  await compresser(f,path.join(sortie,n+'.glb'),/^(?!POSITION|TEXCOORD)/)}
console.log(noms.length+' gestes');
