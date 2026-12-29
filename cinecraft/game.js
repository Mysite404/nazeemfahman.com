"use strict";
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';'),money=n=>'RM '+Math.floor(n).toLocaleString();
if(!window.THREE){$('modal').textContent='Three.js could not load. Check your internet connection and reload.';throw new Error('no three')}

/* ===== AUTH & SAVE ===== */
let users={},user=null,S=null,ui='auth';
try{users=JSON.parse(localStorage.getItem('cc_users'))||{}}catch(e){}
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0};
function save(){if(!user)return;users['u_'+user].save=S;try{localStorage.setItem('cc_users',JSON.stringify(users))}catch(e){}}
function modal(html,name){ui=name;$('modal').innerHTML='<div class="card">'+html+'</div>';$('modal').classList.remove('h');document.exitPointerLock&&document.exitPointerLock();for(const k in keys)keys[k]=false}
function close(){ui=null;$('modal').classList.add('h');hud()}
function btn(id,fn){$(id).onclick=()=>{sfx('click');fn()}}
const keys={};
function authScreen(){
 modal('<h2>CineCraft Tycoon</h2><p>From YouTube to Hollywood. Saves stay in this browser, so use a password you don’t use anywhere else.</p><input id="un" placeholder="Username (3–16 letters or numbers)" maxlength="16"><input id="pw" type="password" placeholder="Password"><p>Character gender (new accounts)</p><button class="g on" id="male">♂ Male</button><button class="g" id="female">♀ Female</button><br><button id="li">Log in</button><button id="rg">Register</button><p id="err"></p>','auth');
 let G='male';for(const k of['male','female'])btn(k,()=>{G=k;$('male').classList.toggle('on',k=='male');$('female').classList.toggle('on',k=='female')});
 const go=reg=>{const n=$('un').value.trim(),p=$('pw').value,k='u_'+n,has=Object.prototype.hasOwnProperty.call(users,k),err=t=>$('err').textContent=t;
  if(!/^\w{3,16}$/.test(n)||p.length<3)return err('Enter a username of 3–16 characters and a password of at least 3.');
  if(reg){if(has)return err('That username is taken. Log in instead.');users[k]={pw:hash(n+p),save:{gender:G,cash:0,bank:0,tier:1,gear:false,raw:0,edit:0,videos:[]}}}
  else if(!has||users[k].pw!==hash(n+p))return err('Username or password is wrong.');
  user=n;S=users[k].save;migrate();S.gender=S.gender||'male';save();setPlayer(S.gender);['hud','obj','map'].forEach(i=>$(i).classList.remove('h'));close();toast('Walk to a green pad and press E to claim a studio plot.')};
 btn('li',()=>go(false));btn('rg',()=>go(true))}

/* ===== AUDIO ===== */
let ac;
const CC=Object.assign({sfx:true,sfxVol:1,music:false,musicVol:.5,preset:'Quality',dyn:true,shadows:true,fx:false},(()=>{try{return JSON.parse(localStorage.getItem('cc_settings'))||{}}catch(e){return{}}})());
function tone(f,d,t=0,type='square'){const o=ac.createOscillator(),g=ac.createGain(),s=ac.currentTime+t;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(.06*CC.sfxVol+.0001,s);g.gain.exponentialRampToValueAtTime(.001,s+d);o.connect(g);g.connect(ac.destination);o.start(s);o.stop(s+d)}
function sfx(n){if(!CC.sfx||!CC.sfxVol)return;try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume();
 if(n=='click')tone(500,.05);if(n=='shutter'){tone(1800,.03);tone(900,.05,.07)}
 if(n=='cash')[988,1319,1760].forEach((f,i)=>tone(f,.2,i*.08,'sine'));
 if(n=='fanfare')[523,659,784,1047,1047].forEach((f,i)=>tone(f,.3,i*.13,'triangle'))}catch(e){}}

/* ===== WORLD ===== */
const R=new THREE.WebGLRenderer({antialias:true});R.setPixelRatio(Math.min(devicePixelRatio,2));R.setSize(innerWidth,innerHeight);R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.15;R.outputEncoding=THREE.sRGBEncoding;document.body.prepend(R.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x8fc7e8);scene.fog=new THREE.Fog(0x8fc7e8,90,230);
const cam=new THREE.PerspectiveCamera(60,innerWidth/innerHeight,.08,1600);scene.add(cam);
const hemi=new THREE.HemisphereLight(0xbfe4ff,0x6fbf73,.7),sun=new THREE.DirectionalLight(0xfff0cc,1.2);scene.add(hemi,sun,sun.target);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0005;Object.assign(sun.shadow.camera,{left:-40,right:40,top:40,bottom:-40,far:200});
onresize=()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();R.setSize(innerWidth,innerHeight)};
const lin=c=>new THREE.Color(c).convertSRGBToLinear(),mats={},glows=[],mat=c=>{if(!mats[c]){const m=mats[c]=new THREE.MeshStandardMaterial({color:lin(c),roughness:.7});if([0xbfe4f5,0x9fd8f0,0xfffbe8,0xff4fa3,0x3ce0ff].includes(c)){m.emissive=lin(c==0xbfe4f5||c==0x9fd8f0?0xffc56b:c);glows.push(m)}}return mats[c]};
function tex(draw,rep=1,n=256){const c=document.createElement('canvas');c.width=c.height=n;draw(c.getContext('2d'),n);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep,rep);return t}
function mesh(geo,c,x,y,z,p=scene){const m=new THREE.Mesh(geo,typeof c=='number'?mat(c):c);m.position.set(x,y,z);p.add(m);if(typeof c=='number'||c.isMeshStandardMaterial)m.castShadow=m.receiveShadow=true;return m}
const box=(w,h,d,c,x,y,z,p)=>mesh(new THREE.BoxGeometry(w,h,d),c,x,y,z,p),cyl=(a,b,h,c,x,y,z,p,n=8)=>mesh(new THREE.CylinderGeometry(a,b,h,n),c,x,y,z,p);
function label(text,x,y,z,p=scene,w=7){const c=document.createElement('canvas');c.width=512;c.height=96;const g=c.getContext('2d');g.fillStyle='#17213ad0';g.fillRect(0,0,512,96);g.fillStyle='#f6f1e4';g.font='bold 40px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(text,256,48,490);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c)}));s.material.map.encoding=THREE.sRGBEncoding;s.scale.set(w,w*.1875,1);s.position.set(x,y,z);p.add(s);return s}
const walls=[];let baseWalls=[];
const rect=(x,z,w,d,h=4,y0=-99)=>({x1:x-w/2,x2:x+w/2,z1:z-d/2,z2:z+d/2,h,y0});
const sm=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)},lakeE=(x,z)=>Math.hypot((x+215)/14,(z+45)/75);
function terrain(x,z){const city=Math.hypot(Math.max(0,Math.abs(x)-150),Math.max(0,Math.abs(z)-135)),deal=Math.hypot(Math.max(0,150-x,x-270),Math.max(0,Math.abs(z)-95)),e=lakeE(x,z);
 if(e<1.35)return-3*sm((1.35-e)/.35);
 const hill=9+7*Math.sin(x*.031)*Math.cos(z*.027)+4*Math.sin(x*.071+z*.053)+30*Math.exp(-((x+60)**2+(z+270)**2)/6000);
 return Math.max(0,hill)*sm(Math.min(city,deal)/45)*sm((Math.hypot((x+215)/45,(z+45)/95)-1)/.5)}
function getTerrainHeight(x,z){const y=terrain(x,z);return Math.abs(z+45)<3&&Math.abs(x+215)<20?Math.max(y,3.2*Math.cos((x+215)/20*1.5708)):y}
const TRAIL=[[-20,-170],[-62,-195],[-35,-222],[-78,-245],[-60,-270]];
const trail=(x,z)=>TRAIL.slice(1).some(([bx,bz],i)=>{const[ax,az]=TRAIL[i],dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));return Math.hypot(x-ax-dx*t,z-az-dz*t)<4});
{const g=new THREE.PlaneGeometry(800,800,160,160);g.rotateX(-Math.PI/2);const a=g.attributes.position,col=[],c=new THREE.Color();
 for(let i=0;i<a.count;i++){const x=a.getX(i),z=a.getZ(i),y=terrain(x,z);a.setY(i,y-.02);c.copy(lin(trail(x,z)?0x8a6239:y<-.5?0x3d5a45:[0x5cbf7c,0x55b56a,0x6cc474][(i*7)%3]));col.push(c.r,c.g,c.b)}
 g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));m.receiveShadow=true;scene.add(m)}
const road=ns=>{const t=tex((g,n)=>{if(ns){g.translate(n,0);g.rotate(Math.PI/2)}g.fillStyle='#2c2e33';g.fillRect(0,0,n,n);for(let i=0;i<9000;i++){g.fillStyle=['#1d1f23','#3b3e44','#55585e','#24262a'][i%4];g.fillRect(Math.random()*n,Math.random()*n,2,2)}g.fillStyle='#0003';for(const y of[.18,.34,.62,.78])g.fillRect(0,y*n,n,n*.05);g.fillStyle='#eee';g.fillRect(0,n*.04,n,4);g.fillRect(0,n*.95,n,4);g.fillStyle='#f2c94c';g.fillRect(0,n/2-3,n*.55,6)},1,512);t.repeat.set(ns?1:32,ns?32:1);return new THREE.MeshStandardMaterial({map:t,roughness:.88})};
const ew=road(0),nsr=road(1),lampM=new THREE.MeshStandardMaterial({color:0xfff2c8,emissive:0xffb85c});glows.push(lampM);
for(const v of[-30,30])box(260,.04,8,ew,0,.02,v);for(const v of[-35,35])box(8,.04,260,nsr,v,.05,0);
for(let i=-100;i<=100;i+=25){if(Math.abs(Math.abs(i)-35)<8)continue;for(const v of[-30,30]){cyl(.08,.12,5,0x454a52,i,2.5,v+4.8);box(.5,.2,.8,lampM,i,5,v+4.5)}}
const cols=[0xffb4a2,0xa9c1ff,0xffe29a,0xa8e6cf,0xe2b6f0];
[[-70,-14],[-55,12],[-80,14],[70,-14],[55,12],[82,14],[-70,-100],[0,-100],[70,-100],[-70,100],[0,100],[70,100],[-112,-45],[112,45],[112,-45],[-112,45]].forEach(([x,z],i)=>{const h=6+i*7%11;box(11,h,10,cols[i%5],x,h/2,z);box(12,.6,11,0x44495a,x,h,z);for(let y=2;y<h-1;y+=3)box(11.2,1,10.2,0xbfe4f5,x,y,z);walls.push(rect(x,z,11.2,10.2,h))});
for(let i=0;i<46;i++){let x=(i%2?-1:1)*(6+i*5%23),z=(i*17%45)-22;if(i>29){x=-120+i*67%240;z=i%2?122:-122}if(Math.hypot(x,z)<9)continue;cyl(.3,.4,2,0x7a5230,x,1,z);[[0,3,0,1.7],[.8,3.8,.3,1.2],[-.7,3.9,-.2,1.2],[0,4.7,0,1.1]].forEach(([a,b,c,r],j)=>mesh(new THREE.SphereGeometry(r,16,12),[0x3fae78,0x66cc8a,0x8fdc8c,0xffb7cf][i%7?j%3:3],x+a,b,z+c));walls.push(rect(x,z,.8,.8,5))}
cyl(3,3.3,.8,0xbbbbbb,0,.4,0,scene,12);cyl(2.6,2.6,.1,0x49a9e0,0,.82,0,scene,12);cyl(.3,.5,3,0xbbbbbb,0,1.5,0);walls.push(rect(0,0,5.6,5.6,1));
const zones=[{n:'Park Fountain',x:0,z:9,b:1.2},{n:'Sunset Hill',x:-100,z:0,b:1.4},{n:'Neon Plaza',x:100,z:0,b:1.3}];
for(const q of zones){const r=mesh(new THREE.TorusGeometry(4,.2,6,32),0xf2b63d,q.x,.2,q.z);r.rotation.x=Math.PI/2;label('🎬 '+q.n,q.x,6,q.z)}
for(let i=0;i<8;i++){box(1,3+i%3,1,i%2?0xff4fa3:0x3ce0ff,94+i*2,2,-7)}
cyl(2,7,5,0x9a8458,-112,2.5,0);mesh(new THREE.SphereGeometry(4,8,6),0xff8a3d,-124,9,0);walls.push(rect(-112,0,11,11,5));
const plots=[[-70,-60],[0,-60],[70,-60],[-70,60],[0,60],[70,60]].map(([x,z],i)=>{const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);box(30,.1,30,0x9c9283,0,.05,0,g);cyl(3,3,.2,new THREE.MeshBasicMaterial({color:0x35ff7a}),0,.2,0,g,20);label('CLAIM PLOT '+(i+1),0,4,0,g);return{x,z,g}});
let home=null,base=null,hired=null;
const beam=mesh(new THREE.CylinderGeometry(1,1,80,10,1,true),new THREE.MeshBasicMaterial({color:0xf2b63d,transparent:true,opacity:.3,depthWrite:false,side:2}),0,40,0);beam.visible=false;

/* ===== PLOT / BASE GENERATOR ===== */
const TIERS=[null,{n:'Starter YouTuber',g:'Phone + Tripod',m:1,c:0},{n:'Growing Creator',g:'DSLR + Ring Light',m:2.5,c:250},{n:'Indie Production',g:'Cinema Rig',m:6,c:1200},{n:'Commercial Studio',g:'High-End Cinema Cam',m:15,c:5000},{n:'Film Production Co.',g:'Hollywood Lot',m:40,c:20000}];
const ST={rack:[-4,-1,'Equipment Rack'],desk:[0,-4,'Editing PC'],atm:[4,-1,'ATM / Safe'],up:[4,3,'Upgrades']};
function world(lx,lz){const s=home.z<0?1:-1;return{x:home.x+lx*s,z:home.z+lz*s}}
function solid(lx,lz,w,d,h){const p=world(lx,lz);baseWalls.push(rect(p.x,p.z,w,d,h))}
const npcs=[],V=(x,y,z)=>new THREE.Vector3(x,y,z);
const std=(c,map)=>new THREE.MeshStandardMaterial({color:lin(c),map:map||null,roughness:.65,side:2,bumpMap:map||null,bumpScale:.012});
const weave=(base,plaid)=>tex((g,n)=>{g.fillStyle=base;g.fillRect(0,0,n,n);if(plaid)for(let i=0;i<n;i+=64){g.fillStyle='#8a4b1270';g.fillRect(i,0,24,n);g.fillRect(0,i,n,24);g.fillStyle='#fff3b060';g.fillRect(i+40,0,4,n);g.fillRect(0,i+40,n,4)}g.fillStyle='#00000014';for(let i=0;i<n;i+=4){g.fillRect(i,0,1,n);g.fillRect(0,i,n,1)}},2);
const lace=tex((g,n)=>{g.strokeStyle='#fff';g.lineWidth=18;for(let y=30;y<n;y+=55){g.beginPath();g.moveTo(40,y);g.lineTo(n-40,y+25);g.moveTo(n-40,y);g.lineTo(40,y+25);g.stroke()}});
function ball(r,m,x,y,z,p,sx=1,sy=1,sz=1){const o=mesh(new THREE.SphereGeometry(r,24,18),m,x,y,z,p);o.scale.set(sx,sy,sz);o.castShadow=true;return o}
function createCapsule(r,len,m){const g=new THREE.Group();mesh(new THREE.CylinderGeometry(r,r,len,24,1,true),m,0,0,0,g).castShadow=true;ball(r,m,0,len/2,0,g);ball(r,m,0,-len/2,0,g);return g}
function joint(p,x,y,z){const g=new THREE.Group();g.position.set(x,y,z);p.add(g);return g}
function limb(p,r,len,m){const c=createCapsule(r,len,m);c.position.y=-len/2;p.add(c);return c}
function lock(m,p,r,pts){const c=new THREE.CatmullRomCurve3(pts.map(a=>V(...a))),geo=new THREE.TubeGeometry(c,16,r,10),a=geo.attributes.position,v=V(0,0,0);for(let i=0;i<=16;i++){const q=c.getPointAt(i/16);for(let j=0;j<=10;j++){const k=i*11+j;v.fromBufferAttribute(a,k).sub(q).multiplyScalar(1-.85*Math.pow(i/16,2)).add(q);a.setXYZ(k,v.x,v.y,v.z)}}const j=joint(p,...pts[0]),o=mesh(geo,m,-pts[0][0],-pts[0][1],-pts[0][2],j);o.castShadow=true;ball(r,m,...pts[0],o);return j}
function person(parent,gender){const f=gender=='female',g=new THREE.Group();parent.add(g);g.springs=[];g.eyes=[];
 const sp=(o,k)=>g.springs.push({o,k,x:0,vx:0,z:0,vz:0,s:Math.random()*6});
 const skin=std(0xf4b795),hair=std(f?0xc25a2c:0xa8382c),top=std(0xffffff,weave(f?'#ffc21f':'#cdeef5')),plaid=std(0xffffff,weave('#d99a2b',1)),pants=std(f?0x2f5a63:0x2fa77a),sock=std(0x26343a),shoe=std(f?0xc92f3d:0x2b3a63),white=std(0xf7f5ee),dark=std(0x25201f);
 if(parent!==P){const r=a=>a[Math.random()*a.length|0];skin.color.copy(lin(r([0xf8cdb0,0xe3a983,0xc68a5e,0xa86b45,0x74462c])));hair.color.copy(lin(r([0x14110f,0x3b2416,0x6b3a1f,0xa8382c,0xd8b56a,0xb9bcc2,0x4a1525])));for(const m of[top,plaid]){m.map=null;m.color.copy(lin(r([0x2e6fbb,0xc0392b,0x2d8a5f,0xf1e3c6,0x6b4a9e,0x333a46,0xe58a2b,0xd96a8b])))}pants.color.copy(lin(r([0x2b3445,0x6e5a45,0x1d1d22,0x8a8f98,0x35524a])));g.scale.setScalar(.94+Math.random()*.1)}
 const pelvis=g.pelvis=joint(g,0,1.22,0),torso=g.torso=joint(pelvis,0,0,0),head=g.head=joint(torso,0,1,0);
 ball(.24,pants,0,0,0,pelvis,f?1.15:1,.8,.8);
 const prof=(f?[[.22,0],[.19,.2],[.25,.45],[.24,.56],[.09,.72]]:[[.23,0],[.23,.2],[.29,.5],[.25,.62],[.09,.72]]).map(a=>new THREE.Vector2(...a));
 mesh(new THREE.LatheGeometry(prof,32),top,0,0,0,torso).scale.z=.72;
 ball(.09,skin,0,.74,0,torso,1,1.6,1);
 ball(.3,skin,0,0,0,head,.95,1.05,.95);
 for(const x of[-1,1]){ball(.1,skin,x*.13,-.09,.18,head);ball(.07,skin,x*.29,-.02,0,head,.6,1,.8);
  const e=joint(head,x*.11,.02,.272);ball(.045,dark,0,0,0,e,1,1.25,.5);ball(.013,new THREE.MeshBasicMaterial({color:0xffffff}),.012,.02,.025,e);g.eyes.push(e);
  const b=createCapsule(.013,.08,hair);b.position.set(x*.115,.11,.278);b.rotation.z=Math.PI/2+x*.12;head.add(b)}
 ball(.04,skin,0,-.06,.3,head,.9,1,1.1);mesh(new THREE.TorusGeometry(.055,.01,8,16,Math.PI),std(0xa84a46),0,-.12,.268,head).rotation.z=Math.PI;
 const cap=mesh(new THREE.SphereGeometry(.318,32,20,0,7,0,1.45),hair,0,.035,-.02,head);cap.rotation.x=-.45;
 if(f){for(let i=0;i<9;i++){const a=Math.PI*(.42+i*.145),x=Math.sin(a),z=Math.cos(a);sp(lock(hair,head,.085,[[x*.24,.14,z*.24],[x*.36,-.1,z*.33],[x*.29,-.32,z*.27-.03],[x*.39,-.55,z*.3-.04]]),.7)}
  for(const x of[-1,1])sp(lock(hair,head,.07,[[.02*x,.3,.14],[x*.2,.22,.25],[x*.31,.02,.17],[x*.3,-.2,.13]]),.3)}
 else for(let i=0;i<7;i++){const x=-.2+i*.065;sp(lock(hair,head,.07,[[x,.26,-.04],[x+.05,.36,.14],[x+.11,.25,.29],[x+.16,.17,.28]]),.15)}
 if(!f){[[.45,1.25,-.5],[-1.7,1.25,-.5],[1.7,2.9,1]].forEach(([a,l,k])=>{const j=joint(torso,0,.62,0),m=mesh(new THREE.CylinderGeometry(.285,.33,.75,20,4,true,a,l),plaid,0,-.36,0,j);m.scale.z=.8;m.castShadow=true;sp(j,k*.6)});
  for(const x of[-1,1]){const c=createCapsule(.04,.14,plaid);c.position.set(x*.12,.67,.15);c.rotation.z=x*.9;torso.add(c);ball(.13,plaid,x*.24,.57,0,torso,1,.8,1.1)}}
 g.arms=[];g.legs=[];
 for(const x of[-1,1]){const u=joint(torso,x*.35,.56,0),e=joint(u,0,-.36,0),h=joint(e,0,-.33,0);limb(u,.09,.34,f?skin:plaid);limb(e,.068,.31,skin);ball(.085,skin,0,-.05,0,h,.8,1.2,.7);ball(.035,skin,-x*.06,-.02,.03,h);
  if(f)ball(.115,top,0,-.05,0,u,1,1.3,1);else mesh(new THREE.TorusGeometry(.085,.035,10,20),plaid,0,-.36,0,u).rotation.x=Math.PI/2;g.arms.push({u,e,h,x})}
 for(const x of[-1,1]){const h=joint(pelvis,x*.14,-.02,0),k=joint(h,0,-.54,0),ft=joint(k,0,-.54,0);limb(h,.12,.52,f?skin:pants);limb(k,f?.087:.095,.5,f?skin:pants);
  if(f)mesh(new THREE.CylinderGeometry(.14,.125,.4,24),pants,0,-.16,0,h);else mesh(new THREE.TorusGeometry(.095,.035,10,20),pants,0,-.43,0,k).rotation.x=Math.PI/2;
  mesh(new THREE.CylinderGeometry(.09,.085,.17,20),f?sock:white,0,-.48,0,k);
  ball(.13,shoe,0,-.04,.07,ft,1,.8,1.6);ball(.14,white,0,-.11,.07,ft,1.03,.32,1.6);if(f)ball(.11,shoe,0,.02,0,ft);
  const l=mesh(new THREE.PlaneGeometry(.11,.17),new THREE.MeshBasicMaterial({map:lace,transparent:true}),0,.07,.14,ft);l.rotation.x=-1.25;g.legs.push({h,k,ft})}
 g.air=0;g.ph=0;return g}
