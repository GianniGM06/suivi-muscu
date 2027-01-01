// Fabrique des gestes sur le squelette de 3d-exercise-library : on part d'un geste existant, on le corrige ou on en écrit un nouveau.
import {load,R,SORTIE,THREE,fs} from './lib.mjs';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
globalThis.FileReader=class{readAsArrayBuffer(b){b.arrayBuffer().then(r=>{this.result=r;this.onloadend()})}readAsDataURL(b){b.arrayBuffer().then(r=>{this.result='data:application/octet-stream;base64,'+Buffer.from(r).toString('base64');this.onloadend()})}};
const {Quaternion:Q,Vector3:V}=THREE;
export {V,Q,THREE};export const v=(x,y,z)=>new V(x,y,z);
export const rad=d=>d*Math.PI/180;
export const lisse=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
export const S=(a,b,x)=>lisse((x-a)/(b-a));
/** aller, tenue, retour : 0 → 1 → 0 sur un cycle */
export const va=u=>S(.05,.4,u)-S(.55,.95,u);
const b0=fs.readFileSync(R+'figures/man.glb');const J=JSON.parse(b0.slice(20,20+b0.readUInt32LE(12)));
const repos={};for(const x of J.nodes) if(x.rotation) repos[x.name]=new Q(...x.rotation);
export const reposQ=repos;
export const mat={elastique:new THREE.MeshStandardMaterial({color:'#c8452f',roughness:.6,name:'Elastique'}),metal:new THREE.MeshStandardMaterial({color:'#8d8a88',roughness:.35,metalness:.6,name:'Metal'}),cadre:new THREE.MeshStandardMaterial({color:'#b9b0aa',roughness:.5,name:'Frame'}),noir:new THREE.MeshStandardMaterial({color:'#2b2a2c',roughness:.8,name:'Rubber'}),tapis:new THREE.MeshStandardMaterial({color:'#cdbfb5',roughness:.9,name:'Mat'})};
const AUX=/twist|blend/;
export class Mannequin{
  static async de(id){const m=new Mannequin();const g=await load(R+`motions/${id}/man.glb`);m.scene=g.scene;m.clip=g.animations[0];m.data=g.scene.userData;m.duree=m.clip.duration;
    m.equip=g.scene.getObjectByName('Equipment');m.os={};g.scene.traverse(o=>{if(repos[o.name])m.os[o.name]=o});
    m.pistes=m.clip.tracks.map(t=>{const i=t.name.lastIndexOf('.');return{o:g.scene.getObjectByName(t.name.slice(0,i)),p:t.name.slice(i+1),i:t.createInterpolant(new Float32Array(t.getValueSize()))}});
    m.pose(0);return m}
  /** Pose du geste d'origine à l'instant t ; garde l'état d'origine pour accrocher le matériel. */
  pose(t){for(const {o,p,i} of this.pistes)o[p].fromArray(i.evaluate(Math.max(0,Math.min(this.duree-1e-4,t))));this.scene.updateMatrixWorld(true);this.orig={};
    for(const n in this.os)this.orig[n]={l:this.os[n].quaternion.clone(),m:this.os[n].matrixWorld.clone()};
    this.origE=new Map(this.equip.children.map(c=>[c,c.matrixWorld.clone()]));return this}
  maj(){this.scene.updateMatrixWorld(true)}
  p(n){return this.os[n].getWorldPosition(v(0,0,0))}
  q(n){return this.os[n].getWorldQuaternion(new Q())}
  setQ(n,q){const o=this.os[n];o.quaternion.copy(o.parent.getWorldQuaternion(new Q()).invert().multiply(q));this.maj()}
  tourne(n,axe,deg){this.setQ(n,new Q().setFromAxisAngle(axe.clone().normalize(),rad(deg)).multiply(this.q(n)))}
  deplace(d){const o=this.os.pelvis;const w=this.p('pelvis').add(d);o.position.copy(o.parent.worldToLocal(w));this.maj()}
  bassin(w){const o=this.os.pelvis;o.position.copy(o.parent.worldToLocal(w.clone()));this.maj()}
  vise(n,enfant,dir){const d=this.p(enfant).sub(this.p(n)).normalize();this.setQ(n,new Q().setFromUnitVectors(d,dir.clone().normalize()).multiply(this.q(n)))}
  /** Deux segments : a → b → c, la pointe sur la cible, le coude ou le genou du côté de pole. */
  ik([a,b,c],cible,pole,charniere){const A=this.p(a),l1=A.distanceTo(this.p(b)),l2=this.p(b).distanceTo(this.p(c));const D=cible.clone().sub(A);let d=Math.min(D.length(),(l1+l2)*.9995);D.normalize();
    const P=pole.clone().addScaledVector(D,-pole.dot(D)).normalize();const k=(l1*l1+d*d-l2*l2)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-k*k));
    const B=A.clone().addScaledVector(D,k).addScaledVector(P,h);this.vise(a,b,B.clone().sub(A));
    if(charniere){const ax=this.p(b).sub(A).normalize();const veut=new V().crossVectors(D,P).normalize();let est=charniere.clone().applyQuaternion(this.q(a));est.addScaledVector(ax,-est.dot(ax)).normalize();veut.addScaledVector(ax,-veut.dot(ax)).normalize();
      const an=Math.atan2(new V().crossVectors(est,veut).dot(ax),est.dot(veut));this.setQ(a,new Q().setFromAxisAngle(ax,an).multiply(this.q(a)))}
    const qc=this.q(c);this.vise(b,c,A.clone().addScaledVector(D,d).sub(this.p(b)));return qc}
  jambe(s,cheville,pole=v(0,0,1),pied){const q=pied??this.q('foot_'+s);this.ik(['thigh_'+s,'calf_'+s,'foot_'+s],cheville,pole,charn['thigh_'+s]);this.setQ('foot_'+s,q)}
  bras(s,poignet,pole){this.ik(['upperarm_'+s,'lowerarm_'+s,'hand_'+s],poignet,pole,charn['upperarm_'+s])}
  prise(s){const h=this.p('hand_'+s),m=this.p('middle_01_'+s),n=this.paume(s);return h.lerp(m,.85).addScaledVector(n,.03)}
  paume(s){return paumes[s].clone().applyQuaternion(this.q('hand_'+s))}
  /** Oriente la main : doigts vers d, paume vers n. */
  main(s,d,n){d=d.clone().normalize();n=n.clone().addScaledVector(d,-n.dot(d)).normalize();const f=(d,n)=>new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d,n,new V().crossVectors(d,n)));
    const D0=doigts[s],N0=paumes[s].clone().addScaledVector(D0,-paumes[s].dot(D0)).normalize();this.setQ('hand_'+s,f(d,n).multiply(f(D0,N0).invert()))}
  poing(s,k=1,src=poingQ){for(const f of ['index','middle','ring','pinky','thumb'])for(const i of [1,2,3]){const n=`${f}_0${i}_${s}`;this.os[n].quaternion.copy(repos[n]).slerp(src[n],k)}this.maj()}
  /** Le matériel accroché à un os suit ce qu'on a changé. */
  suit(nom,os){const e=this.equip.getObjectByName(nom);const M=this.os[os].matrixWorld.clone().multiply(this.orig[os].m.clone().invert()).multiply(this.origE.get(e));e.matrix.copy(this.equip.matrixWorld.clone().invert().multiply(M));e.matrix.decompose(e.position,e.quaternion,e.scale)}
  sans(...noms){for(const c of [...this.equip.children])if(noms.some(n=>n==='*'||c.name.startsWith(n)))c.removeFromParent()}
  ajoute(nom,geo,m,pos=v(0,0,0)){const o=new THREE.Mesh(geo,m);o.name=nom;o.position.copy(pos);this.equip.add(o);return o}
  tige(nom,r=.008,m=mat.elastique){return this.ajoute(nom,new THREE.CylinderGeometry(r,r,1,10),m)}
  tend(o,a,b){const d=b.clone().sub(a),l=d.length();o.position.copy(a).lerp(b,.5);o.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());o.scale.set(1,Math.max(.001,l),1)}
  poteau(x,z,h){this.ajoute('Poteau',new THREE.BoxGeometry(.06,h,.06),mat.cadre,v(x,h/2,z));this.ajoute('Pied',new THREE.BoxGeometry(.36,.03,.36),mat.noir,v(x,.015,z))}
  /** Boucle d'élastique autour des deux cuisses. */
  boucle(bs,t=.84,r=.07){const P={};for(const s of ['l','r'])P[s]=this.p('thigh_'+s).lerp(this.p('calf_'+s),t);const e=P.l.clone().sub(P.r).normalize();const d=this.p('calf_l').sub(this.p('thigh_l')).add(this.p('calf_r').sub(this.p('thigh_r'))).normalize();const n=new V().crossVectors(e,d).normalize();
    const c=(s,k)=>P[s].clone().addScaledVector(n,r*k).addScaledVector(e,s==='l'?.045:-.045),o=s=>P[s].clone().addScaledVector(e,(s==='l'?1:-1)*(r+.012));
    [[c('l',1),c('r',1)],[c('l',-1),c('r',-1)],[c('l',1),o('l')],[o('l'),c('l',-1)],[c('r',1),o('r')],[o('r'),c('r',-1)]].forEach(([a,b],i)=>this.tend(bs[i],a,b))}
  photo(){const l={};for(const n in this.os)if(!AUX.test(n))l[n]=this.os[n].quaternion.clone();return{l,p:this.p('pelvis')}}
  melange(a,b,k){for(const n in a.l)this.os[n].quaternion.copy(a.l[n]).slerp(b.l[n],k);this.maj();this.bassin(a.p.clone().lerp(b.p,k))}
  tapis(l=.75,L=1.9,x=0,z=0){this.ajoute('Tapis',new THREE.BoxGeometry(l,.02,L),mat.tapis,v(x,-.005,z))}
  /** Recalcule les articulations auxiliaires (torsion, mélange) comme la bibliothèque. */
  aux(net){const o=this.os,half=(a,q,k=.5)=>repos[a].clone().slerp(q,k);
    const tw=(q,ax)=>{const d=q.x*ax.x+q.y*ax.y+q.z*ax.z;const t=new Q(ax.x*d,ax.y*d,ax.z*d,q.w).normalize();if(t.w<0)t.set(-t.x,-t.y,-t.z,-t.w);return t};const I=()=>new Q();
    for(const s of ['l','r']){
      for(const j of ['calf','thigh','foot','lowerarm'])o[`${j}_blend_${s}`].quaternion.copy(half(`${j}_${s}`,o[`${j}_${s}`].quaternion));
      const n='upperarm_'+s,cur=o[n].quaternion,ax=o['lowerarm_'+s].position.clone().normalize();
      const t0=net?cur.clone().multiply(tw(repos[n].clone().invert().multiply(cur),ax).invert()):cur.clone().multiply(this.orig[n].l.clone().invert().multiply(this.orig[`upperarm_twist_0_${s}`].l));
      for(const k of [0,25,50,75]){o[`upperarm_twist_${k}_${s}`].quaternion.copy(t0).slerp(cur,k/100);if(k)o[`upperarm_blend_${k}_${s}`].quaternion.copy(half(n,t0,k/100))}
      const h='hand_'+s,h2=o[h].quaternion.clone().multiply(repos[h].clone().invert()),T=tw(h2,v(0,1,0));
      for(const k of [25,50,75,100])o[`forearm_twist_${k}_${s}`].quaternion.copy(I().slerp(T,k/100));
      o['hand_blend_'+s].quaternion.copy(T.clone().multiply(I().slerp(T.clone().invert().multiply(h2),.5)).multiply(repos[h]));
    }}
  /** Joue `image(u, m)` sur tout le cycle et écrit le fichier. */
  async ecrit(nom,{duree=this.duree,image,net=false,ips=15,muscles,camera,cadre,titre}){
    const N=Math.round(duree*ips),t=[],L={};const note=(k,a)=>(L[k]??=[]).push(...a);const prev={};
    const q=(k,x)=>{if(prev[k]&&prev[k].dot(x)<0)x=new Q(-x.x,-x.y,-x.z,-x.w);prev[k]=x.clone();note(k,x.toArray())};
    for(let i=0;i<=N;i++){const u=i/N;t.push(i/ips);image(u,this);this.aux(net);
      for(const n in this.os)q(n+'.quaternion',this.os[n].quaternion);note('pelvis.position',this.os.pelvis.position.toArray());
      for(const c of this.equip.children){note(c.name+'.position',c.position.toArray());q(c.name+'.quaternion',c.quaternion);note(c.name+'.scale',c.scale.toArray())}}
    const fixe=(a,n)=>{for(let i=n;i<a.length;i++)if(Math.abs(a[i]-a[i%n])>1e-5)return false;return true};
    const tr=Object.entries(L).flatMap(([k,a])=>{const n=k.endsWith('quaternion')?4:3;if(k.match(/^(Station|Poteau|Pied|Tapis)/)&&fixe(a,n))return[];const c=fixe(a,n);return[new (n===4?THREE.QuaternionKeyframeTrack:THREE.VectorKeyframeTrack)(k,c?[0,t[N]]:t,c?[...a.slice(0,n),...a.slice(0,n)]:a)]});
    const cam=camera?{position:camera[0],target:camera[1]}:this.data.camera;
    const sc=new THREE.Scene();for(const c of [...this.scene.children])sc.add(c);sc.userData={name:titre??nom,muscles:muscles?muscles.map(([name,weight=1,side])=>({name,weight,...(side&&{side})})):this.data.muscles,camera:cam,...(cadre&&{cadre})};
    const buf=await new GLTFExporter().parseAsync(sc,{binary:true,animations:[new THREE.AnimationClip(nom,t[N],tr)],onlyVisible:false});
    fs.mkdirSync(`${SORTIE}/motions/${nom}`,{recursive:true});fs.writeFileSync(`${SORTIE}/motions/${nom}/man.glb`,Buffer.from(buf));console.log(nom,(buf.byteLength/1024).toFixed(0)+' ko')}
}
// Repères anatomiques, lus sur des gestes existants.
const charn={},paumes={},doigts={},poingQ={};
{const m=await Mannequin.de('bodyweight-squat');m.pose(m.duree*.5);const ax=(a,b,c)=>{const d1=m.p(b).sub(m.p(a)),d2=m.p(c).sub(m.p(b));const D=m.p(c).sub(m.p(a));const k=d1.clone().addScaledVector(D,-d1.dot(D)/D.lengthSq());return new V().crossVectors(D,k).normalize().applyQuaternion(m.q(a).invert())};
 for(const s of ['l','r'])charn['thigh_'+s]=ax('thigh_'+s,'calf_'+s,'foot_'+s);
 const h=await Mannequin.de('hammer-curls');h.pose(h.duree*.5);const ax2=(a,b,c)=>{const D=h.p(c).sub(h.p(a)),d1=h.p(b).sub(h.p(a));const k=d1.addScaledVector(D,-d1.dot(D)/D.lengthSq());return new V().crossVectors(D,k).normalize().applyQuaternion(h.q(a).invert())};
 for(const s of ['l','r']){charn['upperarm_'+s]=ax2('upperarm_'+s,'lowerarm_'+s,'hand_'+s);
  const H=h.p('hand_'+s),inv=h.q('hand_'+s).invert();doigts[s]=h.p('middle_01_'+s).sub(H).normalize().applyQuaternion(inv);
  const tr=h.p('index_01_'+s).sub(h.p('pinky_01_'+s));let n=new V().crossVectors(h.p('middle_01_'+s).sub(H),tr).normalize();const doigt=h.p('middle_03_'+s).sub(h.p('middle_01_'+s));if(n.dot(doigt)<0)n.negate();paumes[s]=n.applyQuaternion(inv);
  for(const f of ['index','middle','ring','pinky','thumb'])for(const i of [1,2,3])poingQ[`${f}_0${i}_${s}`]=h.os[`${f}_0${i}_${s}`].quaternion.clone()}
}
/** Poulie remplacée par un élastique fixé à un poteau. */
export async function elastique(nom,base,h=.25,opt={}){const m=await Mannequin.de(base);const c=m.equip.getObjectByName('Cable');c.geometry.computeBoundingBox();const bb=c.geometry.boundingBox;
  const bouts=()=>{m.maj();return[v(bb.max.x,0,0),v(bb.min.x,0,0)].map(x=>x.applyMatrix4(c.matrixWorld))};const a=bouts();m.pose(m.duree*.5);const b=bouts();const i=a[0].distanceTo(b[0])<a[1].distanceTo(b[1])?0:1;const A=a[i];
  m.sans('Station','WeightStack');m.poteau(A.x,A.z,A.y+h);m.sans('Cable');const t=m.tige('Elastique',.007);
  await m.ecrit(nom,{image:u=>{m.pose(u*m.duree);c.updateMatrix();const e=[v(bb.max.x,0,0),v(bb.min.x,0,0)].map(x=>x.applyMatrix4(c.matrix));m.tend(t,A,e[1-i])}});}
