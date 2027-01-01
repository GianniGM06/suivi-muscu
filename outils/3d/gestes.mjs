import {Mannequin as M,elastique,v,V,Q,S,va,rad,lisse,mat,THREE,reposQ} from './moteur.mjs';
const seul=new Set(process.argv.slice(2));const F={};
const DEBOUT='freehand-jump-squat',COTE=[[2.2,1.4,3.2],[0,.95,0]],FACE=[[1.1,1.3,3.6],[0,.95,0]],PROFIL=[[3.5,1.3,1.1],[0,.9,0]];
const LR=['l','r'],sg=s=>s==='l'?1:-1;
const pieds=m=>Object.fromEntries(LR.map(s=>[s,{p:m.p('foot_'+s),q:m.q('foot_'+s)}]));

F['pullover-elastique']=()=>elastique('pullover-elastique','straight-arm-pulldown');
F['face-pull-elastique']=()=>elastique('face-pull-elastique','face-pull');
F['pallof-elastique']=()=>elastique('pallof-elastique','pallof-press');
F['pull-through-elastique']=()=>elastique('pull-through-elastique','pull-through',.5);
F['kickback-elastique']=()=>elastique('kickback-elastique','one-legged-cable-kickback',1.1);

const sansHalteres=(n,b)=>async()=>{const m=await M.de(b);m.sans('Dumbbell');await m.ecrit(n,{image:u=>m.pose(u*m.duree)})};
F['mollets-marche']=sansHalteres('mollets-marche','standing-dumbbell-calf-raise');
F['bulgare-poids-du-corps']=sansHalteres('bulgare-poids-du-corps','split-squat-with-dumbbells');
F['sautillements']=async()=>{const m=await M.de('rope-jumping');m.sans('Grip','Rope');await m.ecrit('sautillements',{image:u=>m.pose(u*m.duree),muscles:[['calves']]})};

for(const [n,h] of [['mollets-une-jambe',0],['mollets-une-jambe-haltere',1]])F[n]=async()=>{const m=await M.de('standing-dumbbell-calf-raise');if(!h)m.sans('Dumbbell');else m.sans('Dumbbell_L');
  await m.ecrit(n,{image:u=>{m.pose(u*m.duree);const f=pieds(m);m.deplace(v(-.07,0,0));m.jambe('r',f.r.p,v(0,0,1),f.r.q);m.jambe('l',m.p('thigh_l').add(v(.01,-.66,-.3)),v(0,0,1));m.tourne('foot_l',v(1,0,0),45);if(h)m.suit('Dumbbell_R','hand_r')},muscles:[['calves',1,'right']],camera:COTE})};

F['split-squat-sol']=async()=>{const m=await M.de('dumbbell-rear-lunge');m.pose(m.duree*.5);const f=pieds(m);
  await m.ecrit('split-squat-sol',{duree:3.6,image:u=>{m.pose(m.duree*.5);const h=(1-va(u))*.27;m.deplace(v(0,h,0));for(const s of LR)m.jambe(s,f[s].p,v(0,0,1),f[s].q);for(const s of ['L','R'])m.suit('Dumbbell_'+s,'hand_'+s.toLowerCase())}})};

F['developpe-assis-neutre']=async()=>{const m=await M.de('seated-dumbbell-press');
  await m.ecrit('developpe-assis-neutre',{image:u=>{m.pose(u*m.duree);for(const s of LR){const w=m.p('hand_'+s),sh=m.p('upperarm_'+s);const k=sg(s);const c=v(sh.x+k*(Math.abs(w.x-sh.x)*.45),w.y,w.z+.1);m.bras(s,c,v(k*.45,-.5,.75));m.main(s,v(0,1,.05),v(-k,0,0));m.suit('Dumbbell_'+s.toUpperCase(),'hand_'+s)}}})};

const scap=(m,s,deg=38)=>{const sh=m.p('upperarm_'+s),d=m.p('hand_'+s).sub(sh).normalize();const k=S(.1,.9,1+d.y)*sg(s);m.tourne('upperarm_'+s,v(0,1,0),-deg*k)};
F['scaption']=async()=>{const m=await M.de('dumbbell-scaption');await m.ecrit('scaption',{image:u=>{m.pose(u*m.duree);for(const s of LR){scap(m,s);m.suit('Dumbbell_'+s.toUpperCase(),'hand_'+s)}}})};
F['scaption-elastique']=async()=>{const m=await M.de('lateral-raise-with-bands');m.sans('Band','Strap','Handle');const b=LR.map(s=>m.tige('Elastique_'+s,.007));
  await m.ecrit('scaption-elastique',{image:u=>{m.pose(u*m.duree);LR.forEach((s,i)=>{scap(m,s);const f=m.p('ball_'+s);f.y=.02;m.tend(b[i],f,m.prise(s))})}})};

