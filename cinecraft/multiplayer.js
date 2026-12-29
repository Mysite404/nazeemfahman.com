/* CineCraft multiplayer. Muatkan SELEPAS game.js dan firebase-init.js */
(()=>{
let db;
try{firebase.initializeApp({databaseURL:'https://cinecraft-server-default-rtdb.asia-southeast1.firebasedatabase.app'});db=firebase.database()}
catch(e){console.warn('Multiplayer mati: semak <VERSION> dalam index.html',e);return}
const TS=firebase.database.ServerValue.TIMESTAMP,sid=Math.random().toString(36).slice(2)+Date.now().toString(36);
try{sessionStorage.setItem('cc_sid',sid)}catch(e){}
let pid=null,me,all={},plots_={},others={},msgs=[],unread=0,online=false,dead=false,offset=0,mine=-1,busy=false,last='',sentAt=0,solo=false;
let mutes={v:[],c:[]};try{mutes=JSON.parse(localStorage.getItem('cc_mutes'))||mutes}catch(e){}
const now=()=>Date.now()+offset,isOn=p=>p&&p.online&&now()-p.lastSeen<75000;
const studio=()=>((S.companyName||user+' Studio')+(S.ssmRegistered?' SDN. BHD.':'')).slice(0,60);
const fail=e=>{console.warn(e);toast('Multiplayer: '+(e.code||e.message))};

/* ===== UI ===== */
const ui_=document.createElement('div');ui_.id='mp';ui_.className='h';
ui_.innerHTML='<div id="mpbar"><button id="pbtn">Players</button><button id="vjoin">Join Voice</button><button id="vmic" class="h">Mic on (V)</button></div><div id="plist" class="mpbox h"></div><button id="cbtn">Chat <b id="badge"></b></button><div id="chat" class="mpbox h"><div id="log"></div><div id="ac" class="h"></div><input id="cin" maxlength="300" placeholder="Mesej… guna @nama" autocomplete="off"></div>';
document.body.appendChild(ui_);
ui_.addEventListener('wheel',e=>e.stopPropagation());
const chatOpen=()=>!$('chat').classList.contains('h');
function openChat(on){$('chat').classList.toggle('h',!on);if(on){unread=0;$('badge').textContent='';for(const k in keys)keys[k]=false;document.exitPointerLock&&document.exitPointerLock();$('log').scrollTop=1e9;$('cin').focus()}}
function mention(n){openChat(true);$('cin').value+=($('cin').value&&!/ $/.test($('cin').value)?' ':'')+'@'+n+' '}
$('cbtn').onclick=()=>openChat(!chatOpen());
$('pbtn').onclick=()=>{$('plist').classList.toggle('h');list()};

/* ===== PRESENCE ===== */
const state=()=>({username:user,gender:S.gender||'male',x:+P.position.x.toFixed(2),y:+P.position.y.toFixed(2),z:+P.position.z.toFixed(2),ry:+P.rotation.y.toFixed(2),level:S.level||1,companyName:studio(),ssmRegistered:!!S.ssmRegistered,online:true,plotIdx:mine,sessionId:sid});
function publish(force){if(!pid||dead||!online)return;const s=state(),j=JSON.stringify(s);if(!force&&j===last&&now()-sentAt<15000)return;last=j;sentAt=now();
 const p=me.update({...s,lastSeen:TS});p.catch(fail);
 if(mine>=0&&plots_[mine]&&plots_[mine].ownerId===pid&&plots_[mine].companyName!==s.companyName)db.ref('plots/'+mine).update({companyName:s.companyName}).catch(fail);
 return p}
async function connected(){last='';await publish(true);me.onDisconnect().update({online:false,lastSeen:TS});db.ref('rtc/'+pid).onDisconnect().remove();if(mine>=0)take(mine)}
async function join(){pid='u_'+user.toLowerCase();me=db.ref('presence/'+pid);
 /* "Aiman" dan "aiman" kongsi ID awam: jangan rampas pemain yang sedang online */
 try{const v=(await me.once('value')).val();if(v&&v.online&&v.username!==user){solo=true;toast('Nama "'+v.username+'" sedang online. Guna username lain untuk multiplayer.');return}}catch(e){console.warn(e)}
 ui_.classList.remove('h');
 db.ref('.info/serverTimeOffset').on('value',s=>offset=s.val()||0);
 db.ref('.info/connected').on('value',s=>{online=!!s.val();if(online&&!dead)connected().catch(fail)});
 db.ref('presence').on('value',s=>{all=s.val()||{};const m=all[pid];
  if(!dead&&sentAt&&m&&m.sessionId!==sid&&m.online){dead=true;leaveVoice(true);me.onDisconnect().cancel();if(mine>=0)db.ref('plots/'+mine).onDisconnect().cancel();toast('Akaun ini dibuka di tab lain. Multiplayer di tab ini dihentikan.')}
  paint()},fail);
 db.ref('plots').on('value',s=>{plots_=s.val()||{};
  for(let i=0;i<6;i++)if(plots_[i]&&plots_[i].ownerId===pid&&i!==mine&&!home&&!busy&&!dead)db.ref('plots/'+i).remove();
  if(mine>=0&&!plots_[mine]&&online&&!dead&&!busy)take(mine);paint()},fail);
 const q=db.ref('chat').limitToLast(50);let live=false;
 q.on('child_added',s=>onChat(s.val(),live),fail);q.once('value',()=>live=true);
 db.ref('rtc/'+pid).on('value',onSignal);
 setInterval(publish,130);setInterval(()=>{paint();list()},1000)}
const wait=setInterval(()=>{if(user&&S){clearInterval(wait);join()}},400);

/* ===== PLOTS ===== */
function locked(i){const q=plots_[i];if(!q||q.ownerId===pid)return null;const o=all[q.ownerId];
 const stale=!isOn(o)&&now()-Math.max(q.claimedAt||0,(o&&o.lastSeen)||0)>120000;return stale?null:q}
async function take(i){busy=true;const ref=db.ref('plots/'+i);
 try{const r=await ref.transaction(cur=>{if(cur&&cur.ownerId!==pid&&!(plots_[i]&&plots_[i].ownerId===cur.ownerId&&!locked(i)))return;return{ownerId:pid,ownerName:user,companyName:studio(),claimedAt:TS}},undefined,false);
  if(r.committed){mine=i;ref.onDisconnect().remove();return true}
  toast('Plot '+(i+1)+' sudah diambil.');return false}
 catch(e){fail(e);return false}finally{busy=false}}
const claim0=claim;
claim=async p=>{if(solo)return claim0(p);if(busy||home)return;if(dead||!online)return toast('Tiada sambungan multiplayer. Cuba lagi.');if(await take(plots.indexOf(p))){claim0(p);paint()}};
const interact0=interact;
interact=()=>{if(!home){const i=plots.findIndex(q=>Math.hypot(P.position.x-q.x,P.position.z-q.z)<3.5),q=i>=0&&locked(i);if(q)return{t:'Claimed by '+q.ownerName,go:()=>toast('Claimed by '+q.ownerName)}}return interact0()};
const signs=[];
function paint(){plots.forEach((p,i)=>{const q=locked(i),text=q?q.companyName.toUpperCase():'';
 if((signs[i]?signs[i].t:'')!==text){if(signs[i])scene.remove(signs[i].s);signs[i]=text?{t:text,s:label(text,p.x,7,p.z,scene,14)}:null}
 if(p!==home){p.g.children[1].visible=p.g.children[2].visible=!home&&!q}})}
const map0=drawMap;
drawMap=()=>{map0();const dot=(x,z,c,s)=>{mg.fillStyle=c;mg.fillRect(90+x*.69-s/2,90+z*.69-s/2,s,s)};
 plots.forEach((p,i)=>{if(locked(i))dot(p.x,p.z,'#ff4040',12)});for(const id in others)dot(others[id].a.position.x,others[id].a.position.z,'#00e5ff',6)};
window.mpLogout=()=>{if(!pid||dead||solo)return Promise.resolve();leaveVoice();dead=true;const t=[me.update({online:false,plotIdx:-1,lastSeen:TS})];
 if(mine>=0){const r=db.ref('plots/'+mine);mine=-1;t.push(r.remove())}return Promise.all(t)};

/* ===== REMOTE PLAYERS ===== */
function spawn(d){const real=Math.random;let seed=hash(d.username)%2147483646+1,a;
 Math.random=()=>(seed=seed*16807%2147483647)/2147483647;try{a=person(scene,d.gender)}finally{Math.random=real}
 a.position.set(d.x,d.y,d.z);
 const c=document.createElement('canvas');c.width=512;c.height=80;const tag=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false}));tag.scale.set(3.2,.5,1);tag.position.y=2.8;a.add(tag);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.18,.045,8,24),new THREE.MeshBasicMaterial({color:0x35ffd0}));ring.position.y=3.35;ring.visible=false;a.add(ring);
 return{a,c,tag,ring,text:''}}