function animate(a,dt,t,speed,vy,grounded,turn,land,carry){
 const l=1-Math.exp(-14*dt),run=speed>12,move=speed>.5,air=!grounded;a.ph+=dt*(run?13:9)*(move?1:0);
 const to=(o,p,v)=>o[p]+=(v-o[p])*l,sn=Math.sin(a.ph),amp=move?(run?1:.6):0;
 a.legs.forEach((g,i)=>{const s=i?-sn:sn,c=(i?-1:1)*Math.cos(a.ph),bend=air?1.2:land>0?.8:move?Math.max(0,c)*(run?1.7:.9):0;
  to(g.h.rotation,'x',air?-.7+i*.4:land>0?-.45:s*amp);to(g.k.rotation,'x',bend);to(g.ft.rotation,'x',air?.3:0)});
 a.arms.forEach((g,i)=>{const hold=carry&&!i;to(g.u.rotation,'x',hold?-.5:air?-.5:(i?sn:-sn)*amp);to(g.u.rotation,'z',g.x*(air?1.5:.12+Math.sin(t*1.7)*.025));to(g.e.rotation,'x',hold?-1.1:run?-1.5:move?-.45:-.15)});
 to(a.torso.rotation,'x',run?.25:move?.06:0);to(a.pelvis.rotation,'z',sn*amp*.06);
 to(a.pelvis.position,'y',1.22-(land>0?.18:0)+(move&&!air?Math.abs(Math.cos(a.ph))*(run?.11:.05):0));
 a.torso.scale.z=1+Math.sin(t*2)*.018;const blink=t%3.7<.12?.1:1;a.eyes.forEach(e=>e.scale.y=blink);
 const wind=Math.sin(t*1.9)*.05+Math.sin(t*4.3)*.025,trail=Math.min(speed,17)*.04+Math.max(-.3,Math.min(.9,-vy*.09));
 for(const s of a.springs){const tx=(trail+wind+Math.sin(t*3+s.s)*.03)*s.k,tz=Math.max(-.5,Math.min(.5,turn*.06))+Math.sin(t*2.3+s.s)*.04;
  s.vx+=((tx-s.x)*90-s.vx*9)*dt;s.x+=s.vx*dt;s.vz+=((tz-s.z)*70-s.vz*8)*dt;s.z+=s.vz*dt;s.o.rotation.x=s.x;s.o.rotation.z=s.z}}
const X=(c,r=.5,m=0)=>X.c[c+'_'+r+m]||(X.c[c+'_'+r+m]=new THREE.MeshStandardMaterial({color:lin(c),roughness:r,metalness:m}));X.c={};
const BK=()=>X(0x17181a,.35,.8),CH=()=>X(0xc9ccd1,.25,.9),LED=()=>new THREE.MeshBasicMaterial({color:0xfff1d6});
function rbox(w,h,d,m,x,y,z,p,r=.04){r=Math.min(r,w/3,h/3,d/3);const q=new THREE.Shape(),a=w/2-r,c=h/2-r;q.moveTo(-a,-c);q.lineTo(a,-c);q.lineTo(a,c);q.lineTo(-a,c);const g=new THREE.ExtrudeGeometry(q,{depth:d-2*r,bevelSize:r,bevelThickness:r,bevelSegments:3});g.translate(0,0,r-d/2);return mesh(g,m,x,y,z,p)}
const zc=(a,b,l,m,x,y,z,p)=>{const o=cyl(a,b,l,m,x,y,z,p,24);o.rotation.x=Math.PI/2;return o};
function rod(a,b,r,m,p){const u=V(...a),v=V(...b),d=v.clone().sub(u),o=cyl(r,r,d.length(),m,0,0,0,p,10);o.position.copy(u).add(v).multiplyScalar(.5);o.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return o}
function tripod(p,x,z,h,s=.6){for(let i=0;i<3;i++){const a=i*2.094,e=[x+Math.sin(a)*s,.25,z+Math.cos(a)*s];rod([x,h*.45,z],e,.025,BK(),p);rod([x,.55,z],[(x+e[0])/2,h*.26,(z+e[2])/2],.012,BK(),p);ball(.04,X(0x0a0a0a,.9),...e,p)}rod([x,h*.4,z],[x,h,z],.03,BK(),p);cyl(.05,.05,.07,X(0xb08d3a,.3,.9),x,h*.62,z,p)}
function lens(g,r,l,z){zc(r,r,l,BK(),0,0,z+l/2,g);for(const k of[.3,.65])zc(r*1.12,r*1.12,l*.16,X(0x0c0c0c,.9),0,0,z+l*k,g);zc(r*1.02,r*1.02,.015,X(0xb3202a,.3,.5),0,0,z+l*.88,g);zc(r*1.25,r*1.05,.09,BK(),0,0,z+l+.03,g);ball(r*.85,X(0x0b1a44,.04,.9),0,0,z+l+.05,g,1,1,.3)}
function camModel(t,p){const g=new THREE.Group();p.add(g);
 if(t==1){rbox(.24,.46,.04,CH(),0,0,0,g,.015);rbox(.21,.42,.01,X(0x0a1020,.05,.6),0,0,-.026,g);for(const y of[.17,.09,.01])zc(.03,.03,.025,X(0x0b1a44,.05,.9),-.06,y,.03,g);rbox(.29,.06,.08,BK(),0,-.14,0,g);ball(.04,BK(),0,-.27,0,g);return g}
 const k=t==2?1:t==3?1.15:1.35,c=joint(g,0,0,0);c.scale.setScalar(k);rbox(.42,.3,t==2?.16:.46,X(0x202124,.55,.4),0,0,0,c,.05);
 if(t==2){rbox(.11,.32,.24,X(0x101010,.9),.22,0,.02,c);rbox(.15,.1,.15,BK(),0,.19,0,c);for(const x of[-.14,.14])cyl(.04,.04,.04,CH(),x,.17,0,c);lens(c,.11,.26,.08);const fur=createCapsule(.05,.18,X(0x555555,1));fur.position.set(0,.31,0);fur.rotation.x=1.57;c.add(fur)}
 else{lens(c,.12,t==3?.24:.44,.23);for(const x of[-.13,.13])rod([x,-.19,-.3],[x,-.19,.8],.018,X(0x111111,.3,.6),c);
  for(const x of[-.25,.25])for(const y of[-.17,.18])rod([x,y,-.23],[x,y,.23],.014,CH(),c);
  rod([-.14,.27,-.12],[-.14,.27,.16],.025,BK(),c);for(const z of[-.12,.16])rod([-.14,.15,z],[-.14,.27,z],.018,BK(),c);
  const mz=t==3?.62:.84;for(const[x,y,w,h]of[[0,.13,.4,.06],[0,-.13,.4,.06],[.18,0,.06,.24],[-.18,0,.06,.24]])rbox(w,h,.1,BK(),x,y,mz,c,.015);rbox(.42,.012,.2,BK(),0,.23,mz+.1,c).rotation.x=-.5;
  cyl(.07,.07,.04,CH(),-.2,-.06,.34,c,20).rotation.z=Math.PI/2;rbox(.07,.2,.1,X(0x6b3f22,.4),.31,-.04,.05,c,.03);
  rbox(.3,.32,.13,X(0x101113,.4,.5),0,0,-.31,c);ball(.015,new THREE.MeshBasicMaterial({color:0x35ff7a}),.1,.1,-.38,c);
  rbox(.26,.17,.03,BK(),.1,.38,-.05,c);mesh(new THREE.PlaneGeometry(.23,.14),new THREE.MeshBasicMaterial({map:screen}),.1,.38,-.067,c).rotation.y=Math.PI;
  if(t>3){for(const x of[-.08,.08])rod([x,.28,-.2],[x*1.8,.5,-.25],.008,BK(),c);rbox(.28,.3,.1,BK(),0,0,-.43,c)}}
 return g}
function stand(x,z,t,p){tripod(p,x,z,1.55);cyl(.09,.07,.1,BK(),x,1.57,z,p,20);camModel(t,p).position.set(x,1.8,z)}
function build(){
 if(base)scene.remove(base);baseWalls=[];npcs.length=0;const t=S.tier,size=[0,12,15,18,23,30][t],h=size/2;
 base=new THREE.Group();base.position.set(home.x,0,home.z);base.rotation.y=home.z<0?0:Math.PI;scene.add(base);const B=base;
 const F=box(size,.15,size,t>1?PBR.floor():0xb9a58a,0,.15,0,B);
 const wh=[0,0,3.2,5.5,6,5.5][t],wc=[0,0,0xd8c3e0,0xe8e2d2,0x8095a8,0xe9d9b0][t];
 if(wh)for(const[x,z,w,d]of[[0,-h,size,.4],[-h,0,.4,size],...(t>2?[[h,(1-h)/2,.4,h+1],[h,(h+6)/2,.4,h-6]]:[[h,0,.4,size]])]){box(w,wh,d,t>2?PBR.wall():wc,x,wh/2,z,B);solid(x,z,w,d,wh)}
 
 if(t==4)for(let x=-h;x<=h;x+=h/2)box(.3,.3,size,0x333a44,x,wh,0,B);
 stations(B,t);
 for(const k in ST){const[x,z,n]=ST[k];label(n,x,3.2,z,B,3);solid(x,z,k=='desk'?3:1,1,2)}
 if(t>1)ring(B);
 if(t==2){box(2.4,.6,3.4,0x5b7bd5,-5.5,.5,3,B);box(2,.3,.8,0xffffff,-5.5,.95,4.2,B);solid(-5.5,3,2.4,3.4,1)}
 if(t>=3)studio(B,t,h,wh);
 if(t>=4){for(const z of[6,7])box(8,.1,.12,0xcccccc,-1,.3,z,B);stand(-1,6.5,t,B);
}
 if(t==5){for(const x of[-11,11]){box(6,7,9,0xd8c8a8,x,3.6,-9,B);cyl(3,3,9,0x8a5a44,x,7,-9,B).rotation.x=Math.PI/2;label('Soundstage '+(x<0?'A':'B'),x,11,-9,B,5);solid(x,-9,6,9,9)}
  for(const x of[-8,8]){box(1,7,1,0xf2b63d,x,3.5,h,B);solid(x,h,1,1,7);stand(x*.8,9,5,B)}
  box(17,2,.5,0x17213a,0,7,h,B);label(user.toUpperCase()+' STUDIOS',0,7,h+1,B,16);box(3,.05,12,0xc0283c,0,.25,9,B)}
 office();
 studioFloor=t>1?F:null;probeT=.5;
}
function claim(p){home=p;for(const q of plots){if(q!==p)q.g.children.slice(1).forEach(c=>c.visible=false)}p.g.visible=false;build();beam.position.set(p.x,40,p.z);beam.visible=true;sfx('fanfare');toast('Plot claimed. Your studio is ready.')}

/* ===== PLAYER & CONTROLS ===== */
let drv=null,onDrive=null,recall=null;
const P=new THREE.Group();scene.add(P);P.position.set(0,0,18);let av=person(P,'male'),vy=0,grounded=true,land=0,zoom=6.5,cur=6.5,fp=false,day=.13,clock=0,vm=null,vmT=0;
function setPlayer(g){P.remove(av);av=person(P,g);held=null}
const setZoom=d=>zoom=Math.max(0,Math.min(7.5,zoom+d));addEventListener('wheel',e=>{if(!ui)setZoom(Math.sign(e.deltaY)*.9)});
function cycle(){day=day<.4?.48:day<.6?.75:.13}
let yaw=0,pitch=.4,drag=false,walk=0,held,heldT=0,mouse=false;
function hit(x,z){return walls.concat(baseWalls).filter(a=>x>a.x1-.5&&x<a.x2+.5&&z>a.z1-.5&&z<a.z2+.5&&P.position.y<a.h-.15&&P.position.y+1.8>a.y0)}
function move(dx,dz){const p=P.position,was=hit(p.x,p.z),ok=(x,z)=>hit(x,z).every(a=>was.includes(a));if(ok(p.x+dx,p.z))p.x=Math.max(-395,Math.min(395,p.x+dx));if(ok(p.x,p.z+dz))p.z=Math.max(-395,Math.min(395,p.z+dz))}
addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable)return;keys[e.code]=true; // MP PATCH

 if(e.code=='Space'){e.preventDefault();if(ui=='edit'&&!e.repeat)cut();else if(!ui&&!rec&&!drv&&grounded&&!e.repeat){vy=7.5;grounded=false}}
 if(!ui){if(e.key=='+'||e.key=='=')setZoom(-1);if(e.key=='-')setZoom(1);if(e.code=='KeyT')cycle()}
 if(e.repeat)return;if(e.code=='KeyE'&&!ui&&!rec&&near)near.go();
 if(e.code=='KeyP'&&!ui&&!rec&&user)pause();else if(e.code=='Escape'&&ui&&ui!='auth')close();
 if((e.code=='KeyQ'||e.code=='Escape')&&rec)stopRec()});
addEventListener('keyup',e=>keys[e.code]=false);
R.domElement.onmousedown=()=>{drag=true;mouse=true;if(!ui&&!rec){try{const r=R.domElement.requestPointerLock();r&&r.catch(()=>{})}catch(e){}}};
addEventListener('mouseup',()=>drag=mouse=false);
addEventListener('mousemove',e=>{if(!ui&&!rec&&(drag||document.pointerLockElement)){yaw-=e.movementX*.004;pitch=Math.max(fp?-1.3:.05,Math.min(fp?1.3:1.2,pitch+e.movementY*.003))}});

/* ===== GAMEPLAY LOOP ===== */
let near=null,rec=null,game=null,toastT=0,msg='';
function toast(t){msg=t;toastT=4}
function hud(){if(!S)return;const t=TIERS[S.tier];
 $('hud').innerHTML=`<span>🎬 <b>${esc(user)}</b></span><span>Cash <b>${money(S.cash)}</b></span><span>Bank <b>${money(S.bank)}</b></span><span>Tier ${S.tier}: <b>${S.gear?t.g:'no gear'}</b></span><span>Footage: <b>${S.raw?'Raw ready':S.edit?'Edited ready':'none'}</b></span><span id="clk"></span><button onclick="pause()">Menu (P)</button>`;
 const o=!home?'Claim a studio plot: stand on a green pad and press E.':!S.gear?'Pick up your gear at the Equipment Rack.':S.raw?'Edit your raw footage at the Editing PC.':S.edit?'Upload and monetize at the Editing PC.':S.bank>0?'Withdraw your earnings at the ATM.':S.level<30&&S.cash+S.bank>=lvCost(S.level+1)?'Buy your next tier at the Upgrades terminal.':'Film a video at any 🎬 zone (yellow ring).';
 $('obj').innerHTML='<b>Current objective</b><p>'+o+'</p>'}
function interact(){const p=P.position,d=(x,z)=>Math.hypot(p.x-x,p.z-z);
 if(home&&hrAt&&d(hrAt.x,hrAt.z)<2.4)return{t:'HR & Payroll Desk',go:hr};
 if(d(-50,-5)<3.5)return{t:'Masuk Kedai Kamera',go:()=>cameraShop()};
 const bs=STOPS.find(b=>d(b[1],b[2])<3.5);if(bs)return{t:'Pondok Bas: fast travel (RM 2)',go:busMenu};
 if(!home){const q=plots.find(q=>d(q.x,q.z)<3.5);return q&&{t:'Claim this plot',go:()=>claim(q)}}
 for(const k in ST){const w=world(ST[k][0],ST[k][1]);if(d(w.x,w.z)<2.3)return{
  rack:{t:S.gear?'Gear equipped: '+TIERS[S.tier].g:'Pick up '+TIERS[S.tier].g,go:()=>{S.gear=true;sfx('click');save();hud()}},
  desk:{t:'Use Editing PC',go:pc},
  atm:{t:`Withdraw ${money(S.bank)} from Base ATM`,go:()=>{if(!S.bank)return toast('Your bank balance is empty. Upload a video first.');S.cash+=S.bank;S.bank=0;sfx('cash');save();hud()}},
  up:{t:'Open Studio Upgrades',go:shop}}[k]}
 let q=zones.find(q=>d(q.x,q.z)<6);
 if(!q&&S.tier>=3){const w=world(-[0,0,0,9,11.5,15][S.tier]+3,3);if(d(w.x,w.z)<2.5)q={n:'Green Screen',b:1.5}}
 return q&&{t:'Set up tripod at '+q.n,go:()=>startRec(q)}}
function startRec(q){if(!S.gear)return toast('Pick up your gear at your base first.');if(S.raw||S.edit)return toast('Finish and upload your current video first.');
 const dir=new THREE.Vector3(Math.sin(P.rotation.y),0,Math.cos(P.rotation.y)),g=new THREE.Group();scene.add(g);stand(0,0,S.tier,g);g.position.copy(P.position).addScaledVector(dir,3);g.rotation.y=P.rotation.y+Math.PI;
 rec={q,g,p:0,dir};$('view').classList.remove('h');sfx('shutter')}
function stopRec(){scene.remove(rec.g);rec=null;$('view').classList.add('h')}
function result(){if(!S.cine)return{m:1,g:'-',html:''};const t=S.cine.reduce((a,x,i)=>a+x*[.25,.15,.2,.2,.2][i],0)+eff('director')*8+eff('writer')*5+(eff('dop')+eff('cam')+eff('audio')+eff('boom'))*2,g=t>=85?'S':t>=75?'A':t>=62?'B':t>=48?'C':'D';
 return{m:{S:2.7,A:2,B:1.2,C:.5,D:.25}[g],g,html:`<p><b>Cinematography grade ${g} (${t|0}/100)</b><br>`+['Rule of thirds','Lead room','Lighting','Clean frame & audio','Stability'].map((n,i)=>n+': '+S.cine[i]).join('<br>')+'</p>'}}
function pc(){
 if(S.raw&&eff('editor')){S.edit=Math.min(100,Math.round(40+eff('editor')*55));S.raw=0;save();hud();toast(team().editor[0].n+' finished the cut. Quality '+S.edit+'/100.')}
 if(S.raw){game={hits:[],x:0,v:1,z:.2+Math.random()*.5};modal('<h2>Cut the footage</h2><p>Press Space or Cut when the white line is in the green area. Make 5 cuts.</p><div id="bar"><div id="zone"></div><div id="mark"></div></div><p id="cn">Cuts: 0 / 5</p><button id="ct">Cut</button>','edit');$('zone').style.cssText=`left:${game.z*100}%;width:18%`;$('ct').onclick=cut}
 else if(S.edit){const a=['I Tried','The Truth About','24 Hours at','Secrets of','We Filmed'],b=['a Haunted Fountain','Sunset Hill','the Neon Plaza','Indie Filmmaking','a RM 1 Movie'],r=x=>x[Math.random()*5|0];
  modal(`<h2>Upload video</h2><p>Edit quality: ${S.edit}/100</p><input id="ti" maxlength="60" value="${r(a)} ${r(b)}"><button id="go">Upload & Monetize</button><button id="x">Close</button>`,'up');btn('x',close);
  btn('go',()=>{const views=Math.round(400*TIERS[S.tier].m*(.4+S.edit/60)*(S.boost||1)*gearMult()*(.85+Math.random()*.3)),likes=Math.round(views*(.02+S.edit/1500)),res=result(),rev=Math.round(S.paid?gearMult()*{3:12000,4:70000,5:250000}[S.paid]*res.m*(.5+S.edit/200):views*.2*(S.tier>1?Math.min(res.m,1.2):1)),title=$('ti').value.trim()||'Untitled';
   const base=Math.round(rev*.35*(1+eff('mkt')*.3)*(1+(eff('design')?.2:0)+eff('design')*.15));if(S.paid){S.bank+=Math.round(rev*(1+eff('dist')*.25));S.videos.push({title,views,likes,rev})}else S.videos.push({title,views:0,rev:0,base,born:Date.now(),frac:0,q:S.edit,grade:res.g});const nv=S.videos[S.videos.length-1];if(!S.paid&&Math.random()<chance(nv))goViral(nv);S.edit=0;save();sfx('cash');hud();modal(`<h2>${esc(title)}</h2><p>${S.paid?'RM '+Math.round(rev*(1+eff('dist')*.25)).toLocaleString()+' net producer revenue sent to your bank':'Live on YouTube, starting at RM '+base.toLocaleString()+' per minute'}</p>${res.html}<button id="x">Done</button>`,'res');btn('x',close)})}
 else{const live=S.videos.filter(v=>v.base);modal(`<h2>YouTube Studio</h2><p>Live income: <b>RM ${Math.round(live.reduce((a,v)=>a+rate(v),0)).toLocaleString()}/min</b></p>`+(S.videos.slice(-8).reverse().map(v=>{const m=v.born?(Date.now()-v.born)/6e4:99;return`<p>${viralOn(v)?v.tag:v.base?m<2?'🔥 TRENDING':m<10?'📈 STEADY':'🕰️ EVERGREEN':'🎬 RELEASED'} ${esc(v.title)}<br>${Math.round(v.views).toLocaleString()} views · RM ${Math.round(v.rev).toLocaleString()}</p>`}).join('')||'<p>No videos yet.</p>')+'<button id="x">Close</button>','lib');btn('x',close)}}