F['farmer-hold']=async()=>{const m=await M.de('hammer-curls');await m.ecrit('farmer-hold',{duree:3,image:u=>{m.pose(0);const k=Math.sin(u*2*Math.PI);m.tourne('spine_03',v(1,0,0),-1.2*k);for(const s of LR){m.tourne('clavicle_'+s,v(0,0,1),1.2*k*sg(s));m.suit('Dumbbell_'+s.toUpperCase(),'hand_'+s)}},muscles:[['forearms'],['traps',.55]],camera:COTE})};
F['pince-disque']=async()=>{const m=await M.de(DEBOUT);const d=LR.map(s=>m.ajoute('Disque_'+s,new THREE.CylinderGeometry(.17,.17,.035,40).rotateZ(Math.PI/2),mat.noir));
  await m.ecrit('pince-disque',{duree:3,image:u=>{m.pose(0);const k=Math.sin(u*2*Math.PI);m.tourne('spine_03',v(1,0,0),-1.2*k);LR.forEach((s,i)=>{const sh=m.p('upperarm_'+s);m.bras(s,v(sh.x+sg(s)*.12,sh.y-.52,sh.z+.03),v(sg(s)*.3,0,-1));m.main(s,v(0,-1,0),v(-sg(s),0,0));m.poing(s,.18);d[i].position.copy(m.prise(s)).add(v(sg(s)*-.005,-.17,0))})},muscles:[['forearms']],camera:COTE})};

F['doigts-elastique']=async()=>{const m=await M.de(DEBOUT);const f=['thumb','index','middle','ring','pinky'];const b=f.map((_,i)=>m.tige('Elastique_'+i,.0035));
  const bout=x=>{const a=m.p(x+'_03_r'),c=m.p(x+'_02_r');return a.clone().addScaledVector(a.clone().sub(c).normalize(),.012)};
  await m.ecrit('doigts-elastique',{duree:2.6,image:u=>{m.pose(0);const k=va(u);m.bras('r',v(-.12,1.12,.38),v(-.6,-1,-.2));m.main('r',v(.15,.75,.65),v(.9,-.1,-.1));m.poing('r',.72*(1-k));
    if(k>0){const n=m.paume('r');['index','middle','ring','pinky'].forEach((x,i)=>m.tourne(x+'_01_r',n,(i-1.3)*-13*k));m.tourne('thumb_01_r',m.p('middle_01_r').sub(m.p('hand_r')).normalize(),0)}
    const P=f.map(bout);P.forEach((p,i)=>m.tend(b[i],p,P[(i+1)%5]))},muscles:[['forearms',1,'right']],camera:[[1.2,1.9,1.9],[-.12,1.2,.45]],cadre:[[-.24,1.03,.33],[0,1.27,.53]]})};

const unPied=(m,lever)=>{const f=pieds(m);m.deplace(v(f.r.p.x+.015-m.p('pelvis').x,0,0));m.jambe('r',f.r.p,v(0,0,1),f.r.q);};
F['equilibre']=async()=>{const m=await M.de(DEBOUT);await m.ecrit('equilibre',{duree:4,image:u=>{m.pose(0);unPied(m);const w=2*Math.PI*u,k=Math.sin(w),j=Math.sin(2*w);const c=m.p('thigh_l');m.jambe('l',c.clone().add(v(.02,-.36+.01*k,.06)),v(0,0,1));m.tourne('foot_l',v(1,0,0),20);
   m.tourne('spine_01',v(0,0,1),1.5*k);m.tourne('pelvis',v(0,0,1),0);for(const s of LR)m.tourne('upperarm_'+s,v(0,0,1),sg(s)*(24+4*k*sg(s)+2*j))},muscles:[['calves',1,'right'],['abductors',.7,'right'],['glutes',.5,'right']],camera:FACE})};