function plate(o,d){const t=d.username+' · Lv '+d.level+(d.ssmRegistered?' · SDN. BHD.':'');if(t===o.text)return;o.text=t;const g=o.c.getContext('2d');g.clearRect(0,0,512,80);g.fillStyle='#10203acc';g.fillRect(0,0,512,80);g.fillStyle='#3ccf7a';g.beginPath();g.arc(34,40,11,0,7);g.fill();g.fillStyle='#fff';g.font='bold 34px sans-serif';g.textBaseline='middle';g.fillText(t,60,42,440);o.tag.material.map.needsUpdate=true}
let prev=performance.now();
(function frame(t){requestAnimationFrame(frame);const dt=Math.max(.001,Math.min(.05,(t-prev)/1000));prev=t;if(!pid)return;
 for(const id in all){const d=all[id];if(id===pid||!isOn(d))continue;const o=others[id]||(others[id]=spawn(d)),p=o.a.position,x=p.x,y=p.y,z=p.z,k=1-Math.exp(-10*dt);
  if(Math.hypot(d.x-x,d.z-z)>25)p.set(d.x,d.y,d.z);else p.set(x+(d.x-x)*k,y+(d.y-y)*k,z+(d.z-z)*k);
  const turn=Math.atan2(Math.sin(d.ry-o.a.rotation.y),Math.cos(d.ry-o.a.rotation.y))*k;o.a.rotation.y+=turn;
  const speed=Math.min(17,Math.hypot(p.x-x,p.z-z)/dt),vy=(p.y-y)/dt,ground=Math.abs(d.y-p.y)<.15;
  animate(o.a,dt,clock,speed,ground?0:vy,ground,turn/dt,0,false);plate(o,d);
  const dist=p.distanceTo(P.position);o.tag.material.opacity=Math.max(0,Math.min(1,(60-dist)/25));
  const talk=speaking(id);o.ring.visible=talk&&dist<60;o.ring.scale.setScalar(1+Math.sin(t/100)*.2);o.ring.quaternion.copy(cam.quaternion).premultiply(o.a.quaternion.clone().invert())}
 for(const id in others)if(!isOn(all[id])){scene.remove(others[id].a);delete others[id];drop(id)}
 spatial();
 $('vmic').classList.toggle('talk',speaking(pid));
 document.querySelectorAll('#plist [data-row]').forEach(r=>r.classList.toggle('talk',speaking(r.dataset.row)))})(prev);