const viralOn=v=>v.until>Date.now();
const rate=v=>v.base*Math.max(.02,Math.pow(1+(Date.now()-v.born)/6e4*.45,-1.35))*(viralOn(v)?v.mult:1);
const chance=v=>Math.min(.65,.12+({S:.15,A:.1,B:.04}[v.grade]||0)+(v.q||0)/1000+eff('mkt')*.07+eff('design')*.05+eff('writer')*.04);
function goViral(v){const x=Math.random(),[name,lo,hi,sec]=x<.7?['⚡ RISING VIRAL',4,7,60]:x<.93?['🔥 TRENDING #1 MALAYSIA',12,20,120]:['🌍 MEGA VIRAL SENSATION',30,50,150];v.tag=name;v.mult=lo+Math.random()*(hi-lo);v.until=Date.now()+sec*1000;sfx('fanfare');toast(`VIRAL ALERT! "${v.title}" hit ${name}!`);save()}

/* ===== STAFF, CALENDAR, PAYROLL ===== */
const ROLES={director:['Creative Director',5500,9500,3,'biz'],writer:['Scriptwriter',3500,6000,5,'biz'],mkt:['Marketing Executive',3800,6500,5,'biz'],design:['Graphic Designer',3200,5500,5,'biz'],dist:['Distribution Executive',3800,6500,5,'biz'],editor:['Video Editor',3500,6500,10,'post'],vfx:['VFX Artist',4000,7500,10,'post'],colorist:['Colorist',4500,8000,2,'post'],dop:['Director of Photography',5000,9000,2,'cam'],cam:['Cameraman',3500,6000,5,'cam'],ac:['Assistant Camera',2800,4800,10,'cam'],gaffer:['Gaffer',3500,6500,5,'cam'],grip:['Grip',2800,4800,10,'cam'],bestboy:['Best Boy',3000,5000,10,'cam'],audio:['Sound Recordist',3200,5500,4,'snd'],boom:['Boom Operator',2800,4800,4,'snd'],runner:['Runner / Van Driver',2000,3200,5,'snd']};
const MALE='Aiman,Ravi,Jason,Hafiz,Kumar,Daniel,Zul,Wei Jie,Arjun,Kah Seng,Danish,Iqbal,Suresh,Adam,Faiz,Vikram'.split(','),FEMALE='Mei Ling,Nurul,Priya,Siew Fen,Farah,Anitha,Aisyah,Sofia,Lakshmi,Hui Min,Balqis,Divya,Yee Ling,Syafiqah'.split(',');
const team=()=>(S.staff=S.staff||{}),everyone=()=>Object.values(team()).flat(),count=()=>everyone().length,payroll=()=>everyone().reduce((a,s)=>a+s.sal,0);
function eff(k){const l=(S&&S.staff&&S.staff[k])||[];if(!l.length)return 0;const avg=l.reduce((a,s)=>a+s.sk/5*(.5+(s.mood+s.mot)/400),0)/l.length;return Math.min(1.5,avg*(1+.12*(l.length-1)))}
function pay(n){if(S.cash+S.bank<n)return false;const k=Math.min(S.bank,n);S.bank-=k;S.cash-=n-k;return true}
function changed(){save();if(home)build();hud()}
let hrTab='all';const hrOpen=new Set();
function newName(f){const used=new Set(everyone().map(s=>s.n)),l=f?FEMALE:MALE;let n;do{n=l[Math.random()*l.length|0]+' '+'ABCDHIKLMNRSTY'[Math.random()*14|0]+'.'}while(used.has(n));return n}
function hr(){if(!S||rec||(ui&&ui!=='hr'))return;const reg=S.ssmRegistered,T=team(),keys=Object.keys(ROLES).filter(k=>hrTab=='all'||ROLES[k][4]==hrTab),rm=n=>'RM '+Math.floor(n).toLocaleString();S.day=S.day||0;
 const card=k=>{const[n,lo,hi,max]=ROLES[k],l=T[k]||[],full=!reg||l.length>=max;return`<div class="role${l.length?' on':''}"><b>${n}</b><div>Hired: ${l.length} / ${max} · Effect ${Math.round(eff(k)*100)}% · ${rm(l.reduce((a,s)=>a+s.sal,0))}/mo</div>`+['Junior','Mid','Senior'].map((g,j)=>`<button id="h_${k}_${j}" ${full?'disabled':''}>+ ${g}<br>${rm([lo,(lo+hi)/2,hi][j])}</button>`).join('')+(l.length?`<details data-k="${k}" ${hrOpen.has(k)?'open':''}><summary>Manage Team</summary><button id="t_${k}">Train All (${rm(2000*l.filter(s=>s.sk<5).length)})</button>`+l.map((s,i)=>`<p>${s.n} · ${s.f?'F':'M'} · ★${s.sk} · Mood ${s.mood|0} · Motivation ${s.mot|0}<br><button id="c_${k}_${i}">Coffee RM 150</button><button id="f_${k}_${i}">Fire</button></p>`).join('')+'</details>':'')+'</div>'};
 modal(`<h2>HR & Staff</h2><p class="kpi"><span>Staff ${count()} / ${maxStaffCapacity()}</span><span>Payroll ${rm(payroll())}/mo</span><span>Due in ${30-S.day%30} days</span><span>Available ${rm(S.cash+S.bank)}</span></p><p>Hire 2+ Cameramen to unlock Hands-Off Producer Mode.</p><div>${[['all','All'],['post','Post & VFX'],['biz','Creative & Biz'],['cam','Camera & Lighting'],['snd','Sound & Logistics']].map(([k,n])=>`<button id="tab_${k}" class="${hrTab==k?'':'g'}">${n}</button>`).join('')}</div>${reg?'':'<p class="warn">Register SDN. BHD. to hire.</p><button id="go">Go to Menara SSM</button>'}${S.due?`<p class="warn">Payroll overdue: ${rm(S.due)}</p><button id="od">Pay Salaries</button>`:''}<div class="grid">${keys.map(card).join('')}</div><details><summary>Payroll ledger</summary>${(S.payrollLog||[]).map(x=>`<p>Day ${x.d}: ${rm(x.n)} ${x.ok?'paid':'unpaid'}</p>`).join('')||'<p>No payroll yet.</p>'}</details><button id="x">Close</button>`,'hr');
 const c=$('modal').firstChild;c.classList.add('hr-wide');const again=()=>{const y=c.scrollTop;changed();hr();$('modal').firstChild.scrollTop=y};btn('x',close);
 c.querySelectorAll('details[data-k]').forEach(d=>d.ontoggle=()=>d.open?hrOpen.add(d.dataset.k):hrOpen.delete(d.dataset.k));
 for(const k of['all','post','biz','cam','snd'])btn('tab_'+k,()=>{hrTab=k;hr()});
 if(!reg)btn('go',()=>{P.position.set(STOPS[0][1],0,STOPS[0][2]);close()});
 if(S.due)btn('od',()=>{if(!pay(S.due))return toast('Not enough money yet.');S.payrollLog=[{d:S.day,n:S.due,ok:true},...(S.payrollLog||[])].slice(0,6);S.due=0;again()});
 for(const k of keys){const[,lo,hi,max]=ROLES[k],l=T[k]||[];[0,1,2].forEach(j=>btn(`h_${k}_${j}`,()=>{if(!reg||l.length>=deptMax(k)||count()>=maxStaffCapacity())return toast('Studio penuh — upgrade studio / buka tingkat atas untuk tambah staf');const f=Math.random()<.5;(T[k]=T[k]||[]).push({n:newName(f),f,sal:[lo,(lo+hi)/2,hi][j],sk:[2,3,5][j],mood:80,mot:80});again()}));
  if(l.length)btn('t_'+k,()=>{for(const s of l)if(s.sk<5&&pay(2000))s.sk=Math.min(5,s.sk+.5);again()});
  l.forEach((s,i)=>{btn(`c_${k}_${i}`,()=>{if(pay(150)){s.mood=Math.min(100,s.mood+20);s.mot=Math.min(100,s.mot+15)}again()});let sure=false;btn(`f_${k}_${i}`,()=>{if(!sure){sure=true;$(`f_${k}_${i}`).textContent='Confirm fire?';return}l.splice(i,1);again()})})}}
setInterval(()=>{if(!S||!user||!S.ssmRegistered)return;S.day=(S.day||0)+1;const slow=eff('director')?.3:.7;for(const s of everyone()){s.mood=Math.max(10,s.mood-slow);s.mot=Math.max(10,s.mot-slow)}
 if(S.day%30===0&&count()){const n=payroll()+(S.due||0);const ok=pay(n);S.payrollLog=[{d:S.day,n,ok},...(S.payrollLog||[])].slice(0,6);if(ok){S.due=0;toast(`Monthly Payroll Statement: ${count()} staff, RM ${n.toLocaleString()} paid.`)}else{S.due=n;for(const s of everyone()){s.mood*=.65;s.mot*=.65}toast('⚠ PAYROLL OVERDUE: SDN. BHD. shoots are paused.')}}save();if(!ui)hud()},11000);
let hrAt=null;
const art=k=>tex((g,n)=>{const r=(c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};r('#141822',0,0,n,n);g.textAlign='center';g.font='bold 30px sans-serif';
 if(k=='poster'){const q=g.createLinearGradient(0,0,0,n);q.addColorStop(0,'#ff7a45');q.addColorStop(1,'#3b1c6b');r(q,8,8,240,240);g.fillStyle='#ffe29a';g.beginPath();g.arc(128,95,48,0,7);g.fill();r('#140c24',40,160,176,30);g.fillStyle='#fff';g.fillText('SENJA',128,228)}
 else if(k=='graph'){for(let i=0;i<9;i++)r('#2f9f7a',18+i*26,220-i*i*2.2,16,i*i*2.2+8);g.fillStyle='#ffd45a';g.fillText('VIRAL CTR ▲',128,36)}
 else if(k=='map'){g.fillStyle='#2b5f8a';for(let i=0;i<30;i++){g.beginPath();g.arc(40+i*53%180,70+i*31%130,14,0,7);g.fill()}g.fillStyle='#ffd45a';for(let i=0;i<8;i++)r('#ffd45a',50+i*61%160,80+i*47%110,8,8);g.fillText('BOX OFFICE',128,36)}
 else if(k=='board'){r('#e8eef0',0,0,n,n);g.strokeStyle='#345';g.lineWidth=3;for(let i=0;i<6;i++){const x=14+(i%3)*80,y=40+(i/3|0)*100;g.strokeRect(x,y,68,50);g.beginPath();g.arc(x+24+i*4,y+25,9,0,7);g.moveTo(x,y+50);g.lineTo(x+68,y+18);g.stroke()}}
 else if(k=='cork'){r('#a87745',0,0,n,n);for(let i=0;i<20;i++)r(['#ffe66b','#ff9ac1','#9ad8ff','#c6f08a'][i%4],14+(i%5)*47,18+(i/5|0)*58,36,40)}
 else{g.fillStyle='#ffd45a';g.fillText(k,128,135)}});
const pic=(k,w,h,x,y,z,p)=>mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:art(k)}),x,y,z,p);
function chair(g,z,m){for(let i=0;i<5;i++){const a=i*1.257,x=Math.sin(a)*.4,q=z+Math.cos(a)*.4;rod([0,.42,z],[x,.33,q],.03,BK(),g);ball(.065,BK(),x,.3,q,g)}rod([0,.4,z],[0,.76,z],.05,CH(),g);rbox(.62,.12,.6,m,0,.8,z,g,.05);rbox(.58,.75,.08,m,0,1.35,z+.34,g,.04)}
function office(){hrAt=null;const t=S.tier;if(t<3)return;const B=base,h=[0,6,7.5,9,11.5,15][t],a=h+.2,W=Math.min(13.3,23.8-a),mid=a+W/2,c0=a+W*.27,c1=a+W*.76;
 const at=(x,z,ry=0)=>{const g=joint(B,x,0,z);g.rotation.y=ry;return g},block=(w,H,d,m,x,y,z)=>{box(w,H,d,m,x,y,z,B);solid(x,z,w,d,y+H/2)};
 box(W,.14,17.3,PBR.floor(),mid,.155,.15,B);block(W,3.8,.35,PBR.wall(),mid,1.9,-8.5);block(.35,3.8,17.3,PBR.wall(),a+W,1.9,.15);
 for(let z=-8;z<9;z+=4)rbox(.4,4,.4,PBR.wall(),a+W-.3,2,z,B);for(let x=-1.4;x<=1.4;x+=.18)rbox(.09,3.4,.1,PBR.wood(),mid+x,1.9,-8.28,B,.015);
 for(const x of[c0,c1]){rbox(2.4,.7,.06,new THREE.MeshBasicMaterial({color:0xbfe4ff}),x,3.2,-8.29,B,.01);const l=new THREE.PointLight(0xffc98a,.8,12,2);l.position.set(x,3.6,x==c0?-3:3);B.add(l);for(const z of[-5,0,5]){rod([x,4.2,z],[x,3.9,z],.02,BK(),B);ball(.11,new THREE.MeshBasicMaterial({color:0xfff0cf}),x,3.85,z,B)}}
 const gl=new THREE.MeshStandardMaterial({color:lin(0x9fd8e8),roughness:.08,metalness:.4,transparent:true,opacity:.28,depthWrite:false});
 for(const[z0,z1]of[[-h,1],[6,8.6]])if(z1>z0){const L=Math.min(z1,8.6)-Math.max(z0,-8.4),m=(Math.min(z1,8.6)+Math.max(z0,-8.4))/2;if(L>0){box(.05,1.6,L,gl,a,3,m,B);for(let z=m-L/2;z<=m+L/2+.01;z+=L/Math.ceil(L/2))rbox(.1,3.8,.08,BK(),a,1.9,z,B,.01)}}
 rbox(.14,.14,5.2,BK(),a,3.8,3.5,B,.02);for(const z of[1,6])rbox(.16,3.8,.16,BK(),a,1.9,z,B,.02);label('PRODUCTION OFFICE',a,4.5,3.5,B,4);
 rbox(W*.8,.03,5,PBR.cloth('rug','#2b2a2e'),mid,.245,-3.6,B,.01);
 const desk=(x,z,w=2.3)=>{const g=at(x,z);rbox(w,.1,1.1,PBR.wood(),0,1.12,0,g);for(const q of[-w/2+.15,w/2-.15]){rod([q,.22,-.4],[q,1.08,-.1],.035,BK(),g);rod([q,.22,.4],[q,1.08,.1],.035,BK(),g)}chair(g,1.15,PBR.cloth('seat','#1d1e22'));rbox(.7,.035,.22,BK(),0,1.19,.25,g,.01);ball(.06,BK(),.55,1.21,.27,g,.8,.45,1.2);ao(g,0,.4,w+.5,2.3);solid(x,z,w,1.1,2);return g};
 const mon=(g,k,x,w,H,ry=0)=>{const q=joint(g,x,1.72,-.28);q.rotation.y=ry;rbox(w+.05,H+.05,.04,BK(),0,0,0,q,.01);if(k)pic(k,w,H,0,0,.025,q);else mesh(new THREE.PlaneGeometry(w,H),new THREE.MeshBasicMaterial({map:screen}),0,0,.025,q);rod([x,1.16,-.38],[x,1.6,-.34],.025,BK(),g)};
 const mug=(g,x,c)=>cyl(.07,.065,.16,X(c,.3),x,1.25,.15,g,20);
 let g=desk(c0,-5.8);mon(g,0,-.45,.82,.5,.2);mon(g,0,.45,.82,.5,-.2);for(const x of[-1,1]){rbox(.18,.32,.2,BK(),x,1.33,-.25,g);zc(.06,.04,.03,X(0xe3b62b,.6),x,1.3,-.14,g)}rbox(.3,.75,.65,BK(),1.45,.62,0,g);rbox(1.4,.01,.45,X(0x3a1b55,.9),0,1.175,.25,g,.003);
 g=desk(c1,-5.8);mon(g,'poster',-.35,.95,.58);mon(g,'poster',.6,.46,.75);rbox(.6,.04,.4,BK(),-.65,1.2,.25,g,.01);for(const x of[-.8,.1,.9])pic('poster',.55,.75,x,2.6,-.5,g);
 g=desk(c0,-1.8);rbox(.6,.03,.4,CH(),0,1.21,0,g,.01);mon(g,'CHAPTER 1',0,.55,.34);for(let i=0;i<4;i++)rbox(.4,.06,.5,X([0x8a2f2f,0xf1ead8,0x2f5a8a,0xf1ead8][i],.8),-.8,1.2+i*.065,0,g,.01);mug(g,.8,0xe9e4da);tripod(g,1.55,-.2,1.6,.3);pic('cork',1.3,.9,1.55,2,-.15,g);
 g=desk(c1,-1.8);for(let i=-1;i<2;i++)mon(g,'graph',i*.42,.43,.55,-i*.3);mesh(new THREE.TorusGeometry(.22,.025,12,40),new THREE.MeshBasicMaterial({color:0xfff0d0}),.95,1.65,-.15,g);rod([-.85,1.17,0],[-.85,1.5,0],.02,BK(),g);ball(.09,X(0x555555,1),-.85,1.56,0,g,1,1.4,1);
 g=desk(c1,2.2);mon(g,'map',-.45,.82,.5,.2);mon(g,'map',.45,.82,.5,-.2);rbox(.3,.08,.24,BK(),-.85,1.21,.15,g);for(let i=0;i<5;i++)rbox(.36,.035,.46,X(i%2?0x214b7a:0xd9b45a,.7),.88,1.19+i*.038,0,g,.008);
 g=desk(c1,5.6,2.9);mon(g,'STORYBOARD',-.8,.6,.38,.3);mug(g,.9,0x14493a);rbox(3.2,.02,2.6,PBR.cloth('rug'),0,.25,.6,g,.005);const wx=a+W-.22-c1;rbox(.08,1.6,2.4,CH(),wx,2.1,.4,g,.02);pic('board',2.2,1.4,wx-.05,2.1,.4,g).rotation.y=-Math.PI/2;rod([0,4,0],[0,3.1,0],.015,BK(),g);cyl(.12,.35,.3,X(0xb08d3a,.3,.9),0,3,0,g,24);
 const hx=c0,hz=6.6,hg=at(hx,hz);rbox(1.7,1.05,.7,PBR.wood(),0,.75,0,hg);rbox(1.8,.08,.8,BK(),0,1.32,0,hg);rbox(.7,.46,.04,BK(),0,1.62,.1,hg,.01);pic('HR · TEAM '+count(),.66,.42,0,1.62,.125,hg);const pad=mesh(new THREE.RingGeometry(.65,.85,40),new THREE.MeshBasicMaterial({color:0xffd45a}),0,.245,1.3,hg);pad.rotation.x=-Math.PI/2;label('HR & Payroll',0,2.4,0,hg,2.6);ao(hg,0,0,2.3,1.3);solid(hx,hz,1.8,.8,2);hrAt=world(hx,hz+1.3);
 const pa=at(a+W-1,8);rbox(1.6,1.1,.7,PBR.wood(),0,.77,0,pa);rbox(.45,.5,.4,CH(),-.45,1.57,0,pa);cyl(.18,.18,.6,X(0x8fd0ff,.1,.3),.5,1.95,0,pa,20);rbox(.36,.3,.36,X(0xeeeeee,.4),.5,1.5,0,pa);for(const x of[-.05,.2])cyl(.07,.055,.2,X(0xc27a3c,.25),x,1.42,.2,pa,16);solid(a+W-1,8,1.6,.7,1.8);
 for(const[x,z]of[[a+.7,-7.7],[a+W-.9,-7.7],[a+.7,8]]){const p=at(x,z);cyl(.3,.22,.55,X(0xb5653f,.85),0,.5,0,p,24);for(let i=0;i<14;i++){const q=i*2.4;ball(.18,X(i%2?0x2f6b34:0x44873d,.5),Math.sin(q)*.25,.95+i%5*.16,Math.cos(q)*.25,p,.6,.15,1.3).rotation.y=q}}
 /* crew bay */
 const bz=h-2.3,paint=X(0xd9b21f,.7);for(const z of[bz-1.7,bz+1.5])for(let x=-5.5;x<5.5;x+=.8)rbox(.5,.01,.1,paint,x,.235,z,B,.003).rotation.y=.4;label('CAMERA & SOUND BAY',0,3.9,bz+1.4,B,4);
 tripod(B,-4.5,bz-1,1.55);camModel(t,B).position.set(-4.5,1.75,bz-1);
 const cart=(x,z)=>{const g=at(x,z);for(const y of[.5,1.1]){rbox(1.1,.07,.65,BK(),0,y,0,g,.02)}for(const q of[-.5,.5])for(const r of[-.27,.27]){rod([q,.3,r],[q,1.15,r],.025,CH(),g);ball(.08,BK(),q,.3,r,g)}ao(g,0,0,1.5,1);solid(x,z,1.1,.65,1.3);return g};
 g=cart(-1.5,bz-.9);camModel(Math.max(2,t-1),g).position.set(-.2,1.32,0);zc(.09,.09,.25,BK(),.35,1.23,0,g);pelican(g,0,.72,0,.8);
 g=cart(1.5,bz-.9);rbox(.7,.25,.45,X(0x333a44,.4,.6),0,1.28,0,g);for(let i=-2;i<3;i++)cyl(.035,.035,.05,CH(),i*.12,1.43,.08,g);for(const x of[-.3,.3])rod([x,1.4,-.15],[x,2,-.15],.008,BK(),g);
 for(const x of[5.4,5.9]){tripod(B,x,bz-1,2.3,.35);mesh(new THREE.TorusGeometry(.2,.035,8,28),BK(),x,1.9,bz-.9,B)}pelican(B,-6,.42,bz+.6,.9);pelican(B,-6,.76,bz+.6,.9);
 staff(B,[[c0,-4.65],[c1,3.35],[c1,-.65],[c0,-.65]],{editor:[c0,-4.65],design:[c1,-4.65],writer:[c0,-.65],mkt:[c1,-.65],dist:[c1,3.35],director:[c1,6.75],dop:[-4.5,bz+.1],cam:[-1.5,bz+.1],audio:[1.5,bz+.1],boom:[4.3,bz]})}
