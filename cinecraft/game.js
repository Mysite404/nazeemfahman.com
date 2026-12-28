/* CineCraft Tycoon — Complete Real-Time Multiplayer (Mode B)
 * Includes:
 * - Real-time player sync (deterministic avatar, smooth interpolation, walk/run/jump, minimap cyan dots)
 * - Shared plot claiming via RTDB transaction() (no double-claim, live SSM/studio name, stale >2m override)
 * - Floating nameplate above remote players (status dot + username + Lv/company + distance fade + speaking ring)
 * - Online/Offline status (.info/connected + onDisconnect) + Player List drawer (mention, mute chat, mute voice)
 * - Live text chat (limitToLast(50), XSS-safe, unread badge, click sender to @mention, chat mute)
 * - @Mention autocomplete dropdown + golden pill highlight + Web Audio two-tone chime (new live msgs only)
 * - Proximity WebRTC Voice Chat (STUN + Firebase /rtc/ signaling + Web Audio StereoPanner/Gain falloff 6..38m)
 *
 * SECURITY: Public nodes NEVER use the secret SHA-256 cloud-save key.
 * Public player ID uses 'u_' + lowercase sanitized username.
 */
"use strict";
(()=>{
const DB_URL='https://cinecraft-server-default-rtdb.asia-southeast1.firebasedatabase.app';
const STALE_MS=120000;
const VOICE_FULL_DIST=6;
const VOICE_MAX_DIST=38;
const CHAT_LIMIT=50;

const RTC_CONFIG={
 iceServers:[
  {urls:'stun:stun.l.google.com:19302'},
  {urls:'stun:stun1.l.google.com:19302'}
  /* NOTE: For players on strict mobile carrier NAT (CGNAT) or corporate Wi-Fi
   * where STUN peer-to-peer fails, add a TURN server entry here:
   * { urls: 'turn:YOUR_TURN_HOST:3478', username: 'YOUR_USER', credential: 'YOUR_PASS' }
   */
 ]
};

/* ===== LOCAL MUTE PREFERENCES ===== */
const MUTE_KEY='cc_mp_mutes';
let muteVoice=new Set(),muteChat=new Set();
try{
 const saved=JSON.parse(localStorage.getItem(MUTE_KEY)||'{}');
 if(Array.isArray(saved.voice))muteVoice=new Set(saved.voice);
 if(Array.isArray(saved.chat))muteChat=new Set(saved.chat);
}catch(e){}
function saveMutes(){
 try{localStorage.setItem(MUTE_KEY,JSON.stringify({voice:[...muteVoice],chat:[...muteChat]}))}catch(e){}
}

/* ===== SESSION ID (PER TAB) ===== */
let sessionId='';
try{
 sessionId=sessionStorage.getItem('cc_mp_sid')||'';
 if(!sessionId){sessionId='s_'+Math.random().toString(36).slice(2,10)+Date.now().toString(36);sessionStorage.setItem('cc_mp_sid',sessionId)}
}catch(e){sessionId='s_'+Math.random().toString(36).slice(2,12)}

/* ===== FIREBASE INIT (COMPAT CDN) ===== */
let db=null,fbReady=false;
try{
 if(window.firebase&&firebase.initializeApp&&firebase.database){
  if(!firebase.apps||!firebase.apps.length){
   firebase.initializeApp({databaseURL:DB_URL});
  }
  db=firebase.database();
  fbReady=true;
 }else{
  console.warn('[MP] Firebase Compat SDK tidak dijumpai. Semak tag <script> dan versi SDK dalam index.html.');
 }
}catch(e){
 console.warn('[MP] Gagal init Firebase:',e);
}

/* ===== STATE ===== */
let started=false,myPid=null,myPlotIdx=-1,claiming=false;
let isConnected=false,presTimer=0,heartTimer=0,lastSig='',lastPlotMeta='';
let presenceData={},plotsData={},voiceData={},remotePlayers={};
let seenChat=new Set(),unread=0,unreadMention=false,chatOpen=false,playersOpen=false;
let chatMsgs=[]; /* kept sorted, capped at CHAT_LIMIT */
let mentionCandidates=[],mentionIdx=-1,mentionStart=-1;
let voiceNodeOk=true;

/* WebRTC Voice state */
let voiceJoined=false,micMuted=false,localStream=null,voiceCtx=null,localAnalyser=null,localSpeaking=false;const rtcFromRefs={};
const peers={}; /* peerPid -> { pc, audioEl, src, panner, gain, analyser, stream, polite, makingOffer, ignoreOffer, pendingIce, speaking, speakHold } */
const _camFwd=new THREE.Vector3(),_camRight=new THREE.Vector3(),_toPeer=new THREE.Vector3(),_up=new THREE.Vector3(0,1,0);

const sanitizePid=name=>'u_'+String(name||'').toLowerCase().replace(/[^a-z0-9_]/g,'').slice(0,16);
const cleanStr=(s,n)=>String(s||'').slice(0,n);
const companyLabel=()=>{
 if(!S)return'';
 const baseName=cleanStr(S.companyName||(user?user+' Studio':''),48);
 return S.ssmRegistered?(baseName.toUpperCase()+' SDN. BHD.').slice(0,60):baseName;
};
const escRe=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const fmtTime=ts=>{const d=new Date(ts||Date.now());return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const fmtAgo=ts=>{
 if(!ts)return'Offline';
 const sec=Math.max(0,Math.floor((Date.now()-ts)/1000));
 if(sec<60)return'Baru sahaja';
 if(sec<3600)return Math.floor(sec/60)+'m lalu';
 if(sec<86400)return Math.floor(sec/3600)+'j lalu';
 return Math.floor(sec/86400)+'h lalu';
};

/* ===== TWO-TONE @MENTION CHIME (WEB AUDIO API) ===== */
let notiCtx=null;
function playMentionChime(){
 try{
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return;
  notiCtx=notiCtx||new AC();
  if(notiCtx.state==='suspended')notiCtx.resume().catch(()=>{});
  const now=notiCtx.currentTime;
  [[880,0,.18],[1174.66,.11,.26]].forEach(([freq,off,dur])=>{
   const osc=notiCtx.createOscillator(),g=notiCtx.createGain();
   osc.type='sine';osc.frequency.setValueAtTime(freq,now+off);
   g.gain.setValueAtTime(0.0001,now+off);
   g.gain.exponentialRampToValueAtTime(0.11,now+off+0.02);
   g.gain.exponentialRampToValueAtTime(0.0001,now+off+dur);
   osc.connect(g);g.connect(notiCtx.destination);
   osc.start(now+off);osc.stop(now+off+dur+0.02);
  });
 }catch(e){}
}

/* ===== MULTIPLAYER UI (DOM) ===== */
const el=id=>document.getElementById(id);
const mk=(tag,props={},parent=document.body)=>{const n=document.createElement(tag);Object.assign(n,props);parent.appendChild(n);return n};

const mpBar=mk('div',{id:'mp-bar',className:'p h'});
mpBar.innerHTML=`
 <button id="mp-players-btn" title="Senarai pemain">👥 <span id="mp-online-count">0</span></button>
 <button id="mp-voice-btn" title="Proximity Voice Chat">🎙 Voice</button>
 <button id="mp-mic-btn" class="h" title="Mute/Unmute Mic (V)">🎤</button>
`;

const playersPanel=mk('div',{id:'mp-players-panel',className:'p h'});
playersPanel.innerHTML=`
 <div class="mp-head"><b>Pemain</b><button id="mp-players-close" class="mp-x">✕</button></div>
 <div id="mp-players-status" class="mp-sub"></div>
 <div id="mp-players-list"></div>
`;

const chatToggle=mk('button',{id:'mp-chat-toggle',className:'h',innerHTML:'💬 Chat <span id="mp-unread" class="h">0</span>'});
const chatBox=mk('div',{id:'mp-chat-box',className:'p h'});
chatBox.innerHTML=`
 <div class="mp-head"><b>Live Chat</b><button id="mp-chat-close" class="mp-x">✕</button></div>
 <div id="mp-chat-log"></div>
 <div id="mp-mention-pop" class="h"></div>
 <div class="mp-chat-form">
  <input id="mp-chat-in" maxlength="300" placeholder="Taip mesej… (@nama untuk mention)" autocomplete="off">
  <button id="mp-chat-send">Hantar</button>
 </div>
`;

/* Toggle handlers */
el('mp-players-btn').onclick=()=>{
 playersOpen=!playersOpen;
 playersPanel.classList.toggle('h',!playersOpen);
 if(playersOpen)renderPlayersList();
};
el('mp-players-close').onclick=()=>{playersOpen=false;playersPanel.classList.add('h')};

function setChatOpen(open){
 chatOpen=open;
 chatBox.classList.toggle('h',!open);
 if(open){
  unread=0;unreadMention=false;updateUnread();
  chatToggle.classList.remove('mention-pulse');
  const log=el('mp-chat-log');log.scrollTop=log.scrollHeight;
  setTimeout(()=>el('mp-chat-in').focus(),20);
 }else{
  hideMentionPop();
 }
}
chatToggle.onclick=()=>setChatOpen(!chatOpen);
el('mp-chat-close').onclick=()=>setChatOpen(false);

function updateUnread(){
 const badge=el('mp-unread');
 badge.textContent=unread>99?'99+':unread;
 badge.classList.toggle('h',unread<=0);
 badge.classList.toggle('is-mention',unreadMention);
}

/* Chat input, @mention autocomplete, safe key blocking */
const chatIn=el('mp-chat-in'),mentionPop=el('mp-mention-pop');
chatIn.addEventListener('keydown',e=>{
 e.stopPropagation();
 if(!mentionPop.classList.contains('h')&&mentionCandidates.length){
  if(e.key==='ArrowDown'){e.preventDefault();mentionIdx=(mentionIdx+1)%mentionCandidates.length;paintMentionPop();return}
  if(e.key==='ArrowUp'){e.preventDefault();mentionIdx=(mentionIdx-1+mentionCandidates.length)%mentionCandidates.length;paintMentionPop();return}
  if(e.key==='Tab'||(e.key==='Enter'&&mentionIdx>=0)){e.preventDefault();applyMention(mentionCandidates[Math.max(0,mentionIdx)]);return}
  if(e.key==='Escape'){e.preventDefault();hideMentionPop();return}
 }
 if(e.key==='Enter'){e.preventDefault();sendChat();return}
 if(e.key==='Escape'){e.preventDefault();chatIn.blur();setChatOpen(false)}
});
chatIn.addEventListener('keyup',e=>e.stopPropagation());
chatIn.addEventListener('input',updateMentionPop);
el('mp-chat-send').onclick=sendChat;

function hideMentionPop(){mentionPop.classList.add('h');mentionCandidates=[];mentionIdx=-1;mentionStart=-1}
function updateMentionPop(){
 const pos=chatIn.selectionStart||0,before=chatIn.value.slice(0,pos);
 const m=before.match(/(?:^|\s)@([a-zA-Z0-9_]*)$/);
 if(!m){hideMentionPop();return}
 const q=m[1].toLowerCase();
 mentionStart=before.lastIndexOf('@');
 const list=Object.entries(presenceData)
  .filter(([pid,st])=>st&&st.username&&pid!==myPid&&st.username.toLowerCase().includes(q))
  .sort((a,b)=>(b[1].online?1:0)-(a[1].online?1:0)||a[1].username.localeCompare(b[1].username))
  .slice(0,6)
  .map(([,st])=>st.username);
 if(!list.length){hideMentionPop();return}
 mentionCandidates=list;mentionIdx=0;paintMentionPop();
}
function paintMentionPop(){
 mentionPop.innerHTML=mentionCandidates.map((u,i)=>`<div class="mp-mp-item${i===mentionIdx?' active':''}" data-u="${esc(u)}">@${esc(u)}</div>`).join('');
 mentionPop.classList.remove('h');
 mentionPop.querySelectorAll('.mp-mp-item').forEach(node=>{
  node.onmousedown=ev=>{ev.preventDefault();applyMention(node.dataset.u)};
 });
}
function applyMention(uname){
 const pos=chatIn.selectionStart||chatIn.value.length;
 const after=chatIn.value.slice(pos);
 const lead=chatIn.value.slice(0,mentionStart);
 chatIn.value=lead+'@'+uname+' '+after;
 const np=(lead+'@'+uname+' ').length;
 chatIn.setSelectionRange(np,np);
 chatIn.focus();
 hideMentionPop();
}
function insertMention(uname){
 if(!chatOpen)setChatOpen(true);
 const cur=chatIn.value;
 chatIn.value=(cur&&!cur.endsWith(' ')?cur+' ':cur)+'@'+uname+' ';
 chatIn.focus();
}

function sendChat(){
 if(!started||!fbReady||!db)return toast('Multiplayer belum bersambung.');
 const text=chatIn.value.trim().slice(0,300);
 if(!text)return;
 chatIn.value='';hideMentionPop();
 db.ref('chat').push({
  pid:myPid,
  name:cleanStr(user,16),
  text,
  ts:firebase.database.ServerValue.TIMESTAMP
 }).catch(e=>{
  console.warn('[MP] Chat send gagal:',e);
  toast('Gagal hantar mesej chat.');
 });
}

function renderChatMessage(msg){
 if(!msg||muteChat.has(msg.pid))return;
 const log=el('mp-chat-log');
 const row=document.createElement('div');
 const isMe=msg.pid===myPid;
 const mentionsMe=user&&new RegExp('(^|\\s)@'+escRe(user)+'(?![a-zA-Z0-9_])','i').test(msg.text||'');
 row.className='mp-msg'+(isMe?' self':'')+(mentionsMe&&!isMe?' mentioned':'');
 const safe=esc(msg.text||'').replace(/@([a-zA-Z0-9_]{3,16})/g,(full,nm)=>{
  const hit=user&&nm.toLowerCase()===user.toLowerCase();
  return`<span class="mp-mention${hit?' me':''}">@${nm}</span>`;
 });
 row.innerHTML=`<span class="mp-time">${fmtTime(msg.ts)}</span> <button class="mp-sender" data-u="${esc(msg.name||'')}">${esc(msg.name||'Anon')}</button>: <span class="mp-txt">${safe}</span>`;
 row.querySelector('.mp-sender').onclick=()=>insertMention(msg.name||'');
 log.appendChild(row);
 while(log.children.length>CHAT_LIMIT)log.removeChild(log.firstChild);
 log.scrollTop=log.scrollHeight;
}
function rerenderAllChat(){
 el('mp-chat-log').innerHTML='';
 chatMsgs.forEach(renderChatMessage);
}


addEventListener('keydown',e=>{if(/INPUT|TEXTAREA/.test(e.target.tagName))return;keys[e.code]=true; // MP PATCH



/* Voice buttons */
el('mp-voice-btn').onclick=()=>{
 if(!started)return;
 if(voiceJoined)leaveVoice();else joinVoice();
};
el('mp-mic-btn').onclick=()=>toggleMic();
addEventListener('keydown',e=>{
 if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable)return;
 if(e.code==='KeyV'&&!e.repeat&&!ui&&!rec&&voiceJoined)toggleMic();
});
function toggleMic(){
 if(!localStream)return;
 micMuted=!micMuted;
 localStream.getAudioTracks().forEach(t=>t.enabled=!micMuted);
 updateVoiceButtons();
 toast(micMuted?'Mic dimatikan (muted).':'Mic dihidupkan.');
}
function updateVoiceButtons(){
 const vb=el('mp-voice-btn'),mb=el('mp-mic-btn');
 vb.textContent=voiceJoined?'📞 Leave Voice':'🎙 Voice';
 vb.classList.toggle('on',voiceJoined);
 mb.classList.toggle('h',!voiceJoined);
 mb.textContent=micMuted?'🔇':'🎤';
 mb.classList.toggle('muted',micMuted);
 mb.classList.toggle('speaking',voiceJoined&&!micMuted&&localSpeaking);
}

/* ===== NAMEPLATE CANVAS SPRITE ===== */
function makeNameplate(){
 const c=document.createElement('canvas');c.width=512;c.height=112;
 const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;
 const mat=new THREE.SpriteMaterial({map:t,transparent:true,depthWrite:false});
 const sp=new THREE.Sprite(mat);sp.scale.set(3.6,0.78,1);sp.position.set(0,3.25,0);
 return{c,g:c.getContext('2d'),t,sp,sig:''};
}
function paintNameplate(np,st,speaking,mutedV){
 const online=!!st.online;
 const nm=st.username||'Player';
 const lv=st.level||1;
 const comp=st.companyName?(' · '+st.companyName.slice(0,22)):'';
 const sig=[online?1:0,nm,lv,comp,speaking?1:0,mutedV?1:0].join('|');
 if(sig===np.sig)return;
 np.sig=sig;
 const g=np.g;g.clearRect(0,0,512,112);
 /* pill background */
 const pad=18,h=72,y=24;
 g.fillStyle=speaking?'rgba(10,60,55,0.88)':'rgba(16,28,50,0.82)';
 roundRect(g,20,y,472,h,26);g.fill();
 g.lineWidth=speaking?5:2;
 g.strokeStyle=speaking?'#35ff9a':'rgba(242,182,61,0.55)';
 roundRect(g,20,y,472,h,26);g.stroke();
 /* status dot */
 g.beginPath();g.arc(54,y+h/2,11,0,Math.PI*2);
 g.fillStyle=online?'#35ff7a':'#8e99a8';g.fill();
 /* username */
 g.fillStyle='#f6f1e4';g.font='bold 30px sans-serif';g.textBaseline='middle';g.textAlign='left';
 g.fillText(nm+(mutedV?' 🔇':''),78,y+26,385);
 /* sub line: level + company */
 g.fillStyle='#f2b63d';g.font='bold 20px sans-serif';
 g.fillText('Lv '+lv+comp,78,y+54,390);
 /* speaking badge */
 if(speaking){
  g.fillStyle='#35ff9a';g.font='bold 20px sans-serif';g.textAlign='center';
  g.fillText('🔊',460,y+h/2);
 }
 np.t.needsUpdate=true;
}
function roundRect(ctx,x,y,w,h,r){
 ctx.beginPath();
 ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);
 ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
 ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);
 ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);
 ctx.closePath();
}

/* Speaking pulse ring under remote character */
function makeSpeakRing(){
 const geo=new THREE.RingGeometry(0.65,0.88,32);
 const mat=new THREE.MeshBasicMaterial({color:0x35ff9a,side:THREE.DoubleSide,transparent:true,opacity:0,depthWrite:false});
 const m=new THREE.Mesh(geo,mat);m.rotation.x=-Math.PI/2;m.position.y=0.09;
 return m;
}

/* ===== PLAYER LIST PANEL ===== */
function renderPlayersList(){
 const statusEl=el('mp-players-status');
 const entries=Object.entries(presenceData).filter(([,st])=>st&&st.username);
 const onlineN=entries.filter(([,st])=>st.online).length;
 el('mp-online-count').textContent=onlineN;
 statusEl.textContent=fbReady?(isConnected?`Online · ${onlineN} aktif`:'Menyambung semula...'):'Firebase SDK belum siap (semak versi SDK dalam index.html)';
 if(!playersOpen)return;
 entries.sort((a,b)=>(a[0]===myPid?-1:b[0]===myPid?1:0)||((b[1].online?1:0)-(a[1].online?1:0))||a[1].username.localeCompare(b[1].username));
 const listEl=el('mp-players-list');
 listEl.innerHTML=entries.map(([pid,st])=>{
  const isMe=pid===myPid,online=!!st.online;
  const mv=muteVoice.has(pid),mc=muteChat.has(pid);
  const inV=!!(voiceData[pid]&&voiceData[pid].on)||(pid===myPid&&voiceJoined);
  const spk=pid===myPid?(voiceJoined&&!micMuted&&localSpeaking):!!(peers[pid]&&peers[pid].speaking);
  const plotTxt=(st.plotIdx>=0&&st.plotIdx<=5)?`Plot ${st.plotIdx+1}`:'Tiada plot';
  return`<div class="mp-p-row${isMe?' me':''}">
   <div class="mp-p-main">
    <span class="mp-dot ${online?'on':'off'}"></span>
    <div>
     <b>${esc(st.username)}${isMe?' (Anda)':''}${inV?(spk?' <span class="mp-spk">🔊</span>':' 🎙'):''}</b>
     <div class="mp-sub">Lv ${st.level||1}${st.companyName?' · '+esc(st.companyName):''} · ${plotTxt}</div>
     <div class="mp-sub">${online?'Online':'Offline · '+fmtAgo(st.lastSeen)}</div>
    </div>
   </div>
   ${isMe?'':`<div class="mp-p-acts">
    <button data-act="at" data-pid="${esc(pid)}" data-u="${esc(st.username)}" title="Mention">@</button>
    <button data-act="vm" data-pid="${esc(pid)}" class="${mv?'muted':''}" title="${mv?'Unmute Voice':'Mute Voice'}">${mv?'🔇':'🔊'}</button>
    <button data-act="cm" data-pid="${esc(pid)}" class="${mc?'muted':''}" title="${mc?'Unmute Chat':'Mute Chat'}">${mc?'🚫':'💬'}</button>
   </div>`}
  </div>`;
 }).join('')||'<div class="mp-sub">Belum ada pemain lain.</div>';

 listEl.querySelectorAll('button[data-act]').forEach(b=>{
  b.onclick=()=>{
   const pid=b.dataset.pid,act=b.dataset.act;
   if(act==='at'){insertMention(b.dataset.u);playersOpen=false;playersPanel.classList.add('h')}
   if(act==='vm'){
    if(muteVoice.has(pid))muteVoice.delete(pid);else muteVoice.add(pid);
    saveMutes();renderPlayersList();
    toast(muteVoice.has(pid)?'Voice player dimute.':'Voice player dibuka.');
   }
   if(act==='cm'){
    if(muteChat.has(pid))muteChat.delete(pid);else muteChat.add(pid);
    saveMutes();rerenderAllChat();renderPlayersList();
    toast(muteChat.has(pid)?'Chat player disembunyikan.':'Chat player dipaparkan.');
   }
  };
 });
}

/* ===== SHARED PLOTS ===== */
function syncPlotVisuals(){
 plots.forEach((q,i)=>{
  if(q.mpTag){q.g.remove(q.mpTag);q.mpTag=null}
  const info=plotsData[i];
  const isMine=q===home||(info&&info.ownerId===myPid&&myPlotIdx===i);
  if(isMine){q.g.visible=false;q.mpLocked=false;q.mpOwner=null;return}
  q.g.visible=true;
  const ownerPres=info&&info.ownerId?presenceData[info.ownerId]:null;
  const stale=info&&(!ownerPres||(!ownerPres.online&&Date.now()-Math.max(info.claimedAt||0,ownerPres.lastSeen||0)>STALE_MS));
  const taken=!!(info&&info.ownerId&&info.ownerId!==myPid&&!stale);
  q.mpLocked=taken;
  q.mpOwner=taken?(info.companyName||info.ownerName||'Pemain lain'):null;
  if(q.g.children[1])q.g.children[1].visible=!taken&&!home;
  if(q.g.children[2])q.g.children[2].visible=!taken&&!home;
  if(taken){
   q.mpTag=label((info.companyName||info.ownerName||'Studio').toUpperCase(),0,4.6,0,q.g,8.5);
  }
 });
}

function tryClaimPlot(idx,q){
 if(!fbReady||!db){claim(q);return}
 if(claiming)return;
 claiming=true;
 const ref=db.ref('plots/'+idx);
 const myComp=companyLabel();
 const nowMs=Date.now();
 ref.transaction(cur=>{
  if(cur&&cur.ownerId&&cur.ownerId!==myPid){
   const op=presenceData[cur.ownerId];
   const stale=!op||(!op.online&&nowMs-Math.max(cur.claimedAt||0,op.lastSeen||0)>STALE_MS);
   if(!stale)return; /* abort: already claimed */
  }
  return{
   ownerId:myPid,
   ownerName:cleanStr(user,16),
   companyName:cleanStr(myComp,60),
   claimedAt:nowMs
  };
 },(err,committed,snap)=>{
  claiming=false;
  if(err){console.warn('[MP] Claim error:',err);toast('Gagal tuntut plot (semak sambungan/rules).');return}
  const val=snap&&snap.val();
  if(committed&&val&&val.ownerId===myPid){
   myPlotIdx=idx;
   lastPlotMeta=val.companyName;
   try{ref.onDisconnect().remove()}catch(e){}
   claim(q);
   syncPlotVisuals();
   pushPresence(true);
  }else{
   const who=(val&&(val.companyName||val.ownerName))||'pemain lain';
   toast('Plot ni dah dituntut oleh '+who+'!');
  }
 });
}

function releaseMyPlot(){
 if(!fbReady||!db||myPlotIdx<0)return Promise.resolve();
 const idx=myPlotIdx;
 const ref=db.ref('plots/'+idx);
 return ref.once('value').then(s=>{
  const v=s.val();
  if(v&&v.ownerId===myPid){
   try{ref.onDisconnect().cancel()}catch(e){}
   return ref.remove();
  }
 }).catch(()=>{});
}

/* ===== PRESENCE ===== */
function buildPresencePayload(online){
 return{
  username:cleanStr(user,16),
  gender:(S&&S.gender)==='female'?'female':'male',
  x:Number.isFinite(P.position.x)?+P.position.x.toFixed(2):0,
  y:Number.isFinite(P.position.y)?+P.position.y.toFixed(2):0,
  z:Number.isFinite(P.position.z)?+P.position.z.toFixed(2):0,
  ry:Number.isFinite(P.rotation.y)?+P.rotation.y.toFixed(2):0,
  level:Number(S&&S.level)||1,
  companyName:cleanStr(companyLabel(),60),
  ssmRegistered:!!(S&&S.ssmRegistered),
  online:!!online,
  lastSeen:firebase.database.ServerValue.TIMESTAMP,
  plotIdx:myPlotIdx>=0&&myPlotIdx<=5?myPlotIdx:-1,
  sessionId:cleanStr(sessionId,64)
 };
}

function pushPresence(force=false){
 if(!started||!fbReady||!db||!user)return;
 const sig=[
  P.position.x.toFixed(1),
  P.position.y.toFixed(1),
  P.position.z.toFixed(1),
  P.rotation.y.toFixed(2),
  S&&S.level||1,
  companyLabel(),
  S&&S.ssmRegistered?1:0,
  myPlotIdx
 ].join('|');
 if(!force&&sig===lastSig)return;
 lastSig=sig;
 db.ref('presence/'+myPid).set(buildPresencePayload(true)).catch(e=>console.warn('[MP] Presence gagal:',e));
 /* Keep owned plot label synced live if player renamed studio or registered SSM */
 if(myPlotIdx>=0){
  const comp=companyLabel();
  if(comp!==lastPlotMeta){
   lastPlotMeta=comp;
   db.ref('plots/'+myPlotIdx).update({
    ownerId:myPid,
    ownerName:cleanStr(user,16),
    companyName:cleanStr(comp,60),
    claimedAt:Date.now()
   }).catch(()=>{});
  }
 }
}

/* ===== REMOTE AVATARS ===== */
function spawnRemote(pid,st){
 const realRand=Math.random;
 let seed=hash(st.username||pid)%2147483646+1;
 Math.random=()=>(seed=seed*16807%2147483647)/2147483647;
 let mesh;
 try{mesh=person(scene,st.gender==='female'?'female':'male')}finally{Math.random=realRand}
 const np=makeNameplate();mesh.add(np.sp);
 const ring=makeSpeakRing();mesh.add(ring);
 mesh.position.set(st.x||0,st.y||0,st.z||0);
 mesh.rotation.y=st.ry||0;
 const rp={pid,mesh,np,ring,gender:st.gender||'male',tx:st.x||0,ty:st.y||0,tz:st.z||0,try:st.ry||0,sp:0,vy:0,lastY:st.y||0};
 paintNameplate(np,st,false,muteVoice.has(pid));
 remotePlayers[pid]=rp;
 return rp;
}
function removeRemote(pid){
 const rp=remotePlayers[pid];
 if(!rp)return;
 scene.remove(rp.mesh);
 if(rp.np&&rp.np.t)rp.np.t.dispose();
 delete remotePlayers[pid];
}

/* ===== PROXIMITY WEBRTC VOICE ===== */
function ensureVoiceCtx(){
 const AC=window.AudioContext||window.webkitAudioContext;
 if(!AC)return null;
 if(!voiceCtx)voiceCtx=new AC();
 if(voiceCtx.state==='suspended')voiceCtx.resume().catch(()=>{});
 return voiceCtx;
}

async function joinVoice(){
 if(!fbReady||!db)return toast('Firebase belum bersambung untuk Voice Chat.');
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){
  return toast('Voice Chat perlukan HTTPS atau browser yang menyokong mikrofon.');
 }
 try{
  ensureVoiceCtx();
  localStream=await navigator.mediaDevices.getUserMedia({
   audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},
   video:false
  });
 }catch(e){
  const msg=e.name==='NotAllowedError'?'Izin mikrofon ditolak. Benarkan mikrofon di Tetapan Browser.'
   :e.name==='NotFoundError'?'Mikrofon tidak dijumpai pada peranti ini.'
   :'Gagal hidupkan mikrofon: '+(e.message||e.name);
  return toast(msg);
 }
 voiceJoined=true;micMuted=false;
 if(voiceCtx){
  const src=voiceCtx.createMediaStreamSource(localStream);
  localAnalyser=voiceCtx.createAnalyser();localAnalyser.fftSize=256;
  src.connect(localAnalyser);
 }
 updateVoiceButtons();
 /* Clear old inbox then register in /voice */
 try{await db.ref('rtc/'+myPid).remove()}catch(e){}
 try{
  const vr=db.ref('voice/'+myPid);
  await vr.set({on:true,sid:sessionId,ts:firebase.database.ServerValue.TIMESTAMP});
  vr.onDisconnect().remove();
  voiceNodeOk=true;
 }catch(e){
  voiceNodeOk=false;
  console.warn('[MP] /voice node ditolak (publish database.rules.json terkini untuk status voice penuh):',e);
 }
 /* Start signaling listener */
 db.ref('rtc/'+myPid).off();db.ref('rtc/'+myPid).on('child_added',onRtcFrom);
 /* Initiate WebRTC calls: glare-free lower pid calls higher pid when voiceNodeOk */
 Object.keys(presenceData).forEach(pid=>{
  if(pid===myPid||!presenceData[pid]?.online)return;
  if(voiceNodeOk){
   if(voiceData[pid]?.on&&myPid<pid)connectPeer(pid,true);
  }else{
   connectPeer(pid,true);
  }
 });
 toast('Voice Chat aktif! Tekan [V] untuk mute/unmute mic.');
 renderPlayersList();
}