/* ===== PLAYER LIST ===== */
let shown='';
function list(){if($('plist').classList.contains('h'))return;
 const h=Object.entries(all).sort((a,b)=>isOn(b[1])-isOn(a[1])||a[1].username.localeCompare(b[1].username)).map(([id,d])=>{const n=Object.keys(plots_).find(i=>plots_[i].ownerId===id);
  return`<div class="row" data-row="${id}"><b><i class="${isOn(d)?'on':''}"></i>${esc(d.username)}${id===pid?' (you)':''}${isAdmin(d.username)?' <span class="admin">ADMIN</span>':''}</b>${tools(id,d)} ${isOn(d)?'Online':'Offline · Last seen '+Math.max(0,(now()-d.lastSeen)/6e4|0)+'m ago'}<br><small>${esc(d.companyName||'')} · Lv ${+d.level||1}${n!==undefined?' · Plot '+(+n+1):''}</small>${id===pid?'':`<div><button data-a="at" data-id="${id}">@</button><button data-a="v" data-id="${id}">${mutes.v.includes(id)?'Unmute':'Mute'} voice</button><button data-a="c" data-id="${id}">${mutes.c.includes(id)?'Unmute':'Mute'} chat</button></div>`}</div>`}).join('');
 if(h!==shown)$('plist').innerHTML=shown=h}