function staff(B,_,spots){Object.keys(spots).forEach(k=>{const s=(team()[k]||[])[0];if(!s)return;const real=Math.random;let seed=hash(s.n)%2147483646+1;Math.random=()=>(seed=seed*16807%2147483647)/2147483647;const n=person(B,s.f?'female':'male');Math.random=real;
 const crew=['dop','cam','audio','boom'].includes(k),seed2=hash(s.n),col=crew?0x151619:k=='director'?0x1b2a4a:[0x8a4f7d,0x3f7f6a,0xb5653f,0x4a6fa5,0x8a8f99][seed2%5];
 const v=mesh(new THREE.CylinderGeometry(.295,.265,.52,24,1,true),new THREE.MeshStandardMaterial({color:lin(col),roughness:.85,side:2}),0,.3,0,n.torso);v.scale.z=.78;
 if(k=='director')for(const x of[-.11,.11])mesh(new THREE.TorusGeometry(.075,.01,8,24),BK(),x,.02,.31,n.head);
 if(k=='audio'){mesh(new THREE.TorusGeometry(.34,.035,8,24,Math.PI),BK(),0,0,0,n.head);for(const x of[-.31,.31])ball(.1,BK(),x,0,0,n.head,.6,1,1);rbox(.42,.28,.18,BK(),0,.22,.3,n.torso);for(const x of[-.16,.16])rod([x,.35,.3],[x*1.4,.75,.3],.008,BK(),n.torso)}
 if(k=='boom'){const b=joint(n,0,2.5,.2);rod([0,-.6,0],[-1.3,1,.9],.025,BK(),b);const m=createCapsule(.13,.32,X(0x777777,1));m.position.set(-1.3,1,.9);m.rotation.z=1;b.add(m);n.pole=b}
 if(k=='cam')zc(.09,.09,.22,BK(),0,-.08,.08,n.arms[1].h);
 n.position.set(spots[k][0],.24,spots[k][1]);n.rotation.y=Math.PI;n.role=k;n.sit=!crew;n.tag=label(s.n+' · '+ROLES[k][0],0,3,0,n,2.3);npcs.push(n)})}
const wp=new THREE.Vector3();
function animateStaff(n,dt,t){animate(n,dt,t,0,0,true,0,0,false);if(!n.role)return;const A=n.arms,k=n.role,stretch=t%23<2.5;
 if(n.sit){n.pelvis.position.y=.75;for(const l of n.legs){l.h.rotation.x=-1.57;l.k.rotation.x=1.57;l.ft.rotation.x=0}n.torso.rotation.x=.1+Math.sin(t*.6)*.03;
  A.forEach((a,i)=>{a.u.rotation.x=stretch?-2.8:-.55;a.u.rotation.z=a.x*.12;a.e.rotation.x=stretch?-.3:-1.05+Math.max(0,Math.sin(t*9+i*3.14))*.1});n.head.rotation.y=Math.sin(t*.45)*.35;n.head.rotation.x=.08+(t%11<1?Math.sin(t*9)*.12:0);
  if(k=='director'&&t%14<7){n.head.rotation.y=-.9;A[1].u.rotation.x=-1.3-Math.sin(t*2)*.3;A[1].e.rotation.x=-.5}}
 else{n.torso.rotation.x=k=='dop'||k=='cam'?.18:0;n.head.rotation.x=Math.sin(t*1.6)*.1;n.head.rotation.z=k=='audio'?Math.sin(t*3)*.1:0;
  if(k=='boom'){A.forEach(a=>{a.u.rotation.x=-2.5;a.e.rotation.x=-.4});n.pole.rotation.y=Math.sin(t*.5)*.35}
  else{A[0].u.rotation.x=-.9;A[0].e.rotation.x=-.8+Math.sin(t*2.5)*.15;A[1].u.rotation.x=-.5;A[1].e.rotation.x=-1.1+Math.sin(t*4)*.08}}
 n.getWorldPosition(wp);const d=wp.distanceTo(P.position);n.tag.visible=d<16;n.tag.material.opacity=Math.min(1,(16-d)/7)}
setInterval(()=>{if(!S||!user)return;let got=0;for(const v of S.videos)if(v.base){if(!viralOn(v)&&Date.now()-v.born<6e5&&Math.random()<chance(v)*.008)goViral(v);const x=rate(v)/20;v.rev+=x;v.views+=x*5;v.frac+=x;const n=v.frac|0;v.frac-=n;got+=n}if(got){S.bank+=got;save();if(!ui)hud()}},3000);
function cut(){if(!game)return;const off=Math.abs(game.x-(game.z+.09));game.hits.push(off<.09?1-off*3:Math.max(0,.4-off));sfx('shutter');$('cn').textContent=`Cuts: ${game.hits.length} / 5`;
 if(game.hits.length<5){game.z=Math.random()*.8;$('zone').style.left=game.z*100+'%';return}
 S.edit=Math.min(100,Math.round(25+game.hits.reduce((a,b)=>a+b)/5*60+S.tier*3));S.raw=0;game=null;save();close();toast('Edit finished. Quality '+S.edit+'/100. Use the PC again to upload.')}

/* ===== UPGRADES & MENU ===== */
function shop(){const n=TIERS[S.tier+1];
 modal('<h2>Studio upgrades</h2><p>Now: Tier '+S.tier+', '+TIERS[S.tier].n+' (x'+TIERS[S.tier].m+' revenue)</p>'+(n?`<p>Next: ${n.n}<br>${n.g}, x${n.m} revenue<br>Price ${money(n.c)} cash</p><button id="buy">Buy for ${money(n.c)}</button>`:'<p>You own the full Hollywood lot. Past films now pay passive income to your bank.</p>')+'<button id="x">Close</button>','shop');
 btn('x',close);if(n)btn('buy',()=>{if(S.cash<n.c){close();return toast('You need '+money(n.c-S.cash)+' more cash.')}S.cash-=n.c;S.tier++;save();build();sfx('fanfare');close();toast('Upgraded to '+n.n+'!')})}
function pause(){if(ui||rec)return;modal('<h2>Paused</h2><p>WASD move, Shift sprint, Space jump, wheel or +/- zoom, T time, drag or click to look, E interact. Press Esc to release the mouse.</p><button id="x">Resume</button><button id="ct2">Cycle time (Day / Sunset / Night)</button><button id="rc">Recall vehicles</button><button id="gq">Graphics: '+GQ+'</button><button id="lo">Logout / Switch Account</button>','pause');btn('x',close);btn('gq',()=>{setQuality({ULTRA:'HIGH',HIGH:'MEDIUM',MEDIUM:'ULTRA'}[GQ]);$('gq').textContent='Graphics: '+GQ});btn('ct2',cycle);btn('rc',()=>{recall();close()});btn('lo',()=>{save();location.reload()})}

/* ===== LOOP & MAP ===== */
const mg=$('map').getContext('2d');
function drawMap(){const m=v=>90+v*.69,dot=(x,z,c,s)=>{mg.fillStyle=c;mg.fillRect(m(x)-s/2,m(z)-s/2,s,s)};
 mg.fillStyle='#35563a';mg.fillRect(0,0,180,180);mg.fillStyle='#555';for(const v of[-30,30])mg.fillRect(0,m(v)-3,180,6);for(const v of[-35,35])mg.fillRect(m(v)-3,0,6,180);
 plots.forEach(p=>dot(p.x,p.z,p===home?'#f2b63d':home?'#888':'#35ff7a',14));zones.forEach(q=>dot(q.x,q.z,'#ff5fa8',7));dot(P.position.x,P.position.z,'#fff',6)}
let last=performance.now(),passive=0;
/* ===== SKY & ATMOSPHERE ===== */
const U={top:{value:new THREE.Color()},bot:{value:new THREE.Color()},sd:{value:V(0,1,0)},t:{value:0},o:{value:0}};
const sky=mesh(new THREE.SphereGeometry(420,32,24),new THREE.ShaderMaterial({side:1,depthWrite:false,fog:false,uniforms:U,
 vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform vec3 top,bot,sd;varying vec3 d;void main(){vec3 n=normalize(d);float s=max(dot(n,sd),0.);vec3 c=mix(bot,top,pow(max(n.y,0.),.55));c+=vec3(1.,.65,.35)*(pow(s,8.)*.25+pow(s,80.)*.4)*step(-.1,sd.y);gl_FragColor=vec4(c,1.);}'}),0,0,0);
sky.renderOrder=-1;
const flat=(o={})=>new THREE.MeshBasicMaterial(Object.assign({fog:false},o));
const far=flat(),peak=flat();for(let i=0;i<22;i++){const a=i/22*6.283,h=30+i*13%35;mesh(new THREE.ConeGeometry(45,h,24),far,Math.sin(a)*600,h/2-3,Math.cos(a)*600)}
mesh(new THREE.ConeGeometry(100,150,32),peak,0,70,-640);mesh(new THREE.CylinderGeometry(3,7,200,20,1,true),flat({color:0xffd29a,transparent:true,opacity:.55,blending:2,depthWrite:false}),0,240,-640);
const cm=new THREE.MeshLambertMaterial({fog:false}),clouds=[];for(let i=0;i<20;i++){const c=new THREE.Group(),a=i*2.4,r=130+i*29%110;c.position.set(Math.sin(a)*r,42+i*7%40,Math.cos(a)*r);scene.add(c);for(let j=0;j<7;j++)mesh(new THREE.SphereGeometry(11-Math.abs(j-3)*2,14,10),cm,(j-3)*9,j%2*4,j*7%9,c).scale.y=.7;clouds.push(c)}
function orb(stops,size,extra){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex((g,n)=>{const r=g.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);stops.forEach(a=>r.addColorStop(...a));g.fillStyle=r;g.fillRect(0,0,n,n);extra&&extra(g,n)}),transparent:true,blending:2,depthWrite:false,fog:false}));s.scale.set(size,size,1);scene.add(s);return s}
const sunO=orb([[0,'#fff'],[.12,'#fff3c0'],[.16,'#ffd27066'],[1,'#ffb05000']],90),
 rays=orb([[0,'#0000'],[1,'#0000']],260,(g,n)=>{g.translate(n/2,n/2);for(let i=0;i<14;i++){g.rotate(.45);const l=g.createLinearGradient(0,0,n/2,0);l.addColorStop(0,'#ffe8b030');l.addColorStop(1,'#ffe8b000');g.fillStyle=l;g.beginPath();g.moveTo(0,0);g.lineTo(n/2,-7-i%3*4);g.lineTo(n/2,7);g.fill()}}),
 halo=orb([[0,'#9feaff55'],[.4,'#b8d0ff22'],[1,'#88aaff00']],110),
 moon=orb([[0,'#eef6ff'],[.7,'#c8d8ee'],[.74,'#c8d8ee00']],30,(g,n)=>{g.fillStyle='#8899bb55';for(let i=0;i<14;i++){g.beginPath();g.arc(70+i*47%115,70+i*71%115,4+i%4*4,0,7);g.fill()}});
function points(n,pos,color,size){const a=new Float32Array(n*3);for(let i=0;i<n;i++)a.set(pos(i),i*3);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(a,3));const p=new THREE.Points(g,new THREE.PointsMaterial({color,size,transparent:true,blending:2,depthWrite:false,fog:false}));scene.add(p);return p}
const rnd=(a)=>(Math.random()-.5)*a;
const stars=mesh(new THREE.BufferGeometry(),flat(),0,0,0);scene.remove(stars);
const sg=new THREE.BufferGeometry(),sa=[],ss=[];for(let i=0;i<900;i++){const v=V(rnd(2),Math.random(),rnd(2)).normalize().multiplyScalar(390);sa.push(v.x,v.y,v.z);ss.push(1+Math.random()*2.8)}sg.setAttribute('position',new THREE.Float32BufferAttribute(sa,3));sg.setAttribute('s',new THREE.Float32BufferAttribute(ss,1));
const star=new THREE.Points(sg,new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,vertexShader:'attribute float s;uniform float t;varying float a;void main(){a=.7+.3*sin(t*2.+position.x);gl_PointSize=s;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float o;varying float a;void main(){gl_FragColor=vec4(1.,.97,.9,a*o);}'}));scene.add(star);
const flies=points(160,i=>[rnd(64),.5+Math.random()*3,rnd(52)],0xffe66b,.25),pollen=points(220,i=>[rnd(40),Math.random()*8,rnd(40)],0xffe9a8,.07);
const fm=new THREE.MeshLambertMaterial();fm.onBeforeCompile=h=>{h.uniforms.t=U.t;h.vertexShader='uniform float t;\n'+h.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.x+=sin(t*2.+instanceMatrix[3].x+instanceMatrix[3].z)*.09;')};
const fl=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.11,0),fm,2200),d=new THREE.Object3D();scene.add(fl);
for(let i=0;i<2200;){const x=rnd(250),z=rnd(250);if([30,-30].some(v=>Math.abs(z-v)<5)||[35,-35].some(v=>Math.abs(x-v)<5)||plots.some(p=>Math.abs(x-p.x)<16&&Math.abs(z-p.z)<16)||Math.hypot(x,z)<5)continue;d.position.set(x,.14,z);d.updateMatrix();fl.setMatrixAt(i,d.matrix);fl.setColorAt(i++,lin([0xffb3d1,0xffd84d,0xfff6dc][i%3]))}
for(let i=0;i<6;i++){const x=-18+i*7,z=16+i%2*4;ball(1,0xc9c3e8,x,.2,z,scene,1.2,.6,1.2);walls.push(rect(x,z,2,2,.8))}
const KEY=[[-.35,0x070b24,0x1b2a55],[-.08,0x1c2266,0x6a4f8e],[.12,0x5b74c8,0xffb58a],[.45,0x2f96e8,0xbdeaff]].map(([e,a,b])=>[e,new THREE.Color(a),new THREE.Color(b)]);
function atmosphere(dt){clock+=dt;day=(day+dt/240)%1;U.t.value=clock;const an=day*6.283,e=Math.sin(an),dir=V(Math.cos(an)*.6,e,-.7).normalize();
 let i=1;while(i<3&&e>KEY[i][0])i++;const A=KEY[i-1],B=KEY[i],k=Math.max(0,Math.min(1,(e-A[0])/(B[0]-A[0]))),top=U.top.value.copy(A[1]).lerp(B[1],k),bot=U.bot.value.copy(A[2]).lerp(B[2],k);
 const light=Math.max(0,Math.min(1,(e+.1)*3)),night=1-light;U.sd.value.copy(dir);U.o.value=night;scene.fog.color.copy(bot);scene.fog.near=80;scene.fog.far=520;
 far.color.copy(bot).lerp(top,.55).multiplyScalar(.9);peak.color.copy(bot).lerp(top,.8);cm.color.setRGB(.25+.75*light,.3+.68*light,.45+.55*light);cm.emissive.copy(bot).multiplyScalar(.25);
 const ld=e>0?dir:dir.clone().negate();sun.position.copy(P.position).addScaledVector(V(ld.x,Math.max(.25,ld.y),ld.z),70);sun.target.position.copy(P.position);
 sun.color.set(e>.3?0xfff1d0:e>0?0xffb070:0x9bb8ff);sun.intensity=e>0?.35+light*.9:.45;hemi.intensity=.3+light*.45;
 sky.position.copy(cam.position);star.position.copy(cam.position);
 for(const o of[sunO,rays])o.position.copy(cam.position).addScaledVector(dir,370);for(const o of[moon,halo])o.position.copy(cam.position).addScaledVector(dir,-370);
 sunO.visible=rays.visible=e>-.1;moon.visible=halo.visible=e<.1;rays.material.rotation=clock*.02;
 glows.forEach(m=>m.emissiveIntensity=.05+night*1.3);flies.material.opacity=night;flies.position.y=Math.sin(clock)*.4;flies.rotation.y=Math.sin(clock*.15)*.15;pollen.material.opacity=light*.7;pollen.position.set(P.position.x+Math.sin(clock*.3),Math.sin(clock*.5)*.4,P.position.z);
 clouds.forEach(c=>{c.position.x+=dt*1.2;if(c.position.x>260)c.position.x=-260});
 const c=$('clk');if(c){const m=(day*1440+360)%1440|0;c.textContent=(e>0?'☀ ':'🌙 ')+String(m/60|0).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}}
function loop(now){requestAnimationFrame(loop);const dt=Math.min(.05,(now-last)/1000);last=now;const p=P.position;
 let mx=0,mz=0;if(!ui&&!rec&&!drv&&user){const f=(keys.KeyW?1:0)-(keys.KeyS?1:0),r=(keys.KeyD?1:0)-(keys.KeyA?1:0);mx=-Math.sin(yaw)*f+Math.cos(yaw)*r;mz=-Math.cos(yaw)*f-Math.sin(yaw)*r}
 const L=Math.hypot(mx,mz),speed=L?(keys.ShiftLeft||keys.ShiftRight?17:8):0;if(L)move(mx*speed*dt/L,mz*speed*dt/L);
 cur+=(zoom-cur)*(1-Math.exp(-10*dt));fp=!rec&&cur<=.65;if(!fp)pitch=Math.max(.05,Math.min(1.2,pitch));
 let turn=0;if(fp||L){const want=fp?yaw+Math.PI:Math.atan2(mx,mz),df=Math.atan2(Math.sin(want-P.rotation.y),Math.cos(want-P.rotation.y)),st=fp?df:df*(1-Math.exp(-12*dt));P.rotation.y+=st;turn=st/dt}
 let floor=getTerrainHeight(p.x,p.z);if(grounded&&p.y>floor&&p.y-floor<.8)p.y=floor;for(const a of walls.concat(baseWalls))if(a.h<=p.y+.15&&p.x>a.x1-.2&&p.x<a.x2+.2&&p.z>a.z1-.2&&p.z<a.z2+.2)floor=Math.max(floor,a.h);
 vy-=20*dt;p.y+=vy*dt;if(p.y<=floor){if(!grounded&&vy<-3)land=.18;p.y=floor;vy=0;grounded=true}else if(p.y>floor+.05)grounded=false;land-=dt;
 const gear=S&&S.gear;animate(av,dt,clock,speed,grounded?0:vy,grounded,turn,land,gear);extras.forEach((n,i)=>animate(n,dt,clock+i*3,0,0,true,0,0,false));npcs.forEach((n,i)=>animateStaff(n,dt,clock+i*1.7));
 if(gear&&(!held||heldT!=S.tier)){if(held)held.parent.remove(held);held=camModel(S.tier,av.arms[0].h);held.position.set(0,-.12,.05);held.rotation.x=1.6;heldT=S.tier}
 if(gear&&vmT!=S.tier){if(vm)cam.remove(vm);vm=camModel(S.tier,cam);vm.position.set(.42,-.34,-.9);vm.rotation.y=Math.PI;vm.scale.setScalar(.7);vmT=S.tier}
 av.visible=!fp;if(vm)vm.visible=fp&&!!gear&&!S.stowed;if(held)held.visible=!(S&&S.stowed);
 if(rec){if(mouse||keys.KeyE)rec.p+=dt/4;$('rec').style.width=Math.min(1,rec.p)*100+'%';
  cam.position.copy(p).addScaledVector(rec.dir,4.5);cam.position.y=p.y+2.2;cam.lookAt(p.x,p.y+1.6,p.z);
  if(rec.p>=1){S.raw=1;S.boost=rec.q.b;stopRec();sfx('shutter');save();hud();toast('Raw footage saved. Take it to your Editing PC.')}}
 else if(fp){cam.position.set(p.x,p.y+2.25,p.z);cam.lookAt(p.x-Math.sin(yaw)*Math.cos(pitch),p.y+2.25-Math.sin(pitch),p.z-Math.cos(yaw)*Math.cos(pitch))}
 else{let q=.5;const at=k=>V(p.x+Math.sin(yaw)*Math.cos(pitch)*k,p.y+2+Math.sin(pitch)*k,p.z+Math.cos(yaw)*Math.cos(pitch)*k);
  while(q<cur){const c=at(Math.min(cur,q+.25));if(walls.concat(baseWalls).some(a=>c.y<a.h&&c.y>a.y0&&c.x>a.x1-.3&&c.x<a.x2+.3&&c.z>a.z1-.3&&c.z<a.z2+.3))break;q+=.25}cam.position.copy(at(Math.min(q,cur)));cam.position.y=Math.max(cam.position.y,getTerrainHeight(cam.position.x,cam.position.z)+.6);cam.lookAt(p.x,p.y+2,p.z)}
 if(drv)onDrive(dt);
 atmosphere(dt);studioTick(dt);
 if(game){game.x+=game.v*dt*(.8+game.hits.length*.12);if(game.x>1||game.x<0){game.v*=-1;game.x=Math.max(0,Math.min(1,game.x))}$('mark').style.left=game.x*99+'%'}
 if(S&&S.tier==5&&(passive+=dt)>10){passive=0;const n=Math.round(S.videos.slice(-10).reduce((a,v)=>a+v.rev,0)*.01);if(n){S.bank+=n;save();hud();toast('Film royalties: '+money(n)+' added to your bank.')}}
 near=!ui&&!rec&&!drv&&user?interact():null;toastT-=dt;
 const text=near?'[E] '+near.t:toastT>0?msg:'';$('prompt').textContent=near&&toastT>0?msg+'  |  '+text:text;$('prompt').classList.toggle('h',!text||!!ui||!!rec);
 beam.visible=!!home&&Math.hypot(p.x-home.x,p.z-home.z)>18;if(user){mg.fillStyle='#2f5a3a';mg.fillRect(0,0,180,180);mg.save();mg.translate(-p.x*.69,-p.z*.69);drawMap();for(const[x,z,c,s]of[[-50,-12,'#b36bff',10],[-215,-45,'#3ac7b5',16],[205,-14,'#ff8a3d',10],...STOPS.map(b=>[b[1],b[2],'#4da3ff',6])]){mg.fillStyle=c;mg.fillRect(90+x*.69-s/2,90+z*.69-s/2,s,s)}mg.restore()}R.render(scene,cam)}