function leaveVoice(){
 voiceJoined=false;micMuted=false;localSpeaking=false;
 if(fbReady&&db&&myPid){
  try{db.ref('rtc/'+myPid).off()}catch(e){}
  for(const k of Object.keys(rtcFromRefs)){try{rtcFromRefs[k].off()}catch(e){}delete rtcFromRefs[k]}
  try{db.ref('rtc/'+myPid).remove()}catch(e){}
  if(voiceNodeOk){
   try{db.ref('voice/'+myPid).onDisconnect().cancel()}catch(e){}
   try{db.ref('voice/'+myPid).remove()}catch(e){}
  }
 }
 Object.keys(peers).forEach(closePeer);
 if(localStream){localStream.getTracks().forEach(t=>t.stop());localStream=null}
 localAnalyser=null;
 updateVoiceButtons();renderPlayersList();
 toast('Keluar dari Voice Chat.');
}

function closePeer(pid){
 const p=peers[pid];if(!p)return;
 try{p.pc.close()}catch(e){}
 try{if(p.src)p.src.disconnect()}catch(e){}
 try{if(p.panner)p.panner.disconnect()}catch(e){}
 try{if(p.gain)p.gain.disconnect()}catch(e){}
 try{if(p.audioEl&&p.audioEl.parentNode)p.audioEl.parentNode.removeChild(p.audioEl)}catch(e){}
 delete peers[pid];
}