$('plist').onclick=e=>{const{a,id}=e.target.dataset;if(!a)return;if(a==='at')return mention(all[id].username);
 const m=mutes[a],i=m.indexOf(id);i<0?m.push(id):m.splice(i,1);try{localStorage.setItem('cc_mutes',JSON.stringify(mutes))}catch(x){}list();render()};

/* ===== CHAT & MENTION ===== */
const names=()=>Object.values(all).map(d=>d.username);
function render(){const known=names().map(n=>n.toLowerCase());
 $('log').innerHTML=msgs.filter(m=>!mutes.c.includes(m.pid)).map(m=>`<p><small>${new Date(m.ts).toLocaleTimeString('en-MY',{hour:'2-digit',minute:'2-digit'})}</small> <a data-n="${esc(m.name)}">${esc(m.name)}</a>: ${esc(m.text).replace(/@(\w{3,16})/g,(s,n)=>known.includes(n.toLowerCase())?`<span class="at${n.toLowerCase()===user.toLowerCase()?' me':''}">${s}</span>`:s)}</p>`).join('');$('log').scrollTop=1e9}
function onChat(m,live){msgs.push(m);if(msgs.length>50)msgs.shift();render();
 if(!live||m.pid===pid||mutes.c.includes(m.pid))return;
 if(!chatOpen())$('badge').textContent=++unread;
 if((m.text.match(/@\w+/g)||[]).some(x=>x.slice(1).toLowerCase()===user.toLowerCase())){
  sfx('_');try{tone(880,.5,0,'sine');tone(1318,.7,.15,'sine')}catch(e){}
  toast('💬 '+m.name+' mentioned you in chat!');$('cbtn').classList.remove('ping');void $('cbtn').offsetWidth;$('cbtn').classList.add('ping')}}
$('log').onclick=e=>{if(e.target.dataset.n)mention(e.target.dataset.n)};
let sug=[],sel=0;
function suggest(){const c=$('cin'),m=c.value.slice(0,c.selectionStart).match(/@(\w*)$/);
 sug=m?names().filter(n=>n!==user&&n.toLowerCase().startsWith(m[1].toLowerCase())).slice(0,5):[];sel=Math.min(sel,Math.max(0,sug.length-1));
 $('ac').classList.toggle('h',!sug.length);$('ac').innerHTML=sug.map((n,i)=>`<div data-i="${i}" class="${i===sel?'sel':''}">@${esc(n)}</div>`).join('')}
function pick(i){const c=$('cin'),p=c.selectionStart,head=c.value.slice(0,p).replace(/@\w*$/,'@'+sug[i]+' ');c.value=head+c.value.slice(p);c.setSelectionRange(head.length,head.length);sug=[];$('ac').classList.add('h');c.focus()}
$('ac').onmousedown=e=>{e.preventDefault();if(e.target.dataset.i)pick(+e.target.dataset.i)};
$('cin').oninput=()=>{sel=0;suggest()};
let lastMsg=0;
$('cin').onkeydown=e=>{e.stopPropagation();if(e.isComposing)return;
 if(sug.length){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:sug.length-1))%sug.length;return suggest()}
  if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();return pick(sel)}}
 if(e.key==='Escape')return openChat(false);
 const text=e.target.value.trim();if(e.key!=='Enter'||!text||dead||Date.now()-lastMsg<700)return;lastMsg=Date.now();e.target.value='';
 db.ref('chat').push({pid,name:user,text,ts:TS}).catch(fail)};