/* ===== HIGHLAND, LAKE PARK, BUS STOPS ===== */
const extras=[],ty=getTerrainHeight;
const sway=(color,amp)=>{const m=new THREE.MeshLambertMaterial({color:lin(color)});m.onBeforeCompile=s=>{s.uniforms.t=U.t;s.vertexShader='uniform float t;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\nfloat w=sin(t*1.8+instanceMatrix[3].x*.3+instanceMatrix[3].z*.2);transformed.x+=w*${amp}*max(position.y+.3,0.);`)};return m};
function scatter(geo,mt,n,place){const m=new THREE.InstancedMesh(geo,mt,n),o=new THREE.Object3D();let i=0;for(let t=0;i<n&&t<n*4;t++){const q=place(i);if(!q)continue;o.position.set(q[0],q[1],q[2]);o.scale.setScalar(q[3]||1);o.rotation.y=Math.random()*6;o.updateMatrix();m.setMatrixAt(i++,o.matrix)}m.count=i;m.frustumCulled=false;scene.add(m)}
const rr=a=>(Math.random()-.5)*a;
const blade=new THREE.ConeGeometry(.09,.9,3);blade.translate(0,.4,0);
scatter(blade,sway(0x72c95a,.22),16000,i=>{const lake=i<3000,x=lake?-215+rr(90):rr(760),z=lake?-45+rr(190):i<9000?-250+rr(230):rr(760),y=terrain(x,z);return(!lake&&y<1)||y<-.1||trail(x,z)?null:[x,y,z,.7+Math.random()]});
const pine=new THREE.ConeGeometry(1.8,5,7);pine.translate(0,3.5,0);
const spots=[];for(let t=0;spots.length<220&&t<4000;t++){const x=rr(760),z=rr(760),y=terrain(x,z);if(y>2&&!trail(x,z)&&Math.hypot(x+60,z+270)>24&&Math.hypot(x+20,z+165)>22)spots.push([x,y,z,.7+Math.random()*.8])}
scatter(new THREE.CylinderGeometry(.25,.4,3,6),new THREE.MeshLambertMaterial({color:lin(0x6b4a2e)}),spots.length,i=>[spots[i][0],spots[i][1]+1,spots[i][2]]);
scatter(pine,sway(0x2f8f5b,.04),spots.length,i=>spots[i]);
/* rain trees leaning over the water */
const trees=[];for(const s of[-1,1])for(let k=0;k<7;k++){const x=-215+s*21,z=-110+k*22;if(Math.abs(z+45)<8)continue;trees.push([x,z,-s]);for(const[bx,by,bz]of[[7,9,0],[3,10,5],[3,11,-5]])mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x,0,z),V(x+s*-1,4,z),V(x-s*bx,by,z+bz)]),10,.35,6),0x6b4a2e,0,0,0);walls.push(rect(x,z,1,1,5))}
scatter(new THREE.IcosahedronGeometry(1.7,1),sway(0x3f9e54,.12),trees.length*40,i=>{const[x,z,d]=trees[i/40|0];return[x+d*(3+rr(11)),10+rr(3.5),z+rr(13),.6+Math.random()*.8]});
scatter(new THREE.IcosahedronGeometry(.45,0),sway(0xf0487f,.1),500,()=>{const s=Math.random()<.5?-1:1,x=-215+s*(19.5+Math.random()*1.5),z=-45+rr(130);return Math.abs(z+45)<6?null:[x,.4+Math.random()*.5,z]});
scatter(new THREE.BoxGeometry(1.6,1.1,1.6),new THREE.MeshLambertMaterial({color:lin(0x8d8a7c)}),260,()=>{const a=Math.random()*6.283,x=-215+Math.cos(a)*16.5,z=-45+Math.sin(a)*88;return Math.abs(z+45)<4?null:[x,-.3,z]});
const water=mesh(new THREE.CircleGeometry(1,48),new THREE.MeshStandardMaterial({color:lin(0x1f8f78),roughness:.08,metalness:.55,transparent:true,opacity:.85}),-215,-.7,-45);water.rotation.x=-Math.PI/2;water.scale.set(17,90,1);
for(let x=-20;x<=20;x+=2){const y=3.2*Math.cos(x/20*1.5708);box(2.1,.4,6,0xf2efe6,-215+x,y-.15,-45);for(const s of[-3,3])box(.3,1.1,.3,0xf2efe6,-215+x,y+.5,-45+s)}
for(const x of[-199,-191])for(const z of[-8,0])box(.35,4,.35,0x7a5230,x,2,z);box(10,.3,10,0x6b4023,-195,4.1,-4);
/* camping */
const tent=(x,z,c)=>{const y=ty(x,z);mesh(new THREE.SphereGeometry(2,12,8,0,6.283,0,1.57),c,x,y,z).scale.y=.85;box(1,1,.1,0x17213a,x,y+.5,z+1.95);walls.push(rect(x,z,3.4,3.4,y+1.7))};
[[-34,-166],[-27,-158],[-10,-158],[-3,-169],[-35,-177],[-70,-276],[-50,-277],[-48,-263]].forEach(([x,z],i)=>tent(x,z,[0xd9362f,0x1f8fd6,0xf2c316,0xf2761b,0x16a596][i%5]));
for(const[x,z]of[[-20,-164],[-60,-264]]){const y=ty(x,z),m=new THREE.MeshStandardMaterial({color:lin(0xff7a1a),emissive:lin(0xff5a00)});glows.push(m);mesh(new THREE.ConeGeometry(.6,1.4,7),m,x,y+.7,z);for(let i=0;i<3;i++){const a=person(scene,i%2?'female':'male'),px=x+Math.cos(i*2.1)*3,pz=z+Math.sin(i*2.1)*3;a.position.set(px,ty(px,pz),pz);a.rotation.y=Math.atan2(x-px,z-pz);extras.push(a)}}
for(const q of[{n:'Bukit Khemah',x:-60,z:-270,b:1.7},{n:'Taman Tasik',x:-192,z:-30,b:1.5}]){zones.push(q);const y=ty(q.x,q.z),r=mesh(new THREE.TorusGeometry(4,.2,6,32),0xf2b63d,q.x,y+.3,q.z);r.rotation.x=Math.PI/2;label('🎬 '+q.n,q.x,y+6,q.z)}
/* bus stops */
const STOPS=[['Menara SSM',42,8],['Kedai Kereta',186,-22],['Taman Tasik',-185,-22],['Bukit Khemah',-8,-145],['Studio District',-18,40],['Neon Plaza',86,22]];
for(const[n,x,z]of STOPS){for(const s of[-2.6,2.6])box(.15,3,.15,0x9aa3ad,x+s,1.5,z+1.6);box(6,.2,2.6,0x1f6fd0,x,3.1,z+1);box(4.5,.2,.8,0x8a5a34,x,.8,z+1.4);label('🚌 '+n,x,4,z+1,scene,4.5)}
function busMenu(){modal('<h2>Pondok Bas</h2>'+STOPS.map((b,i)=>`<button id="bs${i}">${b[0]}</button>`).join('')+'<button id="x">Close</button>','bus');btn('x',close);STOPS.forEach(([n,x,z],i)=>btn('bs'+i,()=>{if(S.cash<2){close();return toast('You need RM 2 cash for the bus.')}S.cash-=2;save();P.position.set(x,ty(x,z),z-1.5);close();toast('Arrived at '+n+'.')}))}
/* downtown signboards */
[[-70,-14],[-55,12],[-80,14],[70,-14],[55,12],[82,14]].forEach(([x,z],i)=>{for(const s of[-1,1])box(.5,4+i%3,1.2,[0xff4fa3,0x3ce0ff,0xfffbe8][(i+s+1)%3],x+s*5.9,4,z+(z<0?5:-5))});


/* ===== PBR, STUDIO & PROBE ===== */
const R2=Math.random,cv=(n,f,srgb)=>{const t=tex(f,1,n);if(!srgb)t.encoding=THREE.LinearEncoding;t.anisotropy=8;return t};
const screen=cv(512,(g,n)=>{const r=(c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};r('#15171c',0,0,n,n);const q=g.createLinearGradient(0,20,0,250);q.addColorStop(0,'#e8a25a');q.addColorStop(1,'#243a4a');r(q,130,20,250,220);
 for(let i=0;i<14;i++)r('#2a2e37',10,25+i*15,105,10);for(let i=0;i<3;i++){g.strokeStyle=['#e66','#6c6','#68e'][i];g.lineWidth=7;g.beginPath();g.arc(442,60+i*85,34,0,7);g.stroke()}
 for(let y=0;y<5;y++)for(let x=10;x<490;){const w=25+R2()*70;r(['#3f7fd0','#8a5cc7','#2f9f7a'][y%3],x,275+y*44,w,34);if(y>2)for(let i=0;i<w;i+=4)r('#bfe',x+i,292+y*44-R2()*14,2,R2()*26);x+=w+4}r('#f44',230,265,3,240)},1);
const PBR={c:{},get(k,base,rep,rough,metal,draw){if(this.c[k])return this.c[k];const paint=mode=>cv(512,(g,n)=>{g.fillStyle=mode==0?base:mode==1?`rgb(${rough},${rough},${rough})`:'#808080';g.fillRect(0,0,n,n);draw(g,n,mode)},mode==0),
  m=new THREE.MeshStandardMaterial({map:paint(0),roughnessMap:paint(1),bumpMap:paint(2),bumpScale:.015,roughness:1,metalness:metal});for(const t of[m.map,m.roughnessMap,m.bumpMap])t.repeat.set(...rep);return this.c[k]=m},
 grain(g,n,a,c){for(let i=0;i<c;i++){g.fillStyle=`rgba(${i%2?'255,255,255':'0,0,0'},${a})`;g.fillRect(R2()*n,R2()*n,2,2)}},
 blot(g,n,c,num){for(let i=0;i<num;i++){const x=R2()*n,y=R2()*n,r=20+R2()*80,q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,c);q.addColorStop(1,'#80808000');g.fillStyle=q;g.fillRect(x-r,y-r,r*2,r*2)}},
 floor(){return this.get('f','#77736d',[4,4],75,.15,(g,n,m)=>{this.blot(g,n,m==1?'#c8c8c890':'#3a353030',40);this.grain(g,n,m==1?.12:.08,9000);g.fillStyle=m==1?'#ddd':'#0006';g.fillRect(0,0,n,3);g.fillRect(0,0,3,n)})},
 wall(){return this.get('w','#8d867c',[3,1],220,0,(g,n,m)=>{this.blot(g,n,'#5b524840',30);this.grain(g,n,.1,8000);for(let i=0;i<n;i+=170){g.fillStyle='#0005';g.fillRect(i,0,3,n);g.fillRect(0,i*1.5,n,3);for(let y=40;y<n;y+=210){g.beginPath();g.arc(i+30,y,6,0,7);g.fill()}}})},
 wood(){return this.get('d','#4a2c1a',[1,1],115,0,(g,n)=>{for(let i=0;i<180;i++){g.strokeStyle=i%3?'#1c0d0550':'#a56f4535';g.lineWidth=1+R2()*3;const y=R2()*n;g.beginPath();g.moveTo(0,y);g.bezierCurveTo(n*.3,y+9,n*.6,y-9,n,y);g.stroke()}})},
 cloth(k,c){return this.get(k,c,[4,4],235,0,(g,n)=>{g.fillStyle='#0002';for(let i=0;i<n;i+=4){g.fillRect(i,0,1,n);g.fillRect(0,i,n,1)}})}};
const fade=(stops,o={})=>new THREE.MeshBasicMaterial(Object.assign({map:cv(128,(g,n)=>{const q=o.line?g.createLinearGradient(0,0,n,0):g.createRadialGradient(64,64,0,64,64,64);stops.forEach(a=>q.addColorStop(...a));g.fillStyle=q;g.fillRect(0,0,n,n)},1),transparent:true,depthWrite:false},o.m));
let aoM,rayM,winM,studioFloor=null,probeT=0,probeRT=null,lastHour=-1,dust=null,GQ='ULTRA';
function ao(p,x,z,w,d){aoM=aoM||fade([[0,'#000b'],[1,'#0000']]);const o=mesh(new THREE.PlaneGeometry(w,d),aoM,x,.24,z,p);o.rotation.x=-Math.PI/2}
function ring(B){tripod(B,2.4,-4,2,.45);mesh(new THREE.TorusGeometry(.42,.045,24,64),LED(),2.4,2.45,-4,B);rbox(.14,.26,.03,BK(),2.4,2.45,-4,B);ao(B,2.4,-4,1.3,1.3)}
function pelican(p,x,y,z,w=.7){rbox(w,.32,.5,X(0x141516,.6,.2),x,y,z,p,.07);for(let i=-2;i<3;i++)rbox(.04,.26,.03,X(0x1c1d1f,.5),x+i*w/6,y,z+.25,p,.01);for(const a of[-.22,.22])rbox(.08,.09,.04,CH(),x+a*w,y+.06,z+.27,p,.01);rod([x-.12,y+.19,z],[x+.12,y+.19,z],.025,BK(),p)}
function shelf(p,w,hh,cams,t){for(const x of[-w/2,w/2])for(const z of[-.35,.35])rod([x,.2,z],[x,hh,z],.035,BK(),p);[.45,1.15,1.9].forEach((y,i)=>{rbox(w+.1,.08,.8,PBR.wood(),0,y,0,p,.02);if(i==0){pelican(p,-w/4,y+.2,0);pelican(p,w/4,y+.2,0)}else for(let k=0;k<3;k++){const x=(k-1)*w*.3;if(cams&&i==2)camModel(Math.min(t,3),p).position.set(x,y+.24,0);else{zc(.11,.11,.28,BK(),x,y+.15,0,p);ball(.09,X(0x0b1a44,.05,.9),x,y+.15,.15,p,1,1,.3)}}})}
function stations(B,t){const G=(x,z,ry=0)=>{const g=joint(B,x,0,z);g.rotation.y=ry;return g},dk=G(0,-4),w=t>1?3.6:2.4;
 rbox(w+1,.03,3,PBR.cloth('rug','#2b2a2e'),0,.24,.4,dk,.01);rbox(w,.12,1.2,PBR.wood(),0,1.12,0,dk);
 for(const x of[-w/2+.2,w/2-.2]){rod([x,.22,-.45],[x,1.06,-.1],.04,BK(),dk);rod([x,.22,.45],[x,1.06,.1],.04,BK(),dk);ao(dk,x,0,.7,1.4)}
 for(const x of t==1?[0]:t<4?[-.6,.6]:[-1.15,0,1.15]){rod([x,1.18,-.4],[x,1.65,-.4],.03,BK(),dk);rbox(1.08,.64,.04,BK(),x,1.75,-.32,dk,.012);mesh(new THREE.PlaneGeometry(1.03,.59),new THREE.MeshBasicMaterial({map:screen}),x,1.75,-.298,dk)}
 rbox(1.5,.012,.5,X(0x111114,.95),0,1.19,.25,dk,.004);rbox(.8,.04,.25,BK(),-.1,1.22,.25,dk,.012);for(let i=0;i<48;i++)rbox(.045,.02,.045,X(0x34363b,.5),-.45+(i%12)*.064,1.25,.17+(i/12|0)*.055,dk,.006);ball(.07,BK(),.55,1.22,.27,dk,.8,.45,1.2);cyl(.07,.065,.16,X(0xe9e4da,.3),.95,1.27,.2,dk,24);
 if(t>1){for(const x of[-w/2+.15,w/2-.15]){rbox(.22,.38,.22,BK(),x,1.37,-.15,dk);zc(.075,.04,.03,X(0xe3b62b,.6),x,1.32,-.025,dk)}
  rbox(.35,.8,.7,BK(),w/2+.35,.64,0,dk);rbox(.02,.66,.55,X(0x3a2410,.05,.9),w/2+.165,.64,0,dk,.005);for(const y of[.45,.7,.95])mesh(new THREE.TorusGeometry(.09,.012,8,24),LED(),w/2+.15,y,0,dk).rotation.y=Math.PI/2}
 const ch=G(0,-2.75);for(let i=0;i<5;i++){const a=i*1.257,x=Math.sin(a)*.42,z=Math.cos(a)*.42;rod([0,.42,0],[x,.34,z],.03,BK(),ch);ball(.07,BK(),x,.29,z,ch)}rod([0,.4,0],[0,.75,0],.05,CH(),ch);rbox(.62,.12,.6,PBR.cloth('seat','#1d1e22'),0,.8,0,ch,.05);rbox(.58,.7,.08,PBR.cloth('seat'),0,1.3,.32,ch,.04);for(const x of[-.36,.36]){rod([x,.8,.05],[x,1.05,.05],.025,BK(),ch);rbox(.09,.06,.4,BK(),x,1.08,0,ch,.025)}ao(ch,0,0,1.2,1.2);
 const rk=G(-4,-1,Math.PI/2);shelf(rk,1.9,2.1,true,t);camModel(t,rk).position.set(0,2.2,0);ao(rk,0,0,2.4,1.3);
 const sf=G(4,-1),em=X(0x14493a,.4,.55);rbox(1.05,1.9,.9,em,0,1.17,0,sf,.07);rbox(.88,1.7,.05,em,0,1.17,.46,sf,.02);for(const y of[.6,1.7])cyl(.05,.05,.3,CH(),-.48,y,.48,sf);rbox(.5,.55,.05,CH(),.05,1.55,.5,sf,.02);rbox(.36,.17,.02,new THREE.MeshBasicMaterial({color:0x8fe8ff}),.05,1.68,.535,sf,.005);for(let i=0;i<12;i++)rbox(.07,.05,.02,X(0x222428,.4),-.05+(i%3)*.1,1.54-(i/3|0)*.07,.535,sf,.008);rbox(.3,.03,.02,BK(),.05,1.17,.53,sf,.006);rod([.15,.9,.55],[.38,.9,.55],.03,CH(),sf);ao(sf,0,0,1.6,1.5);
 const up=G(4,3);rbox(.95,1.15,.85,X(0xd5a021,.55,.2),0,.8,0,up,.05);rbox(.75,.04,.52,BK(),0,1.4,0,up,.015);for(let i=0;i<40;i++)rbox(.055,.01,.05,X(0x3a3c42,.5),-.3+(i%10)*.067,1.425,-.14+(i/10|0)*.065,up,.004);const lid=joint(up,0,1.42,-.25);lid.rotation.x=-.2;rbox(.75,.5,.025,BK(),0,.25,0,lid,.01);mesh(new THREE.PlaneGeometry(.69,.43),new THREE.MeshBasicMaterial({map:screen}),0,.25,.015,lid);ao(up,0,0,1.5,1.4)}