function sendSignal(toPid,type,payload){
 if(!fbReady||!db||!voiceJoined)return;
 db.ref(`rtc/${toPid}/${myPid}`).push({
  type,
  data:JSON.stringify(payload),
  sessionId:cleanStr(sessionId,64)
 }).catch(()=>{});
}

function getOrCreatePeer(pid){
 if(peers[pid])return peers[pid];
 const pc=new RTCPeerConnection(RTC_CONFIG);
 const peer={
  pc,
  audioEl:null,src:null,panner:null,gain:null,analyser:null,
  polite:myPid>pid,
  makingOffer:false,ignoreOffer:false,pendingIce:[],
  speaking:false,speakHold:0
 };
 peers[pid]=peer;

 if(localStream){
  localStream.getTracks().forEach(track=>pc.addTrack(track,localStream));
 }

 pc.onicecandidate=ev=>{
  if(ev.candidate&&voiceJoined)sendSignal(pid,'ice',ev.candidate);
 };

 pc.ontrack=ev=>{
  const stream=ev.streams&&ev.streams[0]?ev.streams[0]:new MediaStream([ev.track]);
  const ctx=ensureVoiceCtx();
  if(!peer.audioEl){
   /* Hidden muted <audio> keeps Chrome/Edge decoding WebRTC stream reliably */
   const a=document.createElement('audio');
   a.autoplay=true;a.playsInline=true;a.muted=true;a.srcObject=stream;
   document.body.appendChild(a);a.play().catch(()=>{});
   peer.audioEl=a;
  }else{
   peer.audioEl.srcObject=stream;
  }
  if(ctx&&!peer.src){
   try{
    const src=ctx.createMediaStreamSource(stream);
    const gain=ctx.createGain();gain.gain.value=0;
    let panner=null;
    if(typeof ctx.createStereoPanner==='function'){
     panner=ctx.createStereoPanner();
     src.connect(panner);panner.connect(gain);
    }else{
     src.connect(gain);
    }
    gain.connect(ctx.destination);
    const analyser=ctx.createAnalyser();analyser.fftSize=256;
    src.connect(analyser);
    peer.src=src;peer.panner=panner;peer.gain=gain;peer.analyser=analyser;
   }catch(e){console.warn('[MP] Web Audio route gagal:',e)}
  }
 };

 pc.onconnectionstatechange=()=>{
  if(pc.connectionState==='failed'||pc.connectionState==='closed'){
   closePeer(pid);
  }
 };

 return peer;
}

