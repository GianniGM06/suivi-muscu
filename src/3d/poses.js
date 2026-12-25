// Pose solver for the Fitnit Anatomy rig, in three.js world axes (+Y up, +Z front, +X model's left).
// Approach (contacts + analytic two-bone IK + twist bones) adapted from fitnit-anatomy pipeline (MIT, (c) 2026 Caden Burleson).
// An exercise = pose(s) with s in [0,1], plus equipment primitives. Units: metres, radians.
import * as THREE from 'three';
export const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), lerp=(a,b,s)=>a.isVector3?a.clone().lerp(b,s):a+(b-a)*s;
const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1),Q=(ax,a)=>new THREE.Quaternion().setFromAxisAngle(ax,a);
const basis=(x,y,z)=>new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
const yz=(y,zh)=>{y=y.clone().normalize();const x=y.clone().cross(zh).normalize();return basis(x,y,x.clone().cross(y))};
function twoBone(p0,t,pole,L1,L2){const a=t.clone().sub(p0),raw=a.length(),d=Math.min(raw,L1+L2-1e-4);a.normalize();const k=pole.clone().addScaledVector(a,-pole.dot(a)).normalize();
 const c=(L1*L1+d*d-L2*L2)/(2*L1*d),s=Math.sqrt(Math.max(0,1-c*c));const mid=p0.clone().addScaledVector(a,L1*c).addScaledVector(k,L1*s);return{mid,end:p0.clone().addScaledVector(a,d),k,miss:Math.max(0,raw-d)}}