F['balanciers']=async()=>{const m=await M.de(DEBOUT);await m.ecrit('balanciers',{duree:2.2,image:u=>{m.pose(0);unPied(m);const k=Math.sin(2*Math.PI*u);const ang=8+34*k;m.tourne('thigh_l',v(1,0,0),-ang);m.tourne('calf_l',v(1,0,0),12+8*-k);m.tourne('spine_01',v(1,0,0),2*k);for(const s of LR){m.tourne('upperarm_'+s,v(0,0,1),sg(s)*16);m.tourne('upperarm_'+s,v(1,0,0),sg(s)*12*k)}},muscles:[['glutes',.7,'left'],['hamstrings',.6,'left'],['quads',.5,'left']],camera:PROFIL})};
F['cercles-epaules']=async()=>{const m=await M.de(DEBOUT);await m.ecrit('cercles-epaules',{duree:2.4,net:true,image:u=>{m.pose(0);const w=2*Math.PI*u;for(const s of LR){m.tourne('clavicle_'+s,v(0,0,1),sg(s)*(4+4*Math.cos(w)));m.tourne('clavicle_'+s,v(0,1,0),-sg(s)*6*Math.sin(w));
   const d=v(sg(s),.05+.35*Math.cos(w),.35*Math.sin(w));m.vise('upperarm_'+s,'lowerarm_'+s,d);m.vise('lowerarm_'+s,'hand_'+s,d)}},muscles:[['shoulders'],['traps',.5]],camera:FACE})};

F['dislocations-elastique']=async()=>{const m=await M.de('hammer-curls');m.sans('*');const b=m.tige('Elastique');
  await m.ecrit('dislocations-elastique',{duree:4.6,net:true,image:u=>{m.pose(0);const k=va(u),th=rad(35+285*k);const lat=.45+.45*Math.sin(Math.PI*Math.min(1,Math.max(0,(k-.15)/.85)));
   m.tourne('spine_02',v(1,0,0),-4*k);for(const s of LR){const d=v(sg(s)*lat,-Math.cos(th),Math.sin(th)*.95).normalize();if(d.y>.3)m.tourne('clavicle_'+s,v(0,0,1),sg(s)*14*d.y);
    m.vise('upperarm_'+s,'lowerarm_'+s,d);m.vise('lowerarm_'+s,'hand_'+s,d);m.vise('hand_'+s,'middle_01_'+s,d)}
   m.tend(b,m.prise('l'),m.prise('r'))},muscles:[['shoulders'],['chest',.5],['upper-back',.4]],camera:[[2.8,1.6,2.4],[0,1.2,0]]})};

F['tirage-scapulaire']=async()=>{const m=await M.de('wide-grip-lat-pulldown');const bar=m.equip.getObjectByName('Bar'),c=m.equip.getObjectByName('Cable'),w=m.equip.getObjectByName('WeightStack');
  c.geometry.computeBoundingBox();const bb=c.geometry.boundingBox,h=bb.max.x-bb.min.x;
  await m.ecrit('tirage-scapulaire',{duree:3.4,image:u=>{m.pose(0);const k=va(u),y0=m.p('hand_l').y;for(const s of LR){const q=['upperarm_','lowerarm_','hand_'].map(x=>m.q(x+s));m.tourne('clavicle_'+s,v(0,0,1),sg(s)*(6-26*k));['upperarm_','lowerarm_','hand_'].forEach((x,i)=>m.setQ(x+s,q[i]))}
    m.tourne('spine_03',v(1,0,0),0);const d=m.p('hand_l').y-y0;bar.position.y+=d;w.position.y-=d;c.position.y+=d/2;c.scale.x+=-d/h},muscles:[['upper-back'],['traps',.8]]})};