function drape(p,w,hh,m,x,z,ry,sweep){const g=new THREE.PlaneGeometry(w,hh,48,28),a=g.attributes.position;for(let i=0;i<a.count;i++){const u=a.getX(i),v=a.getY(i)+hh/2,f=sweep?Math.max(0,1-v/.9):0;a.setXYZ(i,u,Math.max(v,f*.05),Math.sin(u*(sweep?5:11))*(sweep?.05:.12)+Math.sin(u*13+v)*.02+f*f*1.3)}g.computeVertexNormals();m.side=2;const o=mesh(g,m,x,.24,z,p);o.rotation.y=ry;return o}
function studio(B,t,h,H){const gx=-h+.7;drape(B,5.6,4.2,PBR.cloth('green','#1fa84a'),gx,3,Math.PI/2,true);
 for(const z of[0,6]){tripod(B,gx,z,4.5,.55);ao(B,gx,z,1.5,1.5)}rod([gx,4.45,0],[gx,4.45,6],.05,BK(),B);pelican(B,gx+.7,.42,6.8,1);
 for(const z of[.5,6]){const x=-h+3;tripod(B,x,z,2.6);ao(B,x,z,1.7,1.7);const s=joint(B,x,2.8,z);s.rotation.y=Math.PI/2+(z<3?-.3:.3);
  const q=cyl(.78,.3,.45,X(0x0c0c0d,.9),0,0,0,s,4);q.rotation.set(Math.PI/2,Math.PI/4,0);mesh(new THREE.PlaneGeometry(1.06,1.06),LED(),0,0,.235,s);for(let i=-2;i<3;i++){rbox(1.08,.008,.005,X(0x998877),0,i*.2,.24,s,.001);rbox(.008,1.08,.005,X(0x998877),i*.2,0,.24,s,.001)}rbox(.35,.4,.16,BK(),0,0,-.3,s);
  const l=new THREE.PointLight(0xffdfb0,.7,11,2);l.position.set(x+.8,2.7,z);B.add(l);mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x,2,z),V(x-.2,.27,z+.3),V(x-1,.26,z-.8),V(-h+.3,.26,z-1.5)]),40,.022,6),X(0x08080a,.6),0,0,0,B)}
 tripod(B,-h+2,5,3.3);rod([-h+1.4,3.3,5],[-h+4.6,3.2,5],.035,BK(),B);cyl(.18,.18,.2,BK(),-h+1.4,3.15,5,B);
 const bl=joint(B,-h+4.7,3.05,5);bl.rotation.z=1.57;bl.add(createCapsule(.14,.4,X(0x6a6a6a,1)));
 for(const x of[-h+.35,-h/2,h/2,h-.35])rbox(.45,H,.45,PBR.wall(),x,H/2,-h+.35,B);
 for(let z=-h+.4;z<h;z+=h/2){rbox(2*h,.1,.18,BK(),0,H+.25,z,B,.02);rbox(2*h,.1,.18,BK(),0,H-.15,z,B,.02);for(let x=-h;x<h;x+=1.2)rod([x,H-.15,z],[x+.6,H+.25,z],.025,BK(),B)}
 winM=winM||new THREE.MeshBasicMaterial({map:cv(512,(g,n)=>{const q=g.createLinearGradient(0,0,0,n);q.addColorStop(0,'#9fd0ff');q.addColorStop(1,'#fff1d0');g.fillStyle=q;g.fillRect(0,0,n,n);for(let i=0;i<260;i++){g.fillStyle=['#3d6b3a','#5d8a47','#2f5232'][i%3];g.beginPath();g.arc(R2()*n,n-R2()*R2()*330,8+R2()*25,0,7);g.fill()}},1)});
 for(const[x,z,ry]of[[-h*.6,-h+.22,0],[h*.6,-h+.22,0],[h-.22,-h*.4,-1.57],[h-.22,h*.35,-1.57]]){const wg=joint(B,x,H-1.3,z);wg.rotation.y=ry;mesh(new THREE.PlaneGeometry(3.6,1.4),winM,0,0,0,wg);for(const y of[-.72,0,.72])rbox(3.7,.07,.08,BK(),0,y,.03,wg,.01);for(const a of[-1.82,-.6,.6,1.82])rbox(.07,1.5,.08,BK(),a,0,.03,wg,.01);rbox(2.2,.07,.1,LED(),0,-1.15,.08,wg,.02)}
 for(let x=-1.9;x<=1.9;x+=.16)rbox(.09,H-.3,.12,PBR.wood(),x,H/2,-h+.27,B,.015);
 const logo=cv(512,(g,n)=>{g.fillStyle='#14110e';g.fillRect(0,0,n,n);g.strokeStyle=g.fillStyle='#e3b65a';g.lineWidth=12;g.beginPath();g.arc(256,185,105,0,7);g.stroke();for(let i=0;i<6;i++){g.beginPath();g.arc(256+Math.cos(i*1.047)*58,185+Math.sin(i*1.047)*58,27,0,7);g.fill()}g.textAlign='center';g.font='bold 46px sans-serif';const w=((S.companyName||user+' Studio')+(S.ssmRegistered?' SDN. BHD.':'')).toUpperCase().split(' '),m=Math.ceil(w.length/2);g.fillText(w.slice(0,m).join(' '),256,380,480);g.fillText(w.slice(m).join(' '),256,440,480)},1);
 rbox(2.3,2.3,.1,BK(),0,H-1.6,-h+.4,B,.03);mesh(new THREE.PlaneGeometry(2.15,2.15),new THREE.MeshStandardMaterial({map:logo,emissive:0x554433,emissiveMap:logo}),0,H-1.6,-h+.46,B);
 for(const x of[-3,3]){const l=new THREE.PointLight(0xffa54a,.9,9,2);l.position.set(x,H-2.6,-h+1);B.add(l)}
 const tape=cv(128,(g)=>{g.fillStyle='#e8b91c';g.fillRect(0,0,128,128);g.fillStyle='#111';for(let x=-128;x<256;x+=64){g.beginPath();g.moveTo(x,128);g.lineTo(x+32,128);g.lineTo(x+160,0);g.lineTo(x+128,0);g.fill()}},1);tape.repeat.set(30,1);const tp=mesh(new THREE.PlaneGeometry(1.6*h,.25),new THREE.MeshStandardMaterial({map:tape}),0,.235,h-2.5,B);tp.rotation.set(-Math.PI/2,0,.08);
 drape(B,3,H-.4,PBR.cloth('drape','#1b181c'),-h+1.8,-h+.9,0,false);
 const pl=joint(B,-h+1.6,0,h-1.4);cyl(.45,.32,.7,X(0xb5653f,.85),0,.55,0,pl,32);for(let i=0;i<26;i++){const a=i*2.4,r=.3+i%5*.13,y=1.2+i%7*.2,e=[Math.sin(a)*r,y,Math.cos(a)*r];rod([0,.85,0],e,.012,X(0x3d5a2a,.8),pl);const lf=ball(.22,X(i%2?0x2f6b34:0x44873d,.45),...e,pl,.55,.08,1.4);lf.rotation.set(.4,a,0)}ao(pl,0,0,1.5,1.5);
 const pr=joint(B,h-.8,0,-2.5);pr.rotation.y=-1.57;shelf(pr,2.6,3,false,t);ao(pr,0,0,3,1.3);for(let i=0;i<3;i++)mesh(new THREE.TorusGeometry(.25,.03,8,32),X(0x0b0b0c,.6),-.8+i*.8,2.65,-.35,pr);
 for(const x of[1.7,2.25])rod([x,.25,.9],[x,3,-.3],.04,CH(),pr);for(let i=1;i<8;i++)rod([1.7,.25+i*.34,.9-i*.15],[2.25,.25+i*.34,.9-i*.15],.028,CH(),pr);
 rayM=rayM||fade([[0,'#ffd98a00'],[.5,'#ffd98a'],[1,'#ffd98a00']],{line:1,m:{blending:2,side:2,opacity:.1}});for(const x of[-h*.6,h*.6]){const r=mesh(new THREE.PlaneGeometry(2.6,H*1.25),rayM,x+.8,H/2,-h+2.3,B);r.rotation.set(-.65,0,.25)}
 const a=[];for(let i=0;i<250;i++)a.push((R2()-.5)*2*h,.4+R2()*H,(R2()-.5)*2*h);const dg=new THREE.BufferGeometry();dg.setAttribute('position',new THREE.Float32BufferAttribute(a,3));dust=new THREE.Points(dg,new THREE.PointsMaterial({color:0xffdc90,size:.03,transparent:true,opacity:.7,depthWrite:false}));B.add(dust)}
const pm=new THREE.PMREMGenerator(R),envS=new THREE.Scene();envS.add(new THREE.Mesh(new THREE.SphereGeometry(20),new THREE.MeshBasicMaterial({color:0x35302c,side:1})));
for(const[x,y,z,c]of[[0,12,0,0x9ab4d8],[-10,3,2,0xffe2b8],[9,4,-6,0xfff4e0]]){const q=new THREE.Mesh(new THREE.BoxGeometry(5,5,5),new THREE.MeshBasicMaterial({color:c}));q.position.set(x,y,z);envS.add(q)}
scene.environment=pm.fromScene(envS,.04).texture;
const cubeRT=new THREE.WebGLCubeRenderTarget(256),probe=new THREE.CubeCamera(.3,60,cubeRT);scene.add(probe);
function updateProbe(){if(!studioFloor||!home||GQ=='MEDIUM')return;const v=av.visible;av.visible=false;studioFloor.visible=false;probe.position.set(home.x,1.6,home.z);probe.update(R,scene);av.visible=v;studioFloor.visible=true;
 const rt=pm.fromCubemap(cubeRT.texture),m=studioFloor.material;m.envMap=rt.texture;m.envMapIntensity=1.45;m.needsUpdate=true;if(probeRT)probeRT.dispose();probeRT=rt}
function setQuality(q){GQ=q;R.setPixelRatio(Math.min(devicePixelRatio,q=='ULTRA'?2:q=='HIGH'?1.25:1));R.setSize(innerWidth,innerHeight);const n=q=='MEDIUM'?1024:2048;sun.shadow.mapSize.set(n,n);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}if(q=='MEDIUM'&&studioFloor){studioFloor.material.envMap=null;studioFloor.material.needsUpdate=true}probeT=.1}
function studioTick(dt){const near=home&&Math.hypot(P.position.x-home.x,P.position.z-home.z)<20,c=sun.shadow.camera,e=near?18:40;if(c.right!=e){Object.assign(c,{left:-e,right:e,top:e,bottom:-e});c.updateProjectionMatrix()}
 const hr=day*8|0;if(hr!=lastHour){lastHour=hr;probeT=.3}if(probeT>0&&(probeT-=dt)<=0&&near)updateProbe();
 const night=U.o.value;if(winM)winM.color.setScalar(1-night*.85);if(rayM)rayM.opacity=.12*(1-night);if(dust)dust.position.y=Math.sin(clock*.3)*.25}
authScreen();requestAnimationFrame(loop);

/* ===== EXTENSIONS: SSM, traffic ===== */
(()=>{
const FEE=50000,SX=50,SZ=-10,DOOR={x:SX,z:SZ+9};
[0,0,2500,15000,120000,400000].forEach((c,i)=>{if(i){TIERS[i].c=c;TIERS[i].m=[0,1,2.2,4.8,10.5,24][i]}});
zones.forEach(q=>q.b0=q.b*4);
const company=()=>(S.companyName||user+' Studio'),brand=()=>S.ssmRegistered?company().toUpperCase()+' SDN. BHD.':company();

/* Menara SSM */
const std2=(c,r,m,e)=>new THREE.MeshStandardMaterial({color:lin(c),roughness:r,metalness:m,emissive:lin(e||0)});
const glass=std2(0x2aa9b8,.15,.35,0xffc56b),silver=std2(0xc5ccd4,.35,.6);glows.push(glass);
cyl(6,6,26,glass,SX,13,SZ,scene,40);
for(let y=4;y<=26;y+=2.4)cyl(6.3,6.3,.8,0xf4f4ef,SX,y,SZ,scene,40);
const roof=cyl(9,9,.7,silver,SX,28,SZ+1,scene,3);roof.rotation.x=-.14;
box(6,17,.5,0x14283a,SX,11,SZ+6.2);
for(let i=-2;i<=2;i++)box(.18,17-Math.abs(i)*3,.3,0xffffff,SX+i*1.1,11-Math.abs(i)*1.5,SZ+6.6);
for(const s of[-1,1])box(.9,19,.9,silver,SX+s*3.2,12,SZ+6.6).rotation.z=s*.17;
box(10,.6,4,0xf4f4ef,SX,3.6,SZ+7);box(5,3,.3,glass,SX,1.5,SZ+6.3);
label('SSM',SX,24,SZ+7,scene,8);label('MENARA SSM',SX,5,DOOR.z,scene,6);
cyl(1.6,1.6,.15,new THREE.MeshBasicMaterial({color:0x3c8cff}),DOOR.x,.2,DOOR.z,scene,24);
walls.push(rect(SX,SZ,12.6,13,28));

/* Registration and naming */
function certificate(){modal(`<h2>SSM Certificate of Incorporation</h2><p><b>${esc(brand())}</b></p><p>Registration No. ${S.ssmNo}<br>Date: ${S.ssmDate}<br>Status: Film Production Company</p><p><small>Fictional, in-game only.</small></p><button id="x">Done</button>`,'cert');btn('x',close)}
function portal(){if(S.ssmRegistered)return certificate();
 modal(`<h2>SSM Incorporation Portal</h2><p>Register <b>${esc(company())}</b> as SDN. BHD.<br>Fee: RM ${FEE.toLocaleString()} (Bank first, then Cash)<br>Unlocks Tiers 4–5 and +25% payout.</p><button id="rs">Register</button><button id="x">Close</button>`,'ssm');btn('x',close);
 btn('rs',()=>{const have=S.cash+S.bank;if(have<FEE){close();return toast('You need RM '+(FEE-have).toLocaleString()+' more.')}
  const b=Math.min(S.bank,FEE);S.bank-=b;S.cash-=FEE-b;S.ssmRegistered=true;const d=new Date();S.ssmDate=d.toLocaleDateString('en-MY');S.ssmNo=d.getFullYear()+'01048291 (1548291-X)';save();if(home)build();hud();sfx('fanfare');certificate()})}
function naming(){modal(`<h2>Name Your Studio</h2><input id="cname" maxlength="24" placeholder="e.g. Horizon Studios"><button id="ok">Save</button><p id="err"></p>`,'name');
 btn('ok',()=>{const n=$('cname').value.trim();if(n.length<3)return $('err').textContent='Use 3–24 characters.';S.companyName=n;save();build();close()})}

/* Hooks into the game */
const O={claim,build,hud,shop,interact,drawMap};
claim=p=>{O.claim(p);if(!S.companyName)naming()};
build=()=>{O.build();base.children.filter(c=>c.isSprite&&c.scale.x===16).forEach(c=>base.remove(c));
 const h=[0,12,15,18,23,30][S.tier]/2;label(brand(),0,S.tier==5?8:6,h+1,base,S.tier==5?16:9)};
hud=()=>{O.hud();if(!S)return;zones.forEach(q=>q.b=q.b0*(S.ssmRegistered?1.25:1));
 $('hud').insertAdjacentHTML('afterbegin',`<span style="color:${S.ssmRegistered?'#ffd45a':'#8fd8ff'}"><b>${S.ssmRegistered?'FILM PRODUCTION CO.':'CONTENT CREATOR'}</b> · ${esc(brand())}</span>`);
 if(home||S.ssmRegistered)$('hud').insertAdjacentHTML('beforeend',`<span>Month ${1+((S.day||0)/30|0)} · Day ${1+(S.day||0)%30}</span><button onclick="hr()">HR ${count()}${S.due?' ⚠':''}</button>`);
 const vr=S.videos.filter(viralOn);if(vr.length)$('hud').insertAdjacentHTML('beforeend',`<span style="color:#ff8a3d;text-shadow:0 0 10px #f60">🔥 VIRAL RM ${Math.round(vr.reduce((a,v)=>a+rate(v),0)).toLocaleString()}/min</span>`)};
shop=()=>{if(S.tier!=3||S.ssmRegistered)return O.shop();
 modal('<h2>Studio upgrades</h2><p>🔒 Requires SSM Registration (SDN. BHD. — RM 50,000)</p><button id="rs">Register SSM</button><button id="x">Close</button>','shop');btn('x',close);btn('rs',portal)};
interact=()=>nearCar()?{t:'Enter '+CARS[nearCar().id][0],go:()=>enter(nearCar())}:Math.hypot(P.position.x-SHOP.x,P.position.z-SHOP.z)<3?{t:'Open Car Showroom',go:dealer}:Math.hypot(P.position.x-DOOR.x,P.position.z-DOOR.z)<3?{t:S.ssmRegistered?'View SSM Certificate':'Register with SSM',go:portal}:O.interact();
drawMap=()=>{O.drawMap();const x=90+SX*.69,y=90+SZ*.69;mg.fillStyle='#2457d6';mg.fillRect(x-6,y-6,12,12);mg.fillStyle='#ffd45a';mg.font='bold 9px sans-serif';mg.fillText('S',x-3,y+3)};

/* Traffic: Saga-style sedan and Myvi-style hatchback */
const basic=c=>new THREE.MeshBasicMaterial({color:c});
function profile(pts,w,m,g){const s=new THREE.Shape();pts.forEach(([a,b],i)=>i?s.lineTo(a,b):s.moveTo(a,b));
 const geo=new THREE.ExtrudeGeometry(s,{depth:w,bevelEnabled:true,bevelSize:.08,bevelThickness:.08,bevelSegments:2});geo.translate(0,0,-w/2);const o=mesh(geo,m,0,0,0,g);o.castShadow=true}
function car(hatch,color){const g=new THREE.Group(),b=new THREE.Group(),paint=std2(color,.3,.4),dark=std2(0x14202b,.15,.5),tail=basic(0x7a0000),wheels=[];g.add(b);b.rotation.y=-Math.PI/2; /* profile +x = front */
 profile(hatch?[[-1.8,.4],[1.9,.4],[2,.85],[1.1,1.15],[-1.85,1.2]]:[[-2.2,.45],[2.2,.45],[2.25,.8],[.9,1.05],[-2.2,1.1]],1.7,paint,b);
 profile(hatch?[[-1.75,1.2],[1.1,1.15],[.35,1.9],[-1.35,1.95]]:[[-1.3,1.08],[.95,1.05],[.25,1.75],[-.8,1.75]],1.5,dark,b);
 box(hatch?1.7:1.1,.1,1.6,paint,hatch?-.5:-.28,hatch?1.99:1.79,0,b);
 const f=hatch?2.05:2.3;box(.1,.14,1.9,0x111111,f-.05,.55,0,b);box(.08,.25,.6,0x111111,f,.8,0,b);box(.06,.2,.55,0x050505,f+.06,.55,0,b);box(.06,.05,.4,0xffffff,f+.1,.55,0,b);
 for(const s of[-1,1]){box(.08,.18,.42,basic(0xfff3c4),f,.82,s*.6,b);box(.08,.2,.35,tail,hatch?-1.93:-2.3,.95,s*.65,b);box(.15,.15,.25,paint,.75,1.2,s*1,b);
  for(const x of[-1.35,1.35]){const w=new THREE.Group();w.position.set(x,.42,s*.88);b.add(w);wheels.push(w);
   cyl(.42,.42,.28,0x151515,0,0,0,w,18).rotation.x=Math.PI/2;cyl(.27,.27,.3,0xcfd3d8,0,0,0,w,14).rotation.x=Math.PI/2;
   if(hatch)for(let i=0;i<3;i++)box(.5,.07,.32,0x222222,0,0,0,w).rotation.z=i*Math.PI/3;else cyl(.1,.1,.34,paint,0,0,0,w).rotation.x=Math.PI/2}}
 scene.add(g);return{g,tail,wheels}}
const lanes=[];for(const v of[-30,30])lanes.push([1,0,v],[-1,0,v]);for(const v of[-35,35])lanes.push([0,1,v],[0,-1,v]);
const cars=Array.from({length:12},(_,i)=>{const hatch=i%2,c=car(hatch,(hatch?[0xc9df3a,0xf2f2f2,0x1677e8,0x777d85]:[0xa81522,0xf1eee6,0xb8bec6,0x1b2a5c])[(i>>1)%4]),[dx,dz,v]=lanes[i%8],t=i<8?-70+i*9:45+i*4;
 c.dx=dx;c.dz=dz;c.g.position.set(dx?t:v+dz*2,0,dz?t:v-dx*2);c.g.rotation.y=Math.atan2(dx,dz);return c});
let last=performance.now();
(function drive(now){requestAnimationFrame(drive);const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;const ph=(now/1000)%16;
 for(const c of cars){const p=c.g.position,ahead=(q,r)=>{const x=q.x-p.x,z=q.z-p.z,a=x*c.dx+z*c.dz;return a>0&&a<r&&Math.abs(x*c.dz-z*c.dx)<1.8};
  const green=c.dx?ph<6:ph>=8&&ph<14,red=!green&&(c.dx?[-35,35]:[-30,30]).some(i=>{const d=(i-(c.dx?p.x:p.z))*(c.dx||c.dz);return d>5.5&&d<7.5});
  const stop=red||ahead(P.position,7)||cars.some(o=>o!==c&&ahead(o.g.position,6.5));
  const v=stop?0:8;p.x+=c.dx*v*dt;p.z+=c.dz*v*dt;if(Math.abs(p.x)>128)p.x=-Math.sign(p.x)*128;if(Math.abs(p.z)>128)p.z=-Math.sign(p.z)*128;
  c.tail.color.set(stop?0xff2020:0x7a0000);c.wheels.forEach(w=>w.rotation.z-=v*dt/.42)}
})(last);

/* Kedai Kereta Malaysia and drivable vehicles */
const SHOP={x:205,z:-21},CARS={saga:['Proton Saga Classic',8000,18,10],myvi:['Perodua Myvi',18000,21,14],van:['White Production Van',35000,17,9],suv:['Proton X70-style SUV',95000,27,16]},mine={};
box(12,.3,9,0xe8e8e8,205,4.2,-14);box(11.5,4,.3,0x2b3a55,205,2,-10);for(const x of[199.2,205,210.8])box(.25,4,.25,0xffffff,x,2,-18.2);
mesh(new THREE.BoxGeometry(11.5,4,8),new THREE.MeshStandardMaterial({color:0x9fd8f0,transparent:true,opacity:.25,roughness:.1}),205,2,-14);
label('KEDAI KERETA MALAYSIA',205,5.6,-18,scene,11);cyl(1.4,1.4,.15,new THREE.MeshBasicMaterial({color:0xff8a3d}),SHOP.x,.2,SHOP.z);walls.push(rect(205,-14,12,9,4.5));
car(true,0xc9df3a).g.position.set(192,0,-18);
function big(color,van){const g=new THREE.Group(),b=new THREE.Group(),paint=std2(color,.3,.3),dark=std2(0x14202b,.15,.5),tail=basic(0x7a0000),wheels=[];g.add(b);b.rotation.y=-Math.PI/2;scene.add(g);
 box(4.8,van?1.1:.8,2.1,paint,0,van?1:.9,0,b);box(van?4.2:2.8,van?1.1:.75,2,paint,van?-.3:-.4,van?2.1:1.65,0,b);box(.1,.7,1.8,dark,van?1.82:1.02,van?2.1:1.65,0,b);
 for(const s of[-1,1]){box(van?1:2.4,.55,.04,dark,van?1.1:-.4,van?2.2:1.7,s*1.02,b);box(.1,.2,.4,basic(0xfff3c4),2.42,1,s*.7,b);box(.1,.3,.25,tail,-2.42,1.1,s*.85,b);
  for(const x of[-1.55,1.55]){const w=new THREE.Group();w.position.set(x,.48,s*1);w.front=x>0;b.add(w);wheels.push(w);cyl(.48,.48,.3,0x151515,0,0,0,w,18).rotation.x=Math.PI/2;box(.55,.1,.33,0xcfd3d8,0,0,0,w);box(.1,.55,.33,0xcfd3d8,0,0,0,w)}}
 if(van){for(const s of[-.8,.8])box(3.8,.1,.1,0x333333,-.3,2.82,s,b);for(const x of[-2,-1,0,1])box(.1,.1,1.8,0x333333,x,2.82,0,b);box(.04,1.8,.04,0x555555,-2.43,1.6,0,b);for(const s of[-1,1]){const l=label(brand(),0,0,0,b,1);const m=new THREE.Mesh(new THREE.PlaneGeometry(3,.56),new THREE.MeshBasicMaterial({map:l.material.map}));b.remove(l);m.position.set(-.5,1.15,s*1.07);m.rotation.y=s>0?0:Math.PI;b.add(m)}}
 return{g,tail,wheels}}
function spawn(id,i){const c=id=='saga'?car(false,0xa81522):id=='myvi'?car(true,0xc9df3a):big(id=='van'?0xffffff:0x23344f,id=='van');c.id=id;c.v=0;mine[id]=c;if(id=='van')scene.userData.van=c.g;park(c,i)}
function park(c,i){c.v=0;if(home)c.g.position.set(home.x-9+i*6,0,home.z+(home.z<0?19:-19));else c.g.position.set(190+i*6,0,-22);c.g.rotation.y=0}
recall=()=>{drv=null;Object.values(mine).forEach(park);toast('Vehicles parked at your base.')};
let homeWas=null;const spd=document.createElement('div');spd.style.cssText='position:fixed;left:16px;bottom:20px;font:bold 22px monospace;text-shadow:0 2px 4px #000;z-index:3';document.body.appendChild(spd);
setInterval(()=>{if(!user||!S)return;S.cars=S.cars||{};Object.keys(CARS).forEach((id,i)=>{if(S.cars[id]&&!mine[id])spawn(id,i)});if(home!==homeWas){homeWas=home;Object.values(mine).forEach(park)}},500);
function dealer(){S.cars=S.cars||{};modal('<h2>Kedai Kereta Malaysia</h2>'+Object.entries(CARS).map(([id,[n,p]])=>S.cars[id]?`<p>${n}: owned</p>`:`<button id="b_${id}">${n} · RM ${p.toLocaleString()}</button>`).join('')+'<button id="x">Close</button>','dealer');btn('x',close);
 for(const id in CARS)if(!S.cars[id])btn('b_'+id,()=>{const p=CARS[id][1];if(S.cash+S.bank<p){close();return toast('Not enough money yet.')}const k=Math.min(S.bank,p);S.bank-=k;S.cash-=p-k;S.cars[id]=true;save();close();sfx('fanfare');toast(CARS[id][0]+' is yours. Find it at your base.')})}
const nearCar=()=>Object.values(mine).find(c=>c.g.position.distanceTo(P.position)<3.8);
function enter(c){drv=c;spd.textContent=''}
function leave(){const c=drv,a=c.g.rotation.y;drv=null;c.v=0;const x=c.g.position.x+Math.cos(a)*2.6,z=c.g.position.z-Math.sin(a)*2.6;P.position.set(x,getTerrainHeight(x,z),z);spd.textContent=''}
addEventListener('keydown',e=>{if(e.code!='KeyF'||e.repeat||ui||rec)return;if(drv)leave();else{const c=nearCar();if(c)enter(c)}});
onDrive=dt=>{const c=drv,o=c.g.position,[,,max,acc]=CARS[c.id],k=(a,b)=>ui?0:(keys[a]?1:0)-(keys[b]?1:0),th=k('KeyW','KeyS'),st=k('KeyA','KeyD');
 c.v+=th*acc*dt*(th*c.v<0?2:1);c.v*=1-dt*(keys.Space?4:th?.1:.8);c.v=Math.max(-7,Math.min(max,c.v));c.g.rotation.y+=st*dt*1.9*Math.max(-1,Math.min(1,c.v/7));
 const a=c.g.rotation.y,f=V(Math.sin(a),0,Math.cos(a)),n=o.clone().addScaledVector(f,c.v*dt),nose=n.clone().addScaledVector(f,c.v<0?-2.2:2.2);
 if(walls.concat(baseWalls).some(w=>nose.x>w.x1-.6&&nose.x<w.x2+.6&&nose.z>w.z1-.6&&nose.z<w.z2+.6)||cars.some(t=>t.g.position.distanceTo(nose)<1.8)||Math.abs(n.x)>395||Math.abs(n.z)>395)c.v*=-.25;else o.copy(n);o.y=getTerrainHeight(o.x,o.z);c.g.rotation.order='YXZ';c.g.rotation.x=-Math.atan((getTerrainHeight(o.x+f.x*2,o.z+f.z*2)-getTerrainHeight(o.x-f.x*2,o.z-f.z*2))/4);
 c.tail.color.set(keys.Space||th<0?0xff2020:0x7a0000);c.wheels.forEach(w=>{w.rotation.z-=c.v*dt/.45;w.rotation.y=(w.front===undefined?w.position.x>0:w.front)?st*.4:0});
 P.position.copy(o);P.rotation.y=a;av.visible=false;if(vm)vm.visible=false;cam.position.copy(o).addScaledVector(f,-10);cam.position.y=Math.max(o.y+4.8,getTerrainHeight(cam.position.x,cam.position.z)+1);cam.lookAt(o.x+f.x*3,o.y+1.6,o.z+f.z*3);
 spd.textContent=Math.round(Math.abs(c.v)*4)+' km/h  [F] exit'};
})();