export class Rig{
 constructor(root){this.root=root;this.b={};root.updateMatrixWorld(true);root.traverse(o=>{if(o.isBone)this.b[o.name]=o});
  this.rq={};this.lq={};this.p={};for(const[n,o]of Object.entries(this.b)){this.rq[n]=o.getWorldQuaternion(new THREE.Quaternion());this.lq[n]=o.quaternion.clone();this.p[n]=o.getWorldPosition(V())}
  // true bind pose, needed for twist references
  this.bind={};root.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.bones.forEach((b,i)=>this.bind[b.name]??=o.skeleton.boneInverses[i].clone().invert())});
  this.L=(a,b)=>this.p[a].distanceTo(this.p[b]);this.l={a1:this.L('LeftArm','LeftForeArm'),a2:this.L('LeftForeArm','LeftHand'),g1:this.L('LeftUpLeg','LeftLeg'),g2:this.L('LeftLeg','LeftFoot')};
  this.bl=(a,b)=>new THREE.Quaternion().setFromRotationMatrix(this.bind[a].clone().invert().multiply(this.bind[b]))}
 pos(n){return this.b[n].getWorldPosition(V())}
 world(n,q){const o=this.b[n];o.parent.updateWorldMatrix(true,false);o.quaternion.copy(o.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));o.updateMatrixWorld(true)}
 // q is a rotation expressed in the parent's carried-along neutral axes
 fk(n,q){const o=this.b[n];o.quaternion.copy(this.lq[n]).multiply(this.rq[n].clone().invert().multiply(q).multiply(this.rq[n]));o.updateMatrixWorld(true)}
 solve(p){for(const n in this.b)this.b[n].quaternion.copy(this.lq[n]);const hips=this.b.Hips;const rep={};
  hips.position.copy(hips.parent.worldToLocal(p.hips.at.clone()));this.world('Hips',Q(X,p.hips.pitch||0).multiply(this.rq.Hips));
  for(const n of['Spine','Spine1','Spine2','Neck','Head'])if(p.fk?.[n]!=null)this.fk(n,Q(X,p.fk[n]));
  for(const[S,sg]of[['Left',1],['Right',-1]]){const m=v=>V(v.x*sg,v.y,v.z);
   const a=p.arms;if(a){const[el,pr]=a.sh||[0,0];this.fk(S+'Shoulder',Q(Z,sg*el).multiply(Q(Y,-sg*pr)));
    const p0=this.pos(S+'Arm'),r=twoBone(p0,m(a.wrist),m(a.pole),this.l.a1,this.l.a2);rep['armMissMm']=+(r.miss*1000).toFixed(1);
    const y1=r.mid.clone().sub(p0).normalize(),y2=r.end.clone().sub(r.mid).normalize();
    const h=y2.clone().cross(y1);const hx=(h.length()>1e-3?h:r.k.clone().cross(y1).negate()).normalize();
    const xz=(y)=>{const z=hx.clone().cross(y).normalize();const s=z.dot(r.k)<0?-1:1;return yz(y,z.multiplyScalar(s))};
    const qa=xz(y1),qf=xz(y2);this.world(S+'Arm',qa);this.world(S+'ForeArm',qf);
    const qh=yz(m(a.handY),m(a.dorsum));
    // axial rotation of the hand about the forearm, measured from the elbow roll
    const lh=qf.clone().invert().multiply(qh);let phi=2*Math.atan2(lh.y,lh.w);phi=sg*((((sg*phi+.9)%(2*Math.PI))+2*Math.PI)%(2*Math.PI)-.9);rep['pron'+S]=Math.round(sg*phi*57.3);
    this.world(S+'ForeArmRoll',qf.clone().multiply(Q(Y,phi)));this.world(S+'Hand',qh);
    const ro=this.bl(S+'ForeArm',S+'ForeArmRoll'),rt=2*Math.atan2(ro.y,ro.w);
    for(let k=1;k<6;k++)this.b[S+'ForeArmRoll'+k].quaternion.copy(this.bl(S+'ForeArm',S+'ForeArmRoll'+k)).multiply(Q(Y,(phi-rt)*k/6));
    // upper-arm twist: axial part of the arm's rotation relative to the clavicle's bind frame, spread over 4 bones
    const base=this.b[S+'Shoulder'].getWorldQuaternion(new THREE.Quaternion()).multiply(this.bl(S+'Shoulder',S+'Arm'));
    const by=Y.clone().applyQuaternion(base),sw=new THREE.Quaternion().setFromUnitVectors(by,y1).multiply(base);const tw=sw.invert().multiply(qa);let t=2*Math.atan2(tw.y,tw.w);t=((t+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;rep['twist'+S]=Math.round(t*57.3);
    ['','1','2','3'].forEach((k,i)=>this.b[S+'ArmRoll'+k].quaternion.copy(this.bl(S+'Arm',S+'ArmRoll'+k)).multiply(Q(Y,-t*(1-i/4))));
    const g=a.grip??1;[['Fingers1',1.15],['Fingers2',1.5],['Fingers3',.85]].forEach(([f,x])=>this.b[S+f].quaternion.copy(this.bl(f==='Fingers1'?S+'Hand':S+'Fingers'+(f.slice(-1)-1),S+f)).multiply(Q(X,-x*g)));
    this.thumb?.(S,g);
    rep['elbow'+S]=Math.round(180-y1.angleTo(y2)*57.3)}
   const l=p.legs;if(l){const p0=this.pos(S+'UpLeg'),r=twoBone(p0,m(l.ankle),m(l.pole),this.l.g1,this.l.g2);const y1=r.mid.clone().sub(p0),y2=r.end.clone().sub(r.mid);rep.legMissMm=+(r.miss*1000).toFixed(1);
    this.world(S+'UpLeg',yz(y1,r.k));this.world(S+'Leg',yz(y2,r.k));rep['knee'+S]=Math.round(180-y1.angleTo(y2)*57.3);
    const f=Q(X,l.footPitch||0).multiply(Q(Y,sg*(l.toeOut||0)));this.world(S+'Foot',f.clone().multiply(this.rq[S+'Foot']));this.world(S+'ToeBase',f.clone().multiply(this.rq[S+'ToeBase']));rep['mid'+S]=r.mid.toArray().map(x=>+x.toFixed(2))}
  }
  this.root.updateMatrixWorld(true);return rep}
}
// ---- equipment
const mat=(c,r=.6,m=.1)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});const PAD=mat(0x1c2430,.9),STEEL=mat(0x9aa7b5,.4,.6),FR=mat(0x55606d,.6,.3),HOT=mat(0xf0b429,.6);
export function box(g,c,s,rx=0,m=FR){const o=new THREE.Mesh(new THREE.BoxGeometry(...s),m);o.position.set(...c);o.rotation.x=rx;o.castShadow=o.receiveShadow=true;g.add(o);return o}
export function rod(g,a,b,r=.014,m=STEEL){const d=b.clone().sub(a);const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d.length(),16),m);o.position.copy(a).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(Y,d.normalize());o.castShadow=true;g.add(o);return o}
const PALM_Y=.075,PALM_N=.035; // grip centre from the wrist: along the hand, and on the palm side
const wristFor=(grip,hy,do_)=>grip.clone().addScaledVector(hy,-PALM_Y).addScaledVector(do_,PALM_N);
export const EX={
 lat_pulldown_neutral:{cams:{q:{pos:[2.3,1.5,2.7],at:[0,1.0,.1],fov:36},side:{pos:[3.7,1.1,.1],at:[0,1.0,.1],fov:36}},
  pose(s){const lean=lerp(-.10,-.26,s);const grip=V(.20,lerp(1.655,1.075,s),lerp(.13,.215,s));const hy=V(0,1,lerp(.0,.12,s)).normalize(),d=V(1,0,0);
   return{grip,hips:{at:V(0,.59,0),pitch:lean},fk:{Spine1:-.03*s,Spine2:-.06*s,Neck:.05+.08*s,Head:.03+.05*s},
    arms:{wrist:wristFor(grip,hy,d),pole:V(lerp(.7,.55,s),lerp(-.2,-1,s),lerp(.5,-.75,s)),handY:hy,dorsum:d,sh:[lerp(.36,-.04,s),lerp(.05,-.16,s)]},
    legs:{ankle:V(.13,.063,.40),pole:V(.15,.6,1),toeOut:.12}}},
  props(g,p){box(g,[0,.455,.03],[.36,.07,.36],0,PAD);box(g,[0,.21,.03],[.09,.42,.09]);
   rod(g,V(-.24,.635,.28),V(.24,.635,.28),.055,PAD);rod(g,V(0,.05,.62),V(0,.66,.62),.025,FR);rod(g,V(0,.66,.62),V(0,.635,.28),.02,FR);
   box(g,[0,.03,.32],[.10,.05,1.0]);box(g,[0,1.14,.80],[.10,2.2,.08]);box(g,[0,2.22,.48],[.08,.08,.80]);
   const c=V(0,p.grip.y+.13,p.grip.z),pu=V(0,2.14,p.grip.z);const pl=rod(g,V(-.02,2.12,.12),V(.02,2.12,.12),.055,STEEL);
   rod(g,c,V(0,2.12,.175),.005,STEEL);
   for(const x of[1,-1]){const h=V(p.grip.x*x,p.grip.y,p.grip.z);rod(g,h.clone().add(V(0,0,-.075)),h.clone().add(V(0,0,.075)),.016,HOT);for(const z of[-.075,.075])rod(g,h.clone().add(V(0,0,z)),V(p.grip.x*x*.75,c.y,p.grip.z),.008)}
   rod(g,V(-p.grip.x*.75,c.y,p.grip.z),V(p.grip.x*.75,c.y,p.grip.z),.011)}},
 leg_press_45:{cams:{q:{pos:[2.9,1.35,1.9],at:[0,.62,.12],fov:36},side:{pos:[3.7,.8,.15],at:[0,.65,.15],fov:36}},
  pose(s){const d=V(0,Math.SQRT1_2,Math.SQRT1_2),n=V(0,Math.SQRT1_2,-Math.SQRT1_2);const H=V(0,.40,-.18);const an=H.clone().add(V(0,-.031,.045)).addScaledVector(d,lerp(.565,.80,s)).addScaledVector(n,lerp(.02,.02,s));an.x=.13;
   const hd=V(.29,.44,-.12),hy=V(0,-.35,.94).normalize();
   return{an,d,n,hips:{at:H,pitch:-.86},fk:{Spine:.05,Neck:.16,Head:.10},
    legs:{ankle:an,pole:V(.28,.75,-.6),footPitch:-Math.PI*.75,toeOut:.15},
    arms:{wrist:wristFor(hd,hy,V(1,0,0)),pole:V(.5,-.3,-1),handY:hy,dorsum:V(1,0,0),sh:[0,0]},hd}},
  props(g,p){const back=-.86;const t=V(0,Math.cos(back),Math.sin(back)),b=V(0,.40,-.18);
   const bk=b.clone().addScaledVector(t,.34).add(V(0,Math.sin(back)*.15,-Math.cos(back)*.15));box(g,bk.toArray(),[.42,.78,.07],back,PAD);
   box(g,[0,.255,-.10],[.40,.07,.34],-.35,PAD);
   const pl=p.an.clone().addScaledVector(p.d,.078).addScaledVector(p.n,.05);pl.x=0;box(g,pl.toArray(),[.62,.035,.46],-Math.PI*.75,HOT);
   for(const x of[-.36,.36]){const a=V(x,.10,-.17),e=a.clone().addScaledVector(p.d,1.42);rod(g,a,e,.022,FR);rod(g,V(x,.02,e.z),e,.022,FR);rod(g,V(x,.02,-.75),V(x,.02,e.z),.022,FR);rod(g,V(x,.02,-.75),V(x,.50,-.62),.02,FR);
    const c=pl.clone().setX(x);rod(g,c,V(Math.sign(x)*.30,c.y,c.z),.02,STEEL);const w=c.clone().addScaledVector(p.d,.20);rod(g,c,w,.02,STEEL);rod(g,w,w.clone().add(V(Math.sign(x)*.09,0,0)),.13,PAD)}
   for(const x of[-1,1]){const h=V(p.hd.x*x,p.hd.y,p.hd.z);rod(g,h.clone().add(V(0,-.05,-.035)),h.clone().add(V(0,.05,.035)),.015,STEEL);rod(g,h.clone().add(V(0,-.05,-.035)),V(x*.36,.29,h.z+.12),.012,STEEL)}
   rod(g,V(-.36,.50,-.62),V(.36,.50,-.62),.02,FR)}}
};
