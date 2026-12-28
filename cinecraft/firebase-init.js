/* Cloud save CineCraft -> Firebase Realtime Database (REST). Mesti dimuatkan SELEPAS game.js. */
(()=>{
const DB='https://cinecraft-server-default-rtdb.asia-southeast1.firebasedatabase.app';
let key=null,dirty=false,passing=false;
const badge=document.body.appendChild(document.createElement('div'));
badge.id='cc-cloud-badge';
badge.style.cssText='position:fixed;right:198px;bottom:10px;z-index:9;font:12px sans-serif;background:#000b;color:#fff;padding:5px 11px;border:1px solid #ffffff28;border-radius:20px;display:none;pointer-events:none';
const show=t=>{badge.textContent=t;badge.style.display='block'};
const url=()=>`${DB}/saves/${key}.json`;

/* Fetch helper dengan timeout serasi semua browser (termasuk Safari lama) */
async function fetchTO(u,opts={},ms=6000){
 if(typeof AbortController==='undefined')return fetch(u,opts);
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),ms);
 try{return await fetch(u,{...opts,signal:ctrl.signal})}finally{clearTimeout(timer)}
}

/* Kunci = SHA-256('cc|'+username+'|'+password): password tidak disimpan di server */
async function makeKey(n,p){
 if(!crypto||!crypto.subtle)throw new Error('Perlu HTTPS atau localhost');
 const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('cc|'+n+'|'+p));
 return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
}

async function pull(n,p){
 try{
  key=await makeKey(n,p);
  const r=await fetchTO(url());if(!r.ok)throw new Error('HTTP '+r.status);
  const d=await r.json(),k='u_'+n,local=users[k];
  if(d&&d.json&&(!local||(d.savedAt||0)>(local.save.savedAt||0))){
   users[k]={pw:hash(n+p),save:JSON.parse(d.json)};
   try{localStorage.setItem('cc_users',JSON.stringify(users))}catch(e){}
  }
  show('☁ Cloud disambungkan');
 }catch(e){console.warn('Cloud load gagal',e);show('☁ Offline (semak Rules Firebase)')}
}

async function push(){
 if(!dirty||!key||!user||!S)return;dirty=false;
 /* disimpan sebagai string supaya array kosong tidak hilang */
 const body=JSON.stringify({json:JSON.stringify(S),savedAt:S.savedAt||Date.now()});
 try{
  const r=await fetchTO(url(),{method:'PUT',body,keepalive:body.length<60000});
  if(!r.ok)throw new Error('HTTP '+r.status);
  show('☁ Disimpan');
 }catch(e){dirty=true;console.warn('Cloud save gagal',e);show('☁ Gagal simpan')}
}

window.ccCloudPush=push;
const localSave=save;
save=function(){if(user&&S)S.savedAt=Date.now();localSave();dirty=true};
setInterval(push,8000);
addEventListener('pagehide',push);
document.addEventListener('visibilitychange',()=>{if(document.hidden)push()});

/* Tarik data cloud dahulu, kemudian teruskan Log in / Register asal */
document.addEventListener('click',async e=>{
 const b=e.target.closest&&e.target.closest('#li,#rg');if(!b||passing)return;
 const n=$('un').value.trim(),p=$('pw').value;if(!/^\w{3,16}$/.test(n)||p.length<3)return;
 e.stopImmediatePropagation();e.preventDefault();b.disabled=true;
 await pull(n,p);
 b.disabled=false;passing=true;b.click();passing=false;
 if(!user)key=null;
},true);
})();