const marche=async(nom,bande)=>{const m=await M.de('bodyweight-squat');const bs=bande?[0,1,2,3,4,5].map(i=>m.tige('Elastique_'+i,.011)):[];const T=bande?4.8:3.6,pas=bande?.34:.48,n=2;m.pose(0);const f0=pieds(m);
  // positions des pieds : deux pas d'un côté, arrêt net, deux pas de l'autre
  const av=(u,dir)=>{const e=(a,b)=>S(a,b,u);return dir};
  await m.ecrit(nom,{duree:T,image:u=>{m.pose(m.duree*(bande?.28:.3));const x=(r)=>{let tot=0;const d=.5/(n+.5);for(let i=0;i<n;i++)tot+=S(i*d+(r?.5*d:0),i*d+(r?d:.5*d),u>.5?u-.5:u);return tot*pas};
    const a=x(0),b=x(1);let l,r;if(u<=.5){l=a;r=b}else{r=n*pas-a;l=n*pas-b}const c=-n*pas/2,ec=.17;const X={l:c+l+ec,r:c+r-ec};const L=(r0,t)=>Math.sin(Math.PI*((r0/pas)%1))*.05;
    const P={l:v(X.l,f0.l.p.y+L(l),f0.l.p.z),r:v(X.r,f0.r.p.y+L(r),f0.r.p.z)};const b0=m.p('pelvis');m.bassin(v((X.l+X.r)/2,b0.y-(bande?.09:.16),b0.z-.03));for(const s of LR)m.jambe(s,P[s],v(sg(s)*.25,0,1),f0[s].q);
    for(const s of LR)m.bras(s,m.p('upperarm_'+s).add(v(-sg(s)*.1,-.22,.34)),v(sg(s)*.5,-1,-.2));
    if(bande)m.boucle(bs);
   },muscles:bande?[['abductors'],['glutes',.9]]:[['abductors'],['quads',.7],['calves',.6]],camera:FACE})};
F['pas-chasses']=()=>marche('pas-chasses',false);F['pas-lateraux-elastique']=()=>marche('pas-lateraux-elastique',true);

F['hip-thrust-elastique']=async()=>{const m=await M.de('bodyweight-hip-thrust');const b=['l','r','c'].map(s=>m.tige('Elastique_'+s,.014));
  await m.ecrit('hip-thrust-elastique',{image:u=>{m.pose(u*m.duree);const p=m.p('pelvis');const av=new V().crossVectors(v(1,0,0),m.p('spine_01').sub(p)).normalize();const t=s=>m.p('thigh_'+s).addScaledVector(av,.165).add(v(sg(s)*.08,0,0));const L=t('l'),R=t('r');m.tend(b[0],v(.42,.01,p.z),L);m.tend(b[1],v(-.42,.01,p.z),R);m.tend(b[2],L,R)}})};
F['rdl-elastique']=async()=>{const m=await M.de('dumbbell-romanian-deadlift');m.sans('Dumbbell');const b=LR.map(s=>m.tige('Elastique_'+s,.008));
  await m.ecrit('rdl-elastique',{image:u=>{m.pose(u*m.duree);LR.forEach((s,i)=>{const f=m.p('ball_'+s);f.y=.015;f.z-=.04;m.tend(b[i],f,m.prise(s))})}})};

F['rowing-elastique']=async()=>{const m=await M.de('hammer-curls');m.sans('*');m.poteau(0,1.35,1.5);const b=LR.map(s=>m.tige('Elastique_'+s,.007));
  await m.ecrit('rowing-elastique',{duree:3.4,image:u=>{m.pose(0);const k=va(u);m.tourne('spine_01',v(1,0,0),4-5*k);LR.forEach((s,i)=>{m.tourne('clavicle_'+s,v(0,1,0),sg(s)*(-10+24*k));const g=sg(s);m.bras(s,v(g*(.16+.06*k),1.16-.04*k,.5-.42*k),v(g*.25,-.9+.3*k,-.5*k-.1));m.main(s,v(-g*.05,0,1),v(-g,0,0));m.tend(b[i],v(0,1.15,1.35),m.prise(s))})},muscles:[['upper-back'],['biceps',.5],['shoulders',.35]],camera:[[3,1.7,-1.4],[0,1,.5]]})};

F['tirage-elastique']=async()=>{const m=await M.de('kneeling-single-arm-high-pulley-row');m.sans('Cable','Handle','Strap','WeightStack','Station','Grip');m.tapis(.6,1,0,-.1);m.poteau(0,.75,2.15);const b=LR.map(s=>m.tige('Elastique_'+s,.009));
  await m.ecrit('tirage-elastique',{duree:3.6,image:u=>{m.pose(0);const k=va(u);LR.forEach((s,i)=>{const g=sg(s),sh=m.p('upperarm_'+s);m.tourne('clavicle_'+s,v(0,0,1),g*(10-16*k));const h=m.p('upperarm_'+s);
     const A=v(g*.05,.46,.26),B=v(g*.12,-.02,.27);m.bras(s,h.clone().add(A.lerp(B,k)),v(g*.5,-1,.1-.5*k));m.main(s,v(0,.9,.35).lerp(v(0,.85,.5),k),v(-g,0,0));m.poing(s,.8);const e=m.p('lowerarm_'+s).lerp(m.p('hand_'+s),.72);m.tend(b[i],v(0,2.05,.72),e)})},muscles:[['upper-back'],['biceps',.35]],camera:[[2.6,1.7,-2.3],[0,.9,.2]]})};