/* ===== PROXIMITY VOICE (WebRTC) ===== */
/* Rangkaian mobile/CGNAT mungkin gagal dengan STUN sahaja: tambah TURN di sini, cth {urls:'turn:HOST:3478',username:'…',credential:'…'} */
const ICE={iceServers:[{urls:'stun:stun.l.google.com:19302'}]};
let mic=null,ctx=null,myAn=null,joining=false,queue=Promise.resolve();const peers={},seen=new Set();
function analyser(src){const a=ctx.createAnalyser();a.fftSize=512;src.connect(a);return a}
function speaking(id){const a=id===pid?mic&&mic.getAudioTracks()[0].enabled&&myAn:peers[id]&&peers[id].an;if(!a||mutes.v.includes(id))return false;const d=new Uint8Array(a.fftSize);a.getByteTimeDomainData(d);return Math.sqrt(d.reduce((s,v)=>s+(v-128)**2,0)/d.length)>5}
function send(to,type,data){const d=all[to];if(!d)return;db.ref(`rtc/${to}/${pid}`).push({type,sessionId:sid,data:JSON.stringify({to:d.sessionId,...data})}).catch(fail)}
function drop(id){const p=peers[id];if(!p)return;p.pc.close();if(p.src)p.src.disconnect();if(p.el)p.el.srcObject=null;delete peers[id]}
function peer(id){drop(id);const pc=new RTCPeerConnection(ICE),p=peers[id]={pc,q:[]};
 mic.getTracks().forEach(t=>pc.addTrack(t,mic));
 pc.onicecandidate=e=>e.candidate&&send(id,'ice',{c:e.candidate.toJSON()});
 pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed'){toast('Voice gagal sambung (mungkin perlu TURN).');drop(id)}};
 pc.ontrack=e=>{const st=e.streams[0];p.el=new Audio();p.el.muted=true;p.el.srcObject=st;p.el.play().catch(()=>{});
  p.src=ctx.createMediaStreamSource(st);p.an=analyser(p.src);p.gain=ctx.createGain();p.gain.gain.value=0;p.pan=ctx.createStereoPanner?ctx.createStereoPanner():null;
  if(p.pan){p.src.connect(p.pan);p.pan.connect(p.gain)}else p.src.connect(p.gain);p.gain.connect(ctx.destination)};
 return p}
async function handle(from,m){const d=JSON.parse(m.data);if(!mic||d.to!==sid||!all[from])return;all[from].sessionId=m.sessionId;
 if(d.bye)return drop(from);
 if(d.hello){if(d.r&&peers[from])return;drop(from);if(pid<from){const p=peer(from);await p.pc.setLocalDescription(await p.pc.createOffer());send(from,'offer',{s:p.pc.localDescription.toJSON()})}else if(!d.r)send(from,'ice',{hello:1,r:1});return}
 let p=peers[from];if(m.type==='offer')p=peer(from);if(!p)return;
 if(d.s){await p.pc.setRemoteDescription(d.s);for(const c of p.q.splice(0))await p.pc.addIceCandidate(c);
  if(m.type==='offer'){await p.pc.setLocalDescription(await p.pc.createAnswer());send(from,'answer',{s:p.pc.localDescription.toJSON()})}}
 else if(d.c){p.pc.remoteDescription?await p.pc.addIceCandidate(d.c):p.q.push(d.c)}}
function onSignal(s){s.forEach(f=>{f.forEach(c=>{if(seen.has(c.key))return;seen.add(c.key);const m=c.val(),from=f.key;queue=queue.then(()=>handle(from,m)).catch(e=>console.warn('rtc',e));c.ref.remove()})})}
async function joinVoice(){if(joining||mic||dead)return;joining=true;
 try{ctx=ctx||new(window.AudioContext||window.webkitAudioContext)();ctx.resume();
  mic=listenOnly?ctx.createMediaStreamDestination().stream:await navigator.mediaDevices.getUserMedia({audio:audioOpts(micId()?{ideal:micId()}:null)});
  myAn=analyser(ctx.createMediaStreamSource(mic));
  for(const id in all)if(id!==pid&&isOn(all[id]))send(id,'ice',{hello:1})}
 catch(e){toast(e.name==='NotAllowedError'?'Kebenaran mikrofon ditolak.':'Mikrofon tidak tersedia.')}
 joining=false;voiceUI()}
function leaveVoice(quiet){if(!mic)return;for(const id in peers){if(!quiet)send(id,'ice',{bye:1});drop(id)}mic.getTracks().forEach(t=>t.stop());mic=null;voiceUI()}
function voiceUI(){$('vjoin').textContent=mic?'Leave Voice':'Join Voice';$('vmic').classList.toggle('h',!mic);if(mic)$('vmic').textContent=mic.getAudioTracks()[0].enabled?'Mic on (V)':'Mic muted (V)'}
function toggleMic(){if(!mic)return;const t=mic.getAudioTracks()[0];t.enabled=!t.enabled;voiceUI()}
function spatial(){if(!mic)return;const right=new THREE.Vector3(1,0,0).applyQuaternion(cam.quaternion);
 for(const id in peers){const p=peers[id],o=others[id];if(!p.gain)continue;let v=0,pan=0;
  if(o){const to=o.a.position.clone().sub(P.position),d=to.length();v=d<=6?1:d>=38?0:((38-d)/32)**2;pan=d>.1?Math.max(-1,Math.min(1,to.normalize().dot(right))):0}
  p.gain.gain.value=mutes.v.includes(id)?0:v;if(p.pan)p.pan.pan.value=pan}}