async function connectPeer(pid,isInitiator){
 if(!voiceJoined||pid===myPid)return;
 const peer=getOrCreatePeer(pid);
 if(!isInitiator)return;
 try{
  peer.makingOffer=true;
  const offer=await peer.pc.createOffer();
  await peer.pc.setLocalDescription(offer);
  sendSignal(pid,'offer',peer.pc.localDescription);
 }catch(e){
  console.warn('[MP] Offer gagal:',e);
 }finally{
  peer.makingOffer=false;
 }
}

function onRtcFrom(fromSnap){
 const fromPid=fromSnap.key;
 if(!fromPid||fromPid===myPid)return;
 if(rtcFromRefs[fromPid]){try{rtcFromRefs[fromPid].off()}catch(e){}}
 rtcFromRefs[fromPid]=fromSnap.ref;
 fromSnap.ref.on('child_added',async msgSnap=>{
  const msg=msgSnap.val();
  msgSnap.ref.remove().catch(()=>{});
  if(!msg||!voiceJoined)return;
  if(muteVoice.has(fromPid)&&msg.type==='offer'){
   /* still negotiate so unmute works instantly later; gain stays 0 */
  }
  let payload;
  try{payload=JSON.parse(msg.data)}catch(e){return}
  const peer=getOrCreatePeer(fromPid);
  try{
   if(msg.type==='offer'||msg.type==='answer'){
    const desc=new RTCSessionDescription(payload);
    const offerCollision=msg.type==='offer'&&(peer.makingOffer||peer.pc.signalingState!=='stable');
    peer.ignoreOffer=!peer.polite&&offerCollision;
    if(peer.ignoreOffer)return;
    if(offerCollision){
     await Promise.all([
      peer.pc.setLocalDescription({type:'rollback'}),
      peer.pc.setRemoteDescription(desc)
     ]);
    }else{
     await peer.pc.setRemoteDescription(desc);
    }
    while(peer.pendingIce.length){
     const c=peer.pendingIce.shift();
     peer.pc.addIceCandidate(new RTCIceCandidate(c)).catch(()=>{});
    }
    if(msg.type==='offer'){
     const ans=await peer.pc.createAnswer();
     await peer.pc.setLocalDescription(ans);
     sendSignal(fromPid,'answer',peer.pc.localDescription);
    }
   }else if(msg.type==='ice'){
    if(peer.pc.remoteDescription&&peer.pc.remoteDescription.type){
     await peer.pc.addIceCandidate(new RTCIceCandidate(payload));
    }else{
     peer.pendingIce.push(payload);
    }
   }
  }catch(e){
   if(!peer.ignoreOffer)console.warn('[MP] RTC signal error:',e);
  }
 });
}