/* ===== UI, filming, crew, pedestrians ===== */
(()=>{
const add=(tag,o,p=document.body)=>p.appendChild(Object.assign(document.createElement(tag),o));
add('link',{rel:'stylesheet',href:'https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;800&family=JetBrains+Mono&display=swap'},document.head);
add('style',{textContent:`
body,button,input{font-family:Outfit,sans-serif!important}
.p,.card,#toast,#key{background:#10203a80!important;backdrop-filter:blur(14px);border:1px solid #ffffff38!important;border-radius:18px!important;box-shadow:0 10px 30px #0005,inset 0 1px #fff4}
#hud{background:none!important;border:0!important;box-shadow:none;backdrop-filter:none;padding:0;gap:8px}
#hud>span{padding:8px 14px;border-radius:99px;background:#10203a99;border:1px solid #fff3}#hud>span:nth-child(3){margin-left:auto}#hud button{margin:0;border-radius:99px}
#obj{top:110px;border-left:0!important;background:linear-gradient(90deg,#10203acc,#10203a00)!important;border:0!important;box-shadow:none}#obj b::before{content:'◆ ';color:#ffd45a}
.card{border-image:none!important;border-top:1px solid #fff6!important;animation:pop .25s}@keyframes pop{from{opacity:0;transform:scale(.94)}}
h2{font:800 28px Outfit,sans-serif!important}input{background:#ffffffe8;border-radius:10px!important}
button{border-radius:12px!important;background:linear-gradient(#ffe59a,#f2b63d)!important;box-shadow:0 4px #9a6b18;transition:transform .15s}button:hover{transform:translateY(-2px)}button:active{transform:translateY(3px);box-shadow:none}
.g{background:#ffffff22!important;color:#fff!important;min-width:45%;padding:18px}.g.on{outline:2px solid #ffd45a}
#modal:has(#un){background:none;justify-content:flex-end;padding-right:4vw}
#map{border-radius:50%;border:4px solid #fff6;box-shadow:0 8px 24px #0006}#prompt{display:none!important}
#toast,#key{position:fixed;left:50%;transform:translateX(-50%);padding:10px 18px;z-index:4;pointer-events:none;transition:.3s}#toast{top:64px}#key{bottom:30px}#toast:empty,#key:empty{opacity:0}
kbd{background:#fff;color:#123;border-radius:6px;padding:2px 9px;box-shadow:0 3px #999;margin-right:10px}
#view{inset:0;border:0;padding:0;font-family:'JetBrains Mono',monospace}#view>div{position:absolute;left:0;right:0;padding:14px 24px}#view i{background:#ff4d5e}
#view .top{top:0}#view .bot{bottom:0}#view.cine>div{background:#000;height:12vh}
#view.cine::before{content:'+';position:absolute;inset:12vh 0;display:grid;place-items:center;font-size:30px;background:linear-gradient(90deg,transparent 33.2%,#fff4 33.3%,transparent 33.5%,transparent 66.4%,#fff4 66.6%,transparent 66.8%),linear-gradient(transparent 33.2%,#fff4 33.3%,transparent 33.7%,transparent 66.3%,#fff4 66.6%,transparent 67%)}
#view.vlog::before{content:'';position:absolute;top:8%;bottom:8%;left:50%;width:48vh;transform:translateX(-50%);border:2px solid #fff9;border-radius:30px}`},document.head);
const toastEl=add('div',{id:'toast'}),key=add('div',{id:'key'});let tt;
toast=t=>{toastEl.textContent=t.replace(/\$(?=\d)/g,'RM ');clearTimeout(tt);tt=setTimeout(()=>toastEl.textContent='',3500)};

/* Cinema viewfinder */
$('view').innerHTML='<div class="top"><b id="vmode"></b> <span id="tc"></span><div id="crew"></div></div><div class="bot"><span id="tel"></span> <i id="rec"></i></div>';

/* Actors and crew */
const cast=[],cset=new THREE.Group();scene.add(cset);cset.visible=false;
const lamp=new THREE.PointLight(0xffe2b8,1.4,18);lamp.position.set(-4,3.5,3);cset.add(lamp);
function member(role,tier,x,z,i){const a=person(cset,i%2?'female':'male');a.position.set(x,0,z);a.role=role;a.tier=tier;a.rotation.y=Math.atan2(-x,6-z);label(role,0,2.9,0,a,1.8);
 if(role!='CAST'){mesh(new THREE.CylinderGeometry(.31,.27,.55,16),0x16181d,0,.35,0,a.torso).scale.z=.8}
 if(role=='A-CAM')stand(0,.9,3,a);
 if(role=='B-CAM')camModel(4,a).position.set(0,1.6,.6);
 if(role=='BOOM'){const p=cyl(.03,.03,3.4,0x111111,0,2.6,1.3,a);p.rotation.x=1.25;ball(.16,std(0x77797d),0,3.1,2.9,a,1,1,2)}
 if(role=='GAFFER'){cyl(.05,.3,3,0x222222,.9,1.5,.2,a);box(1.1,.8,.15,0xfffbe8,.9,3.1,.3,a)}
 if(role=='AUDIO'){mesh(new THREE.TorusGeometry(.33,.04,8,20,Math.PI),0x111111,0,.02,0,a.head);for(const s of[-1,1])ball(.1,std(0x111111),s*.31,0,0,a.head);box(.45,.3,.22,0x222831,0,.25,.3,a.torso)}
 cast.push(a)}
let made=false;
function makeSet(){if(made)return;made=true;
 [[3,-.8,6],[4,.8,6],[5,-2.4,8],[5,2.4,8]].forEach(([t,x,z],i)=>member('CAST',t,x,z,i));cast.forEach((a,i)=>a.rotation.y=i%2?-1.5:1.5);
 [['A-CAM',3,-2,1],['BOOM',3,5,6],['GAFFER',4,-4,4],['AUDIO',4,4,2],['B-CAM',5,6,4]].forEach((r,i)=>member(...r,i))}

/* Pedestrians on sidewalks only */
const peds=Array.from({length:12},(_,i)=>{const a=person(scene,i%2?'female':'male');a.traverse(o=>o.castShadow=false);a.ax=i<8?'x':'z';const side=(i%2?1:-1)*(i<8?24.5:29.5);
 a.lim=i<8?28:21;a.position.set(side,0,side);a.position[a.ax]=-a.lim+(i*13)%(a.lim*2);a.d=i%3?1:-1;return a});

/* Filming */
let t0=0,pan=0,tilt=0,bcam=false;
const golden=()=>{const e=Math.sin(day*6.283);return e<-.05||(e>0&&e<.35)};
addEventListener('mousemove',e=>{if(rec&&(mouse||document.pointerLockElement)){pan=Math.max(-.6,Math.min(.6,pan-e.movementX*.002));tilt=Math.max(-.25,Math.min(.4,tilt-e.movementY*.002))}});
addEventListener('keydown',e=>{if(e.code=='KeyC'&&rec&&S.tier==5)bcam=!bcam});
const oStart=startRec,oStop=stopRec;
const roll=q=>{oStart(q);if(!rec)return;t0=clock;pan=tilt=0;bcam=false;const t=S.tier;rec.g.visible=t==1;
 $('view').className=t==1?'vlog':'cine';$('vmode').textContent=t==1?'● VLOG REC':'● REC';$('tel').textContent=t==1?'1080p 30 | Hold E to record | Q cancel':'24 FPS | 1/50 | f/1.4 | ISO 800 | LOG'+(golden()?' | +35% GOLDEN/NIGHT':'');
 $('crew').textContent=t<3||!S.paid?'':'A-CAM: LIVE · BOOM: OK'+(t>3?' · GAFFER: ON · AUDIO: -12dB':'')+(t>4?' · B-CAM: SYNC [C]':'')+' · CAST: '+[0,0,0,1,2,4][t];
 if(t>=3&&S.paid){makeSet();cset.position.copy(P.position);cset.rotation.y=P.rotation.y;cast.forEach(a=>a.visible=t>=a.tier);cset.visible=true}};
stopRec=()=>{if(rec.p>=1){S.cine=sum.n&&S.tier>1?sum.v.map(x=>Math.round(x/sum.n)):null;save()}cam.fov=60;cam.updateProjectionMatrix();if(rec.p>=1)celebrate();else cset.visible=false;oStop()};
const banner=add('div',{textContent:"IT'S A WRAP!"});banner.style.cssText='position:fixed;top:18%;left:0;right:0;text-align:center;font:800 9vw Outfit,sans-serif;color:#ffd45a;text-shadow:0 6px 0 #7a4b00,0 0 30px #000;pointer-events:none;z-index:4;display:none';
const conf=new THREE.Group();scene.add(conf);const cg=new THREE.PlaneGeometry(.12,.18),cm2=[0xff4fa3,0x3ce0ff,0xffd45a,0x7cff8a].map(c=>new THREE.MeshBasicMaterial({color:c,side:2}));for(let i=0;i<160;i++)conf.add(new THREE.Mesh(cg,cm2[i%4]));conf.visible=false;
let wrapT=0,bubbles=[],at=null,face=null;
function celebrate(){wrapT=4;at=P.position.clone();face=rec.dir.clone();banner.style.display='block';sfx('fanfare');conf.visible=true;conf.children.forEach(m=>m.position.set(at.x+face.x*5+(Math.random()-.5)*9,3+Math.random()*5,at.z+face.z*5+(Math.random()-.5)*9));
 if(cset.visible)bubbles=cast.filter(a=>a.visible).slice(0,4).map((a,i)=>label(["IT'S A WRAP!",'Mantap boss!','Great take!','Jom makan!'][i],0,3.5,0,a,2.6))}
function party(dt){if(wrapT<=0)return;wrapT-=dt;if(!drv){cam.position.copy(at).addScaledVector(face,-7);cam.position.y=at.y+4.5;cam.lookAt(at.x+face.x*5,at.y+1.5,at.z+face.z*5)}
 conf.children.forEach((m,i)=>{m.position.y-=dt*(1+i%3*.5);m.rotation.x+=dt*5;m.rotation.y+=dt*3});
 cast.forEach((a,i)=>{a.position.y=Math.abs(Math.sin(clock*7+i))*.35;a.arms.forEach(g=>{g.u.rotation.x=-2.8;g.e.rotation.x=-.2+Math.sin(clock*12+i)*.3})});
 if(wrapT<=0){banner.style.display='none';conf.visible=cset.visible=false;bubbles.forEach(b=>b.parent.remove(b));bubbles=[];cast.forEach(a=>a.position.y=0)}}
const BILL={3:[1800,1700,500],4:[13000,10000,2000],5:[52000,32000,6000]};
startRec=q=>{S.paid=0;const t=S.tier;if(t<3||!S.gear||S.raw||S.edit)return roll(q);if(t>=4&&(count()<10||S.due))return modal(`<h2>SDN. BHD. shoot locked</h2><p>${S.due?'Payroll is overdue.':'Core Team: '+count()+' / 10 Roles Filled'}</p><button id="hrb">Open HR</button><button id="solo">Solo shoot (free, small payout)</button>`,'gate'),btn('solo',()=>{close();roll(q)}),btn('hrb',()=>{close();hr()});
 const [a,c0,f]=BILL[t],c=t===4?2500:t===5?8000:c0,total=a+c+f;
 modal(`<h2>Call Sheet: ${esc(q.n)}</h2><p>Cast wages RM ${a.toLocaleString()}<br>${t>=4?'Salaried camera and sound team: RM 0<br>Freelance gaffer and grips':'Crew wages'} RM ${c.toLocaleString()}<br>Location permit RM ${f.toLocaleString()}<br><b>Total RM ${total.toLocaleString()}</b></p><button id="ok">Approve Budget & Deploy Crew</button><button id="solo">Solo shoot (free, small payout)</button>`,'call');
 btn('solo',()=>{close();roll(q)});btn('ok',()=>{const van=scene.userData.van;if(q.x!==undefined&&!(van&&van.position.distanceTo(P.position)<18)){close();return toast('Drive your White Production Van to this location first.')}if(S.cash+S.bank<total){close();return toast('Not enough money for this call sheet.')}const k=Math.min(S.bank,total);S.bank-=k;S.cash-=total-k;S.paid=t;save();close();roll(q)})};

/* Per-frame: runs just before each render */
const draw=R.render.bind(R);let prev=performance.now(),shown='';
R.render=(sc,c)=>{const now=performance.now(),dt=Math.min(.05,(now-prev)/1000);prev=now;
 for(const a of peds){const wait=a.position.distanceTo(P.position)<2;if(!wait){a.position[a.ax]+=a.d*2*dt;if(Math.abs(a.position[a.ax])>a.lim){a.position[a.ax]=a.d*a.lim;a.d*=-1}a.rotation.y=a.ax=='x'?a.d*1.5708:a.d>0?0:3.1416}animate(a,dt,clock,wait?0:2,0,true,0,0,false)}
 if(!user){const t=clock*.08;cam.position.set(Math.sin(t)*22,8,Math.cos(t)*22);cam.lookAt(0,3,0)}
 if(cset.visible)cast.forEach((a,i)=>{if(!a.visible)return;animate(a,dt,clock+i*2,0,0,true,0,0,false);if(a.role=='CAST')a.arms.forEach((g,j)=>{g.u.rotation.x=-.4+Math.sin(clock*2+i*3+j*2)*.5;g.e.rotation.x=-.9});else if(a.role=='BOOM')a.arms.forEach(g=>{g.u.rotation.x=-2.5})});
 if(rec&&S.tier>1)cine(dt);
 if(rec){const s=clock-t0;$('tc').textContent='00:00:'+String(s|0).padStart(2,'0')+':'+String(s*24%24|0).padStart(2,'0')}
 const k=near&&!rec&&!ui?near.t.replace(/\$(?=\d)/g,'RM '):'';if(k!==shown){shown=k;key.textContent=k;if(k)key.insertAdjacentHTML('afterbegin','<kbd>E</kbd>')}
 if(!rec)party(dt);else if(wrapT>0){wrapT=.001;party(dt)}
 draw(sc,c)};

/* Cinema camera: lenses, dolly and 5-element grading */
const LENS=[[24,53],[35,38],[50,27],[85,17]];let lens=1,dolly=0,push=0,old=[0,0,0],sum;
const reset=()=>{lens=1;dolly=push=0;old=[0,0,0];sum={n:0,v:[0,0,0,0,0]}};reset();
addEventListener('keydown',e=>{if(!rec){return}const n=+e.key;if(n>=1&&n<=4)lens=n-1;if(e.code=='KeyG')$('view').classList.toggle('nogrid')});
addEventListener('wheel',e=>{if(rec)lens=Math.max(0,Math.min(3,lens-Math.sign(e.deltaY)))});
add('style',{textContent:'#view.nogrid::before{display:none}'},document.head);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function cine(dt){av.visible=false;if(vm)vm.visible=false;if(clock-t0<.05)reset();
 const d=rec.dir,r=V(d.z,0,-d.x),p=P.position,k=(a,b)=>((keys[a]?1:0)-(keys[b]?1:0))*dt*1.5;
 dolly=clamp(dolly+k('KeyD','KeyA'),-3,3);push=clamp(push+k('KeyW','KeyS'),-2,3);
 cam.fov=LENS[lens][1];cam.updateProjectionMatrix();
 cam.position.copy(p).addScaledVector(r,bcam?3:dolly).addScaledVector(d,bcam?3.2:push-1.5);cam.position.y=p.y+(bcam?2:2.4);
 const look=V(p.x,p.y+(S.tier>2?1.8:3),p.z).addScaledVector(d,S.tier>2?6:14).addScaledVector(r,-pan*8);look.y+=tilt*10;cam.lookAt(look);cam.updateMatrixWorld();cset.updateMatrixWorld(true);
 const on=cset.visible,lead=on?cast[0]:null,head=lead?lead.head.getWorldPosition(V(0,0,0)):V(rec.q.x??look.x,p.y+2,rec.q.z??look.z);
 const pr=v=>{const q=v.clone().project(cam);q.y/=.76;return q},inF=q=>q.z<1&&Math.abs(q.x)<1&&Math.abs(q.y)<1,h=pr(head);
 const thirds=inF(h)?clamp(100-Math.hypot(Math.abs(h.x)-.333,h.y-.333)*120-(h.y>.85?40:0),0,100):0;
 let room=inF(h)?(Math.abs(h.x)>.15?80:55):0,boom=false,crewIn=false,mic=true,clip=0,key;
 if(lead){const f=pr(head.clone().add(V(0,0,1).applyQuaternion(lead.getWorldQuaternion(new THREE.Quaternion()))));room=inF(h)?((f.x-h.x)*h.x<0?100:35):0;
  for(const a of cast){if(!a.visible)continue;const q=a.head.getWorldPosition(V(0,0,0));if(a.role=='CAST'){if(!inF(pr(q)))clip++}else{if(inF(pr(q)))crewIn=true;if(a.role=='BOOM'){const m=a.localToWorld(V(0,3.1,2.9));boom=inF(pr(m));const gap=m.distanceTo(head);mic=gap>=2&&gap<=4.5}}}}
 key=on&&S.tier>3?lamp.getWorldPosition(V(0,0,0)).sub(head):sun.position.clone().sub(sun.target.position);
 const c=cam.position.clone().sub(head);c.y=key.y=0;const ang=c.angleTo(key)*180/Math.PI;
 const light=clamp(100-Math.max(30-ang,ang-65,0)*1.6+(golden()?15:0),0,100);
 const clean=clamp(100-(boom?40:0)-(crewIn?30:0)-clip*15-(mic?0:20),0,100);
 const now=[pan*6,tilt*6,dolly],speed=now.reduce((s,v,i)=>s+Math.abs(v-old[i]),0)/Math.max(dt,.001);old=now;
 const v=[thirds,room,light,clean,clamp(100-Math.max(0,speed-1.5)*30,0,100)];
 if(mouse||keys.KeyE){sum.n++;v.forEach((x,i)=>sum.v[i]+=x)}
 $('tel').textContent=`${LENS[lens][0]}mm [1-4] | WASD dolly | G grid | 24 FPS 1/50 LOG | Hold Click/E`;
 $('crew').textContent=`3RDS ${v[0]|0} · LIGHT ${v[2]|0} · AUDIO ${mic?'-12dB OK':'WEAK'}`+(boom?' · ⚠ BOOM IN FRAME!':crewIn?' · ⚠ CREW IN SHOT':' · CLEAN FRAME')+(S.tier>4?' · [C] '+(bcam?'B-CAM':'A-CAM'):'')}

/* Zebra crossings */
for(const x of[-35,35])for(const z of[-30,30])for(let i=-3;i<=3;i++){for(const s of[-1,1]){box(2,.02,.6,0xf2f2f2,x+s*5.5,.09,z+i);box(.6,.02,2,0xf2f2f2,x+i,.09,z+s*5.5)}}
})();
/* ===== LEVEL 1–30 ===== */
function migrate(){S.level=S.level||{4:5,5:10}[S.tier]||S.tier||1;const T=S.staff=S.staff||{};for(const k in T)if(!Array.isArray(T[k]))T[k]=[T[k]];for(const[o,n]of[['cam1','dop'],['cam2','cam']])if(T[o]){T[n]=(T[n]||[]).concat(T[o]);delete T[o]}}
function lvCost(n){return n<5?[0,0,2500,15000,40000][n]:n<10?120000+(n-5)*50000:400000+(n-10)*150000}
const tierOf=l=>l<3?l:l<5?3:l<10?4:5;
shop=()=>{const n=S.level+1,need=n>>1,done=S.videos.length,lock=n>=5&&!S.ssmRegistered;
 modal(`<h2>Level ${S.level} / 30</h2><p>Each level adds +8% views. Lv 3 green screen · Lv 5 SDN. BHD. office · Lv 10 studio lot · Lv 30 Max.</p>`+(n>30?'<p><b>MAX LEVEL 30</b></p>':`<p>Next: Lv ${n} · ${money(lvCost(n))} (bank + cash)<br>Videos released: ${done} / ${need}</p>${lock?'<p class="warn">Register SDN. BHD. at Menara SSM first.</p>':'<button id="buy">Level Up</button>'}`)+'<button id="x">Close</button>','shop');
 btn('x',close);if(n<=30&&!lock)btn('buy',()=>{if(done<need){close();return toast('Release '+(need-done)+' more video(s) first.')}if(!pay(lvCost(n))){close();return toast('Not enough money yet.')}S.level=n;const t=tierOf(n),moved=t!=S.tier;S.tier=t;save();if(moved)build();sfx('fanfare');close();toast('Level '+n+' reached!')})};