$('vjoin').onclick=()=>mic?leaveVoice():joinVoice();$('vmic').onclick=toggleMic;
addEventListener('keydown',e=>{if(e.code==='KeyV'&&!e.repeat&&!ui&&!/INPUT|TEXTAREA/.test(e.target.tagName))toggleMic()});

/* ===== REMOTE STUDIOS ===== */
let studiosData={},sent='';const remote={};
const sref=()=>db.ref('studios/'+pid);
/* Snapshot awam sahaja: tiada wang, video, gaji, nama staf atau kunci save */
function spec(){const rooms={};for(const k in S.staff||{}){const l=[].concat(S.staff[k]);if(l.length&&/^[a-z]{1,10}$/.test(k))rooms[k]=l[0].f?'f':'m'}
 return{ownerId:pid,ownerName:user,companyName:(S.companyName||user+' Studio').slice(0,60),ssmRegistered:!!S.ssmRegistered,tier:S.tier||1,level:S.level||1,rebirths:S.rebirths||0,plotIdx:mine,floorsUnlocked:1,cinemaUnlocked:false,rooms}}
function sync(){if(!pid||dead||solo||!online)return;const d=mine>=0?spec():null,j=JSON.stringify(d);if(j===sent)return;sent=j;
 if(!d)return sref().remove().catch(e=>console.warn(e));
 sref().onDisconnect().remove();sref().set({...d,updatedAt:TS}).catch(e=>{console.warn('studios: semak Rules',e)})}

function destroy(i){const r=remote[i];if(!r)return;scene.remove(r.group);r.group.traverse(o=>o.geometry&&o.geometry.dispose());
 for(const w of r.walls){const k=walls.indexOf(w);if(k>=0)walls.splice(k,1)}delete remote[i]}

/* Guna build() asal dengan menukar global seketika, kemudian pulihkan */
function buildRemoteStudio(i,d){destroy(i);
 const keep={home,base,baseWalls,S,user,hrAt,studioFloor,probeT,npcs:npcs.slice()};
 let r=null;
 try{home=plots[i];base=null;user=String(d.ownerName||'Player').slice(0,16);
  const staff={};for(const k in d.rooms||{})staff[k]=[{n:user+' '+k,f:d.rooms[k]==='f',sk:3,mood:80,mot:80,sal:0}];
  S={tier:Math.max(1,Math.min(5,d.tier|0)),level:d.level|0,companyName:String(d.companyName||'').slice(0,60),ssmRegistered:!!d.ssmRegistered,staff,videos:[],cash:0,bank:0};
  build();r={group:base,walls:baseWalls,staff:npcs.slice()}}
 catch(e){console.warn('Studio jauh gagal dibina',e);if(base)scene.remove(base)}
 finally{({home,base,baseWalls,S,user,hrAt,studioFloor,probeT}=keep);npcs.length=0;npcs.push(...keep.npcs)}
 if(!r)return;
 const lights=[];r.group.traverse(o=>{if(o.isLight)lights.push(o)});lights.forEach(l=>l.parent.remove(l)); /* elak lampu tambahan melambatkan FPS */
 walls.push(...r.walls);remote[i]=r}

function refresh(){const want={};
 for(const id in studiosData){const d=studiosData[id],i=d&&d.plotIdx,q=Number.isInteger(i)&&plots[i]&&locked(i);
  if(q&&q.ownerId===id&&plots[i]!==home)want[i]=d}
 for(const i in remote)if(!want[i])destroy(i);
 for(const i in want){const{updatedAt,...d}=want[i],j=JSON.stringify(d);
  if(!remote[i]||remote[i].json!==j){buildRemoteStudio(+i,want[i]);if(remote[i])remote[i].json=j}}}