function measureRMS(analyser,buf){
 analyser.getByteTimeDomainData(buf);
 let sum=0;
 for(let i=0;i<buf.length;i++){const v=(buf[i]-128)/128;sum+=v*v}
 return Math.sqrt(sum/buf.length);
}
const _rmsBuf=new Uint8Array(256);let _plTick=0;

function updateVoiceSpatial(dt){
 if(!voiceJoined)return;
 if(localAnalyser&&!micMuted){
  localSpeaking=measureRMS(localAnalyser,_rmsBuf)>0.03;
 }else localSpeaking=false;
 updateVoiceButtons();

 if(!voiceCtx)return;
 cam.getWorldDirection(_camFwd);_camFwd.y=0;
 if(_camFwd.lengthSq()<0.0001)_camFwd.set(0,0,-1);
 _camFwd.normalize();
 _camRight.crossVectors(_camFwd,_up).normalize();

 for(const[pid,peer]of Object.entries(peers)){
  const rp=remotePlayers[pid];
  if(!peer.gain||!rp||!presenceData[pid]?.online){
   if(peer.gain)peer.gain.gain.setTargetAtTime(0,voiceCtx.currentTime,0.05);
   peer.speaking=false;
   continue;
  }
  const d=P.position.distanceTo(rp.mesh.position);
  let vol=0;
  if(!muteVoice.has(pid)){
   if(d<=VOICE_FULL_DIST)vol=1;
   else if(d>=VOICE_MAX_DIST)vol=0;
   else{const f=1-(d-VOICE_FULL_DIST)/(VOICE_MAX_DIST-VOICE_FULL_DIST);vol=f*f}
  }
  peer.gain.gain.setTargetAtTime(vol,voiceCtx.currentTime,0.05);
  if(peer.panner){
   _toPeer.copy(rp.mesh.position).sub(P.position);_toPeer.y=0;
   const pan=d>0.1?Math.max(-1,Math.min(1,_toPeer.normalize().dot(_camRight))):0;
   peer.panner.pan.setTargetAtTime(pan,voiceCtx.currentTime,0.05);
  }
  if(peer.analyser&&!muteVoice.has(pid)&&vol>0.01){
   const rms=measureRMS(peer.analyser,_rmsBuf);
   if(rms>0.028){peer.speaking=true;peer.speakHold=0.35}
   else if((peer.speakHold-=dt)<=0)peer.speaking=false;
  }else{
   peer.speaking=false;
  }
 }
 if(playersOpen){if((_plTick+=dt)>=0.25){_plTick=0;renderPlayersList()}}
}