F['goblet-haltere']=async()=>{const m=await M.de('goblet-squat');const k=m.equip.getObjectByName('Kettlebell');const g=new THREE.Group();m.sans('Kettlebell');const o=m.ajoute('Haltere',new THREE.CylinderGeometry(.016,.016,.2,16),mat.metal);for(const y of [-.1,.1]){const t=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.085,6),mat.noir);t.name='T'+(y>0?1:2);t.position.y=y;o.add(t)}
  await m.ecrit('goblet-haltere',{image:u=>{m.pose(u*m.duree);const a=m.prise('l').lerp(m.prise('r'),.5);o.position.copy(a).add(v(0,-.03,.02))}})};

F['rowing-barre-large']=async()=>{const m=await M.de('seated-cable-rows');const h=m.equip.getObjectByName('Handle');m.sans('Handle');const o=m.ajoute('Barre',new THREE.CylinderGeometry(.014,.014,.95,16).rotateZ(Math.PI/2),mat.metal);
  await m.ecrit('rowing-barre-large',{image:u=>{m.pose(u*m.duree);const p=m.prise('l').lerp(m.prise('r'),.5);const k=lisse((.55-(p.z-m.p('spine_03').z))/.35);for(const s of LR){const g=sg(s);m.bras(s,v(g*.34,p.y+.05*k+.02,p.z-.1+.02),v(g*1,-.15,-.3));m.main(s,v(g*.02,-.15,1),v(0,-1,-.1));m.poing(s,1)}const q=m.prise('l').lerp(m.prise('r'),.5);o.position.copy(q)},muscles:[['upper-back'],['shoulders',.5],['traps',.6],['biceps',.35]]})};
F['low-row-large']=async()=>{const m=await M.de('leverage-iso-row');const E={l:m.equip.getObjectByName('MachineArm_L'),r:m.equip.getObjectByName('MachineArm_R')};const D=.13;const x0={l:E.l.position.x,r:E.r.position.x};
  await m.ecrit('low-row-large',{image:u=>{m.pose(u*m.duree);for(const s of LR){const g=sg(s);E[s].position.x=x0[s]+g*D;const q=m.q('hand_'+s),w=m.p('hand_'+s).add(v(g*D,0,0));m.bras(s,w,v(g*1,-.25,-.35));m.setQ('hand_'+s,q)}},muscles:[['upper-back'],['shoulders',.5],['traps',.6],['biceps',.35]]})};
F['planche-laterale-genoux']=async()=>{const m=await M.de('side-bridge');await m.ecrit('planche-laterale-genoux',{image:u=>{m.pose(u*m.duree);const E=m.p('lowerarm_l'),Q0=m.q('lowerarm_l'),K=m.p('calf_l');const a=Math.asin(Math.max(0,(K.y-.065)/(E.x-K.x)));
  const r=new Q().setFromAxisAngle(v(0,0,1),a),w=m.p('pelvis').sub(E).applyQuaternion(r).add(E);m.setQ('pelvis',r.clone().multiply(m.q('pelvis')));m.bassin(w);m.vise('upperarm_l','lowerarm_l',E.clone().sub(m.p('upperarm_l')));const d=E.sub(m.p('lowerarm_l'));m.deplace(d);m.setQ('lowerarm_l',Q0);
  for(const s of LR)m.vise('calf_'+s,'foot_'+s,v(-.14,s==='l'?-.02:-.06,-1));for(const s of LR)m.vise('foot_'+s,'ball_'+s,v(-.3,0,-1))}})};
F['leg-curl-sol']=async()=>{const m=await M.de('lying-leg-curls');m.sans('*');m.tapis(.7,2,0,-.05);m.poteau(0,-1.75,.5);const b=LR.map(s=>m.tige('Elastique_'+s,.008));
  await m.ecrit('leg-curl-sol',{image:u=>{m.pose(u*m.duree);m.deplace(v(0,-.565,0));LR.forEach((s,i)=>{m.bras(s,v(sg(s)*.26,.04,.78),v(sg(s),0,-.1));m.main(s,v(-sg(s)*.3,0,1),v(0,-1,0));m.poing(s,.1);m.tend(b[i],v(0,.12,-1.75),m.p('foot_'+s).add(v(0,.03,0)))})},camera:[[2.6,1.3,1.5],[0,.2,-.4]]})};