let subscribed=false;
setInterval(()=>{if(!pid||dead){for(const i in remote)destroy(i);return}
 if(!subscribed&&!solo){subscribed=true;db.ref('studios').on('value',s=>{studiosData=s.val()||{};refresh()},e=>console.warn('studios: semak Rules',e))}
 sync();refresh()},1000);

let before=performance.now();
(function alive(t){requestAnimationFrame(alive);const dt=Math.min(.05,(t-before)/1000);before=t;
 for(const i in remote){const r=remote[i],near=r.group.position.distanceTo(P.position);r.group.visible=near<160;
  if(near<45)for(const n of r.staff)animateStaff(n,dt,clock)}})(before);

const logout0=window.mpLogout;
window.mpLogout=()=>{const gone=pid&&!dead&&!solo?sref().remove().catch(e=>console.warn(e)):null;return Promise.all([gone,logout0()])};

/* ===== VOICE GATE & MIKROFON ===== */
let listenOnly=false;
const micId=()=>{try{return localStorage.getItem('cc_mic_id')}catch(e){return null}};
function audioOpts(deviceId){return{echoCancellation:true,noiseSuppression:true,autoGainControl:true,...(deviceId?{deviceId}:{})}}
const micSel=document.createElement('select');micSel.id='vmic-select';$('mpbar').appendChild(micSel);
async function devices(){if(!navigator.mediaDevices||!navigator.mediaDevices.enumerateDevices)return;const l=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput');
 micSel.innerHTML=l.map((d,i)=>`<option value="${esc(d.deviceId)}">${esc(d.label||'Mikrofon '+(i+1))}</option>`).join('');if(l.some(d=>d.deviceId===micId()))micSel.value=micId()}
micSel.onchange=async()=>{const id=micSel.value;try{localStorage.setItem('cc_mic_id',id)}catch(e){}if(!mic)return;
 try{const ns=await navigator.mediaDevices.getUserMedia({audio:audioOpts(id?{exact:id}:null)}),t=ns.getAudioTracks()[0];t.enabled=listenOnly||mic.getAudioTracks()[0].enabled;
  for(const k in peers){const s=peers[k].pc.getSenders().find(s=>s.track&&s.track.kind==='audio');if(s)await s.replaceTrack(t)}
  mic.getTracks().forEach(x=>x.stop());mic=ns;listenOnly=false;myAn=analyser(ctx.createMediaStreamSource(ns));voiceUI()}catch(e){toast('Mikrofon gagal ditukar: '+e.name)}};
if(navigator.mediaDevices&&navigator.mediaDevices.addEventListener)navigator.mediaDevices.addEventListener('devicechange',devices);
const screen=html=>{const d=document.body.appendChild(document.createElement('div'));d.className='gate';d.innerHTML='<div class="card">'+html+'</div>';document.exitPointerLock&&document.exitPointerLock();for(const k in keys)keys[k]=false;return d};
addEventListener('keydown',e=>{if(document.querySelector('.gate')&&!['Tab','Enter','Space'].includes(e.code)){e.stopImmediatePropagation();e.preventDefault()}},true);
const unlock=d=>{d.remove();if(ui==='gate')ui=null};
async function tryJoin(d){await joinVoice();if(mic){unlock(d);devices();return}
 d.innerHTML='<div class="card"><h2>Mikrofon tidak tersedia</h2><button id="vr">Retry Mic</button><button id="vl">Listen-Only</button><button id="vs">Main tanpa suara</button></div>';
 $('vr').onclick=()=>tryJoin(d);$('vl').onclick=async()=>{listenOnly=true;await joinVoice();unlock(d)};$('vs').onclick=()=>unlock(d)}
const gateWait=setInterval(()=>{if(!pid||solo||dead||!S||ui)return;clearInterval(gateWait);ui='gate';
 const d=screen('<h2>Garis Panduan Voice Chat</h2><p>• Hormati pemain lain.<br>• Tiada spam, NSFW atau ucapan benci.<br>• Guna mute jika perlu.</p><button id="va">Agree & Join Voice</button>');
 $('va').onclick=()=>{$('va').disabled=true;tryJoin(d)}},500);