/* ===== START MULTIPLAYER AFTER LOGIN ===== */
function startMultiplayer(){
 if(started)return;
 started=true;
 myPid=sanitizePid(user);
 mpBar.classList.remove('h');
 chatToggle.classList.remove('h');
 if(!fbReady||!db){renderPlayersList();return}

 /* 1. Connection status + onDisconnect */
 const myPresRef=db.ref('presence/'+myPid);
 db.ref('.info/connected').on('value',snap=>{
  isConnected=!!snap.val();
  if(isConnected){
   try{
    myPresRef.onDisconnect().update({
     online:false,
     lastSeen:firebase.database.ServerValue.TIMESTAMP
    });
   }catch(e){}
   pushPresence(true);
   if(myPlotIdx>=0){
    try{db.ref('plots/'+myPlotIdx).onDisconnect().remove()}catch(e){}
   }
   if(voiceJoined&&voiceNodeOk){
    try{
     db.ref('voice/'+myPid).onDisconnect().remove();
     db.ref('voice/'+myPid).set({on:true,sid:sessionId,ts:firebase.database.ServerValue.TIMESTAMP}).catch(()=>{});
    }catch(e){}
   }
  }
  renderPlayersList();
 });

 /* 2. Presence listener */
 db.ref('presence').on('value',snap=>{
  presenceData=snap.val()||{};
  /* Sync remote 3D avatars */
  for(const pid of Object.keys(remotePlayers)){
   const st=presenceData[pid];
   if(!st||!st.online||pid===myPid){
    removeRemote(pid);
    if(peers[pid])closePeer(pid);
   }
  }
  for(const[pid,st]of Object.entries(presenceData)){
   if(pid===myPid||!st||!st.online)continue;
   const rp=remotePlayers[pid]||spawnRemote(pid,st);
   if(rp.sid&&st.sessionId&&rp.sid!==st.sessionId&&peers[pid]){closePeer(pid)}
   rp.sid=st.sessionId||rp.sid||'';
   rp.sp=Math.hypot((st.x||0)-rp.tx,(st.z||0)-rp.tz)*6;
   rp.tx=Number(st.x)||0;rp.ty=Number(st.y)||0;rp.tz=Number(st.z)||0;rp.try=Number(st.ry)||0;
  }
  syncPlotVisuals();
  renderPlayersList();
 });

 /* 3. Shared plots listener */
 db.ref('plots').on('value',snap=>{
  plotsData=snap.val()||{};
  syncPlotVisuals();
 });

 /* 4. Voice roster listener (clean glare-free P2P trigger) */
 db.ref('voice').on('value',snap=>{
  voiceData=snap.val()||{};
  if(voiceJoined&&voiceNodeOk){
   for(const[pid,v]of Object.entries(voiceData)){
    if(pid===myPid||!v||!v.on||!presenceData[pid]?.online)continue;
    if(!peers[pid]&&myPid<pid)connectPeer(pid,true);
   }
   for(const pid of Object.keys(peers)){
    if(!voiceData[pid]||!voiceData[pid].on)closePeer(pid);
   }
  }
  renderPlayersList();
 },()=>{voiceNodeOk=false});

 /* 5. Chat: load backlog first without chimes, then stream live messages */
 const chatQuery=db.ref('chat').orderByChild('ts').limitToLast(CHAT_LIMIT);
 chatQuery.once('value',snap=>{
  const init=[];
  snap.forEach(c=>{seenChat.add(c.key);init.push(c.val())});
  chatMsgs=init;
  rerenderAllChat();
  chatQuery.on('child_added',c=>{
   if(seenChat.has(c.key))return;
   seenChat.add(c.key);
   const msg=c.val();
   if(!msg)return;
   chatMsgs.push(msg);
   if(chatMsgs.length>CHAT_LIMIT)chatMsgs.shift();
   renderChatMessage(msg);
   if(msg.pid===myPid||muteChat.has(msg.pid))return;
   const mentionsMe=user&&new RegExp('(^|\\s)@'+escRe(user)+'(?![a-zA-Z0-9_])','i').test(msg.text||'');
   if(mentionsMe){
    playMentionChime();
    toast('💬 '+msg.name+' mention kau dalam chat!');
    if(!chatOpen){unreadMention=true;chatToggle.classList.add('mention-pulse')}
   }
   if(!chatOpen){unread++;updateUnread()}
  });
 });
}