F['abduction-sol']=async()=>{const m=await M.de(DEBOUT);m.tapis(1.95,.7);const bs=[0,1,2,3,4,5].map(i=>m.tige('Elastique_'+i,.011));
  await m.ecrit('abduction-sol',{duree:3.2,image:u=>{m.pose(0);const k=va(u),r=new Q().setFromAxisAngle(v(0,0,1),-Math.PI/2+.05);m.setQ('pelvis',r.multiply(m.q('pelvis')));m.bassin(v(-.02,.185,0));
    m.vise('thigh_l','calf_l',v(-1,-.1,.16));m.vise('calf_l','foot_l',v(-1,-.02,-.12));const a=rad(2+30*k);m.vise('thigh_r','calf_r',v(-Math.cos(a),Math.sin(a)-.05,.02));m.vise('calf_r','foot_r',v(-Math.cos(a),Math.sin(a)-.05,-.02));for(const s of LR){const c=m.p('foot_'+s).sub(m.p('calf_'+s)).normalize();m.vise('foot_'+s,'ball_'+s,v(0,0,1).addScaledVector(c,.35))}
    m.tourne('clavicle_l',v(0,0,1),14);m.vise('upperarm_l','lowerarm_l',v(1,-.02,.22));m.vise('lowerarm_l','hand_l',v(1,.0,.05));m.vise('hand_l','middle_01_l',v(1,0,0));m.tourne('neck_01',v(0,0,1),-6);
    m.bras('r',v(.22,.07,.36),v(.1,1,.4));m.main('r',v(.7,0,.5),v(0,-1,0));m.boucle(bs,.82,.066)},net:true,muscles:[['abductors',1,'right'],['glutes',.7,'right']],camera:[[-.5,1.5,3.4],[0,.25,0]]})};
F['chat-vache']=async()=>{const m=await M.de(DEBOUT);m.tapis(.7,1.5,0,-.05);let W;
  await m.ecrit('chat-vache',{duree:4,net:true,image:u=>{const k=Math.cos(2*Math.PI*u);const pose=k=>{m.pose(0);m.setQ('pelvis',new Q().setFromAxisAngle(v(1,0,0),rad(85-15*k)).multiply(m.q('pelvis')));m.bassin(v(0,.515+.012*k,-.25));const X=v(1,0,0);m.tourne('spine_01',X,1+8*k);m.tourne('spine_02',X,10*k);m.tourne('spine_03',X,9*k);m.tourne('neck_01',X,-8+24*k);m.tourne('head',X,-6+12*k)};
    if(!W){pose(0);W={};for(const s of LR)W[s]=v(sg(s)*.19,.065,m.p('upperarm_'+s).z+.01)}pose(k);
    for(const s of LR){const h=m.p('thigh_'+s);m.ik(['thigh_'+s,'calf_'+s,'foot_'+s],v(sg(s)*.11,.07,-.25-.44),v(0,-1,1));m.vise('foot_'+s,'ball_'+s,v(0,-.3,-1));m.bras(s,W[s],v(sg(s)*.3,0,-1));m.main(s,v(-sg(s)*.05,0,1),v(0,-1,0));m.poing(s,.06)}},muscles:[['abs',.6],['lower-back',.9]],camera:[[3.2,1.2,1.2],[0,.4,.1]]})};
F['saut-elan']=async()=>{const w=await M.de('walking'),m=await M.de(DEBOUT);const T1=1.15,T2=.22,tj=.2*m.duree,T3=m.duree-tj,T=T1+T2+T3,D=1.75;
  const A=t=>{w.pose(t/T1*.75*w.duree);w.tourne('pelvis',v(1,0,0),7);w.deplace(v(0,-.03,-D*(1-t/T1)));return w.photo()};
  const B=t=>{m.pose(tj+t);return m.photo()};
  await m.ecrit('saut-elan',{duree:T,image:u=>{const t=u*T;if(t<T1){const a=A(t);m.pose(0);m.melange(a,a,0)}else if(t<T1+T2){const k=(t-T1)/T2,a=A(T1),b=B(0);m.melange(a,b,lisse(k));}else{m.pose(Math.min(m.duree-.001,tj+t-T1-T2))}},camera:[[3.3,1.4,1.6],[0,1,-.6]]})};
for(const [n,f] of Object.entries(F))if(!seul.size||seul.has(n))await f();