/* ===== ADMIN, TINDAKAN PEMAIN, DUIT ===== */
function isAdmin(n){return String(n).toLowerCase()==='nazeemfahman'}
function tools(id,d){if(id===pid)return'';return`<div><button data-x="pay" data-id="${esc(id)}">Send RM</button>${isAdmin(user)&&!isAdmin(d.username)?`<button data-x="warn" data-id="${esc(id)}">Warn</button><button data-x="kick" data-id="${esc(id)}">Kick</button>`:''}</div>`}
function moderate(id,kick){if(!isAdmin(user))return;const why=prompt((kick?'Sebab KICK':'Sebab amaran')+' (spam / kata kesat / gangguan)','spam');if(!why)return;
 db.ref('moderation/'+id).transaction(c=>({warnCount:((c&&c.warnCount)||0)+(kick?0:1),lastReason:why.slice(0,120),kickedAt:kick?now():(c&&c.kickedAt)||0,by:user,ts:now()})).then(()=>toast('Dihantar.'),fail)}
function send$(id){const to=all[id];if(!to)return;const n=Math.floor(+prompt('Jumlah RM (10 – 100,000). Fi 2%.'));if(!(n>=10&&n<=100000))return toast('Jumlah tidak sah.');
 const total=n+Math.ceil(n*.02);if(S.cash+S.bank<total)return toast('Duit tak cukup.');const note=(prompt('Nota (pilihan)')||'').slice(0,80);
 if(!confirm(`Hantar RM ${n} kepada ${to.username}? Jumlah ditolak RM ${total}.`)||S.cash+S.bank<total)return;
 const c=Math.min(S.cash,total);S.cash-=c;S.bank-=total-c;save();hud();
 db.ref('transfers/'+id).push().transaction(cur=>cur?undefined:{from:pid,fromName:user,amount:n,note,claimed:false,ts:TS},undefined,false)
  .then(r=>{if(!r.committed)throw new Error('gagal');toast('RM '+n+' dihantar kepada '+to.username)}).catch(e=>{S.cash+=c;S.bank+=total-c;save();hud();fail(e)})}
$('plist').addEventListener('click',e=>{const{x,id}=e.target.dataset;if(x==='pay')send$(id);else if(x)moderate(id,x==='kick')});
function onMod(v){if(!v)return;const k='cc_mod_'+pid,left=v.kickedAt&&now()-v.kickedAt<600000;let last=0;try{last=+localStorage.getItem(k)||0;localStorage.setItem(k,v.ts)}catch(e){}
 if(left){if(dead&&ui==='gate')return;save();window.mpLogout();ui='gate';document.querySelectorAll('.gate').forEach(x=>x.remove());const d=screen(`<h2>Anda di-kick</h2><p>${esc(v.lastReason)}</p><p>Cuba semula selepas 10 minit.</p><button id="rl">Reload</button>`);$('rl').onclick=()=>location.reload()}
 else if(v.ts>last&&v.warnCount){sfx('shutter');setTimeout(()=>sfx('shutter'),250);toast(`⚠ AMARAN ${v.warnCount}: ${v.lastReason}`);const d=screen(`<h2>⚠ Amaran ${+v.warnCount}</h2><p>${esc(v.lastReason)}</p><button id="ok">Faham</button>`),was=ui;ui='gate';$('ok').onclick=()=>{d.remove();ui=was==='gate'?'gate':null}}}
const social=setInterval(()=>{if(!pid||solo||!S)return;clearInterval(social);
 db.ref('moderation/'+pid).on('value',s=>onMod(s.val()),e=>console.warn('moderation: semak Rules',e));
 db.ref('transfers/'+pid).on('child_added',s=>{if(dead||s.val().claimed)return;s.ref.transaction(c=>c===null?c:c.claimed?undefined:{...c,claimed:true},(e,ok,snap)=>{const t=snap&&snap.val();if(e||!ok||!t)return;const a=Math.floor(t.amount);if(!(a>=10&&a<=100000))return;
  S.bank+=a;S.txLog=[...(S.txLog||[]),{from:t.fromName,a,ts:t.ts}].slice(-20);save();hud();toast(`💸 ${t.fromName} hantar RM ${a}${t.note?': '+t.note:''}`)},false)},e=>console.warn('transfers: semak Rules',e))},600);
})();