/* ===== LOGOUT CLEANUP ===== */
async function mpLogout(){
 if(voiceJoined)leaveVoice();
 const tasks=[];
 if(fbReady&&db&&myPid){
  if(myPlotIdx>=0)tasks.push(releaseMyPlot());
  try{db.ref('presence/'+myPid).onDisconnect().cancel()}catch(e){}
  tasks.push(db.ref('presence/'+myPid).update({
   online:false,
   lastSeen:firebase.database.ServerValue.TIMESTAMP,
   plotIdx:-1
  }).catch(()=>{}));
 }
 if(typeof window.ccCloudPush==='function')tasks.push(window.ccCloudPush());
 else save();
 await Promise.race([Promise.all(tasks),new Promise(r=>setTimeout(r,2000))]);
}
addEventListener('beforeunload',()=>{
 if(!started||!fbReady||!db||!myPid)return;
 try{db.ref('presence/'+myPid).update({online:false,lastSeen:firebase.database.ServerValue.TIMESTAMP})}catch(e){}
});

/* ===== HOOKS INTO game.js ===== */
const origClaim=claim;
claim=p=>{
 origClaim(p);
 syncPlotVisuals();
 if(started)pushPresence(true);
};

const origInteract=interact;
interact=()=>{
 if(!home){
  const p=P.position;
  const q=plots.find(pl=>Math.hypot(p.x-pl.x,p.z-pl.z)<3.5);
  if(q){
   const idx=plots.indexOf(q);
   if(q.mpLocked)return{t:'Claimed by '+q.mpOwner,go:()=>toast('Plot ni dah dituntut oleh '+q.mpOwner+'!')};
   return{t:claiming?'Claiming plot...':'Claim this plot',go:()=>tryClaimPlot(idx,q)};
  }
 }
 return origInteract();
};