const hud0=hud;hud=()=>{hud0();if(S)$('hud').insertAdjacentHTML('beforeend',`<span><b>${S.level>=30?'MAX LEVEL 30':'LV '+S.level+'/30'}</b></span>`)};
/* ===== PRODUCER MODE ===== */
let setG=null,crew=[],bubble=null,phase=-1;
const mon=document.createElement('div');mon.className='p h';mon.id='producer';mon.innerHTML='<b>ON SET · PRODUCER MODE</b><div id="pinfo"></div><button id="snack">Crew Snacks RM 200</button>';document.body.appendChild(mon);
$('snack').onclick=()=>{const a=S&&S.activeShoot;if(a&&!a.snack&&pay(200)){a.snack=1;for(const s of everyone())s.mood=Math.min(100,s.mood+10);save();hud()}};
const quality=a=>Math.round(Math.min(100,35+['director','writer','dop','cam','ac','gaffer','grip','bestboy','audio','boom','vfx','colorist'].reduce((s,k)=>s+eff(k),0)*5+(a.snack?4:0)+(a.visit?5:0)));
const manualShoot=startRec;startRec=q=>{if(S.activeShoot)return toast('A shoot is already running.');if(!S.ssmRegistered||(team().cam||[]).length<2)return manualShoot(q);
 if(!S.gear)return toast('Pick up your gear first.');if(S.raw||S.edit)return toast('Finish and upload your current video first.');
 if(S.due||(S.tier>=4&&count()<10))return toast(S.due?'Payroll is overdue.':'Hire at least 10 staff first.');
 const cost={3:4000,4:17500,5:66000}[S.tier]||0,len=S.tier>=5?90:S.tier==4?75:60;
 modal(`<h2>Producer shoot: ${esc(q.n)}</h2><p>Budget ${money(cost)} · ${len} seconds. You can walk around while the crew films.</p><button id="ok">ACTION</button><button id="x">Cancel</button>`,'call');btn('x',close);
 btn('ok',()=>{if(!pay(cost)){close();return toast('Not enough money for this shoot.')}S.activeShoot={left:len,len,b:q.b,paid:S.tier>=3?S.tier:0,x:P.position.x,y:P.position.y,z:P.position.z};save();close()})};
function say(t){if(bubble)setG.remove(bubble);bubble=label(t,0,3.6,-3,setG,6)}
function spawnSet(a){setG=new THREE.Group();setG.position.set(a.x,a.y,a.z);scene.add(setG);phase=-1;
 const list=['director','dop','cam','ac','gaffer','grip','audio','boom'].flatMap(k=>(team()[k]||[]).slice(0,k=='cam'?3:1).map(s=>[k,s]));
 crew=list.map(([k,s],i)=>{const n=person(setG,s.f?'female':'male'),g=i/list.length*6.283;n.position.set(Math.sin(g)*5,0,Math.cos(g)*5);n.rotation.y=g+Math.PI;label(ROLES[k][0],0,2.8,0,n,2);if(k=='cam'||k=='dop')stand(0,.9,S.tier,n);if(k=='gaffer'){cyl(.05,.2,2.8,0x222222,.9,1.4,0,n);box(1,.8,.15,0xfffbe8,.9,3,0,n)}extras.push(n);return n})}
function clearSet(){for(const n of crew){const i=extras.indexOf(n);if(i>=0)extras.splice(i,1)}crew=[];if(setG)scene.remove(setG);setG=bubble=null}
setInterval(()=>{const a=S&&user&&S.activeShoot;mon.classList.toggle('h',!a);if(!a){if(setG)clearSet();return}
 if(!setG)spawnSet(a);if(Math.hypot(P.position.x-a.x,P.position.z-a.z)<12)a.visit=1;a.left--;
 const t=1-a.left/a.len,p=t<.17?0:t<.42?1:t<.83?2:3;if(p!=phase){phase=p;say(['Gaffer, key light +20%!','Camera speed! Slate!','ACTION!','Check the gate!'][p]);sfx('shutter')}
 const q=quality(a),f=v=>String(v/60|0).padStart(2,'0')+':'+String(v%60).padStart(2,'0');$('pinfo').textContent=`${f(a.len-a.left)} / ${f(a.len)} · Crew ${crew.length} · Quality ${q}`;
 if(a.left<=0){S.activeShoot=null;S.boost=a.b;S.paid=a.paid;S.cine=[q,q,q,q,q];if(eff('editor'))S.edit=Math.min(100,Math.round(40+eff('editor')*40+eff('vfx')*8+eff('colorist')*8));else S.raw=1;clearSet();sfx('fanfare');toast("IT'S A WRAP! "+(S.edit?'Editors finished the cut.':'Footage is ready to edit.'));hud()}
 if(!S.activeShoot||a.left%5===0)save()},1000); // MP PATCH
/* ===== STAFF CAPACITY ===== */
function maxStaffCapacity(){const l=S&&S.level||1;return l<5?4:l<10?12:l<15?30:l<20?45:l<25?70:l<30?90:110}
function deptMax(k){return Math.max(1,Math.min(ROLES[k][3],Math.ceil(ROLES[k][3]*maxStaffCapacity()/100)))}
const migrate0=migrate;
migrate=()=>{migrate0();S.rebirths=S.rebirths||0;S.capacity=maxStaffCapacity();S.cinemaUnlocked=(S.level||1)>=20};
const hud1=hud;
hud=()=>{hud1();if(!S)return;S.capacity=maxStaffCapacity();S.cinemaUnlocked=S.level>=20;
 $('hud').insertAdjacentHTML('beforeend',(S.ssmRegistered?`<span>Staff <b>${count()} / ${S.capacity}</b></span>`:'')+'<button onclick="ccSettings()">⚙ Settings</button>')};

/* ===== AUDIO, GRAPHICS, SETTINGS ===== */
let musicGain=null,dynScale=1,frames=0,fpsAt=performance.now(),chord=0;
function applySettings(){try{localStorage.setItem('cc_settings',JSON.stringify(CC))}catch(e){}
 const base={'DLSS-Off':1,Ultra:1,Quality:.85,Balanced:.72,Performance:.58}[CC.preset]||.85,max=Math.min(devicePixelRatio,CC.preset=='Ultra'?2:1.5);
 R.setPixelRatio(Math.max(.5,max*base*(CC.dyn?dynScale:1)));R.setSize(innerWidth,innerHeight);sun.castShadow=CC.shadows;
 fxEl.style.display=CC.fx?'block':'none';if(musicGain)musicGain.gain.value=CC.music?CC.musicVol*.05:0}
const fxEl=document.body.appendChild(document.createElement('div'));fxEl.id='ccfx';
function startMusic(){if(musicGain||!CC.music)return;try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume();musicGain=ac.createGain();musicGain.connect(ac.destination);applySettings();
 const play=()=>{if(!CC.music||document.hidden)return;const notes=[[262,330,392],[220,262,330],[175,220,262],[196,247,294]][chord++%4];
  for(const f of notes){const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.frequency.value=f;g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(.3,t+1.2);g.gain.linearRampToValueAtTime(.001,t+4.2);o.connect(g);g.connect(musicGain);o.start(t);o.stop(t+4.3)}};
 play();setInterval(play,4000)}catch(e){}}
addEventListener('pointerdown',startMusic);
(function tick(now){requestAnimationFrame(tick);frames++;if(now-fpsAt<2000)return;const fps=frames*1000/(now-fpsAt);frames=0;fpsAt=now;
 if(!CC.dyn||document.hidden)return;const next=fps<45?Math.max(.6,dynScale-.1):fps>56?Math.min(1,dynScale+.05):dynScale;if(next!==dynScale){dynScale=next;applySettings()}})(performance.now());
function ccSettings(tab='audio'){if(!S||rec||(ui&&ui!=='settings'&&ui!=='pause'))return;
 const tog=(k,n)=>`<label class="opt">${n}<input type="checkbox" id="c_${k}" ${CC[k]?'checked':''}></label>`,sl=(k,n)=>`<label class="opt">${n}<input type="range" id="c_${k}" min="0" max="1" step=".05" value="${CC[k]}"></label>`;
 const body=tab=='audio'?tog('music','Music')+sl('musicVol','Music volume')+tog('sfx','Sound FX')+sl('sfxVol','SFX volume'):
  tab=='graphics'?`<label class="opt">Preset<select id="c_preset">${['DLSS-Off','Quality','Balanced','Performance','Ultra'].map(p=>`<option ${CC.preset==p?'selected':''}>${p}</option>`).join('')}</select></label>`+tog('dyn','Dynamic resolution')+tog('shadows','Shadows')+tog('fx','Film grain & vignette')+'<p><small>Browser tidak boleh guna DLSS sebenar. Ini penskalaan resolusi sahaja.</small></p>':
  `<p>${esc(user)} · Reborn ${S.rebirths||0}</p><p class="warn">AMARAN: Reborn memadam cash, bank, tier, level, staf, video, kereta, shoot dan kemajuan studio secara KEKAL, termasuk cloud save.</p><label class="opt">Saya faham<input type="checkbox" id="sure"></label><input id="word" placeholder="Taip RESET"><button id="reborn" class="danger">Confirm Reborn</button>`;
 modal(`<div class="rbxhead"><h2>Settings</h2><button id="x">✕</button></div><div class="tabs">${[['audio','Audio'],['graphics','Graphics'],['account','Account / Reborn']].map(([k,n])=>`<button id="t_${k}" class="${k==tab?'on':''}">${n}</button>`).join('')}</div>${body}`,'settings');
 $('modal').firstChild.classList.add('rbx');btn('x',close);for(const k of['audio','graphics','account'])btn('t_'+k,()=>ccSettings(k));
 for(const k in CC){const el=$('c_'+k);if(el)el.onchange=()=>{CC[k]=el.type=='checkbox'?el.checked:el.type=='range'?+el.value:el.value;if(k=='preset'||k=='dyn')dynScale=1;applySettings();startMusic()}}
 if(tab=='account')btn('reborn',()=>{if(!$('sure').checked||$('word').value.trim()!=='RESET')return toast('Tanda kotak dan taip RESET dahulu.');
  S=users['u_'+user].save={gender:S.gender,cash:0,bank:0,tier:1,level:1,gear:false,raw:0,edit:0,videos:[],staff:{},rebirths:(S.rebirths||0)+1};migrate();save();
  close();pause();$('lo').click()})}
applySettings();
/* ===== KEDAI KAMERA & INVENTORY ===== */
const GEAR={camera:['Cameras',[['phone','Smartphone Rig',0,0],['mirrorless','Mirrorless Creator',3000,.08],['cinema','Cinema Rig',18000,.18],['dualcam','Dual-Cam Cinema Pro',60000,.3]]],
 light:['Lighting',[['ring','Ring Light',300,.02],['led','Bi-Color LED Panel',2500,.06],['softbox','Softbox Key Kit',9000,.11],['spot','Cine Spot + Haze',28000,.18]]],
 rig:['Shooting Equipment',[['tripod','Mini Tripod',100,.01],['gimbal','Gimbal Stabilizer',2000,.05],['dolly','Dolly Track',12000,.1],['boom','Boom + Wireless Audio',8000,.09]]]};
const inv=()=>(S.inventory=Array.isArray(S.inventory)?S.inventory:['phone'],S.loadout=S.loadout||{camera:'phone'},S.inventory);
function gearMult(){inv();return Object.entries(GEAR).reduce((m,[c,[,l]])=>{const it=l.find(i=>i[0]===S.loadout[c]);return m+(it?it[3]:0)},1)}
function cameraShop(){inv();modal('<h2>Kedai Kamera</h2>'+Object.entries(GEAR).map(([c,[n,l]])=>`<h3>${n}</h3>`+l.map(([id,nm,p,b])=>`<button id="g_${id}">${nm} · ${S.loadout[c]===id?'✓ dipakai':inv().includes(id)?'Pakai':'RM '+p.toLocaleString()} (+${Math.round(b*100)}%)</button>`).join('')).join('')+'<button id="x">Tutup</button>','kedai');btn('x',close);
 for(const[c,[,l]]of Object.entries(GEAR))for(const[id,nm,p]of l)btn('g_'+id,()=>{if(!inv().includes(id)){if(S.cash+S.bank<p)return toast('Duit tak cukup.');const k=Math.min(S.bank,p);S.bank-=k;S.cash-=p-k;S.inventory.push(id)}S.loadout[c]=id;save();hud();cameraShop()})}
function inventory(){if(!S||rec||drv||(ui&&ui!=='inv'))return;inv();
 modal(`<h2>Inventory</h2><button id="stow">${S.stowed?'Keluarkan kamera':'Simpan kamera / phone'}</button>`+Object.entries(GEAR).map(([c,[n,l]])=>`<h3>${n}</h3>`+(l.filter(i=>S.inventory.includes(i[0])).map(([id,nm])=>`<button id="i_${id}">${S.loadout[c]===id?'✓ ':''}${nm}</button>`).join('')||'<p>Tiada</p>')).join('')+'<button id="x">Tutup</button>','inv');
 btn('x',close);btn('stow',()=>{S.stowed=!S.stowed;save();inventory()});
 for(const[c,[,l]]of Object.entries(GEAR))for(const[id]of l)if(S.inventory.includes(id))btn('i_'+id,()=>{S.loadout[c]=S.loadout[c]===id?null:id;save();inventory()})}
addEventListener('keydown',e=>{if(e.code=='KeyI'&&!e.repeat&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))ui=='inv'?close():inventory()});
const hud2=hud;hud=()=>{hud2();if(S)$('hud').insertAdjacentHTML('beforeend','<button onclick="inventory()">🎒 Inventory (I)</button>')};
/* bangunan kedai dan hiasan downtown */
box(12,8,10,0x2b2140,-50,4,-12);box(12.4,.4,10.4,0x44495a,-50,8.2,-12);box(9,3,.2,0x9fd8f0,-50,1.6,-6.9);box(12.6,.25,2,0xd9362f,-50,3.6,-6);
label('📷 KEDAI KAMERA',-50,6,-6.6,scene,10);for(let x=-54;x<=-46;x+=4)box(2,1,.1,0xfffbe8,x,4.8,-6.95);walls.push(rect(-50,-12,12,10,8));
cyl(1.4,1.4,.12,new THREE.MeshBasicMaterial({color:0xb36bff}),-50,.2,-5);
[[-70,-14],[-55,12],[-80,14],[70,-14],[55,12],[82,14]].forEach(([x,z],i)=>{const f=z<0?5.6:-5.6;box(9,.2,1.6,[0xd9362f,0x1f8fd6,0xf2b63d][i%3],x,3,z+f);for(let k=-3;k<=3;k+=3)box(1.8,1.6,.12,0xfffbe8,x+k,1.5,z+f*.93);label(['KOPITIAM','PASARAYA','HOTEL','BANK','BUTIK','ARKED'][i],x,4.4,z+f*1.1,scene,5)});