const origDrawMap=drawMap;
drawMap=()=>{
 origDrawMap();
 const m=v=>90+v*.69;
 /* Red marker for other players' claimed plots */
 plots.forEach(q=>{
  if(q.mpLocked){
   mg.fillStyle='#ff5252';
   mg.fillRect(m(q.x)-7,m(q.z)-7,14,14);
  }
 });
 /* Cyan dot for remote online players */
 for(const rp of Object.values(remotePlayers)){
  const px=m(rp.mesh.position.x),pz=m(rp.mesh.position.z);
  mg.fillStyle='#10203a';mg.beginPath();mg.arc(px,pz,5,0,Math.PI*2);mg.fill();
  mg.fillStyle='#3ce0ff';mg.beginPath();mg.arc(px,pz,3.5,0,Math.PI*2);mg.fill();
 }
};

const origPause=pause;
pause=()=>{
 origPause();
 const lo=el('lo');
 if(lo)lo.onclick=async()=>{
  lo.disabled=true;lo.textContent='Log keluar...';
  await mpLogout();
  location.reload();
 };
};

/* Per-frame multiplayer tick wrapped cleanly around R.render */
const origRender=R.render.bind(R);
let mpPrev=performance.now();
R.render=(sc,c)=>{
 const now=performance.now(),dt=Math.min(0.05,(now-mpPrev)/1000);mpPrev=now;
 if(user&&S&&!started)startMultiplayer();
 if(started&&fbReady&&db){
  presTimer+=dt;heartTimer+=dt;
  if(presTimer>=0.14){presTimer=0;pushPresence(heartTimer>=15);if(heartTimer>=15)heartTimer=0}
  const k=1-Math.exp(-10*dt);
  for(const[pid,rp]of Object.entries(remotePlayers)){
   const m=rp.mesh,st=presenceData[pid];
   const dy=rp.ty-m.position.y;
   m.position.x+=(rp.tx-m.position.x)*k;
   m.position.y+=dy*k;
   m.position.z+=(rp.tz-m.position.z)*k;
   const diff=Math.atan2(Math.sin(rp.try-m.rotation.y),Math.cos(rp.try-m.rotation.y));
   m.rotation.y+=diff*k;
   const groundY=getTerrainHeight(m.position.x,m.position.z);
   const grounded=Math.abs(m.position.y-groundY)<0.35;
   const vy=(rp.ty-rp.lastY)/Math.max(dt,0.016);rp.lastY=rp.ty;
   animate(m,dt,clock,Math.min(rp.sp,17),grounded?0:vy,grounded,diff/Math.max(dt,0.016),0,false);
   rp.sp*=0.9;
   const dist=m.position.distanceTo(P.position);
   const spk=!!(peers[pid]&&peers[pid].speaking);
   if(st)paintNameplate(rp.np,st,spk,muteVoice.has(pid));
   rp.np.sp.visible=dist<65;
   rp.np.sp.material.opacity=dist<35?1:Math.max(0,(65-dist)/30);
   rp.ring.material.opacity=spk?(0.45+0.35*Math.sin(clock*10)):0;
   const rs=spk?(1+0.12*Math.sin(clock*10)):1;rp.ring.scale.set(rs,rs,1);
  }
  updateVoiceSpatial(dt);
 }
 origRender(sc,c);
};
})();