/* 1) PASTE YOUR FIREBASE CONFIG: Console > Project settings > Your apps > Web.
      databaseURL is required (create a Realtime Database first).
   2) Database rules:
      {"rules":{"rooms":{"$room":{".read":true,".write":true,"messages":{".indexOn":"time"}}}}} */
const firebaseConfig = {
  apiKey: 'AIzaSyDWFUSszNfvDoRK9PJm2VtQthH8rXxt7RE',
  authDomain: 'zeemeet-7f316.firebaseapp.com',
  databaseURL: 'https://zeemeet-7f316-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'zeemeet-7f316',
  storageBucket: 'zeemeet-7f316.firebasestorage.app',
  messagingSenderId: '789632795646',
  appId: '1:789632795646:web:18549305d8dee990e536af'
};
/* ---- METERED.CA TURN: paste from your Metered dashboard ----
   Copy the hostname too: it depends on plan and region
   (free plans may show standard.relay.metered.ca). */
const TURN_HOST = 'global.relay.metered.ca';
const TURN_USER = 'YOUR_METERED_USERNAME';
const TURN_PASS = 'YOUR_METERED_CREDENTIAL';
const TURN_READY = !TURN_USER.startsWith('YOUR_') && !TURN_PASS.startsWith('YOUR_');
const ICE = {
  iceCandidatePoolSize: 10,
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    ...(TURN_READY ? [{
      urls: [
        `turn:${TURN_HOST}:80`,                    // UDP
        `turn:${TURN_HOST}:80?transport=tcp`,      // TCP
        `turn:${TURN_HOST}:443`,                   // UDP
        `turns:${TURN_HOST}:443?transport=tcp`     // TLS over TCP
      ],
      username: TURN_USER,
      credential: TURN_PASS
    }] : [])
  ]
};
const log = (...args) => console.log('[lepak]', ...args);
if (!TURN_READY) console.warn('[lepak] TURN is not configured: calls across networks may fail');
const LEVELS = [{ h: 1080, br: 2500000 }, { h: 720, br: 1200000 }, { h: 480, br: 500000 }];

const $ = id => document.getElementById(id);
const clean = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
let room = clean(new URLSearchParams(location.search).get('room') || '');
let db, ref, me, myName, joinedAt, micTrack, camTrack, screenTrack, screenAudio, audioCtx;
let mic = true, cam = true, deaf = false, micBeforeDeaf = true, pinned = null, unread = 0;
let people = {}, watch = false;
const peers = {}, meters = {};

const icon = (el, name) => { el.querySelector('svg,i')?.remove(); el.insertAdjacentHTML('afterbegin', `<i data-lucide="${name}"></i>`); lucide.createIcons(); };
const make = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || '', textContent: text || '' });
const roomUrl = () => `${location.origin}${location.pathname}?room=${room}`;

/* ---------- Landing ---------- */
if (room) { $('primary').textContent = 'Join room'; $('codeRow').hidden = true; }
lucide.createIcons();
$('joinForm').onsubmit = e => { e.preventDefault(); join(!room); };
$('joinCode').onclick = () => {
  const code = clean($('code').value);
  if (code.length !== 6) return $('error').textContent = 'Enter the 6-character room code.';
  room = code;
  history.pushState({}, '', roomUrl());
  if ($('joinForm').reportValidity()) join(false);
  else { $('primary').textContent = 'Join room'; $('codeRow').hidden = true; }
};
window.onpopstate = () => location.reload();

const getTrack = async (kind) => {
  const constraints = kind === 'audio'
    ? { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }
    : { video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 }, facingMode: 'user' } };
  const get = async c => (await navigator.mediaDevices.getUserMedia(c)).getTracks()[0];
  const id = load(kind === 'audio' ? 'lepak_mic' : 'lepak_cam');
  if (id) {
    const exact = { [kind]: { ...constraints[kind], deviceId: { exact: id } } };
    if (kind === 'video') delete exact.video.facingMode;
    try { return await get(exact); } catch (err) { console.warn('[lepak] saved device unavailable', err.name); }
  }
  try { return await get(constraints); }
  catch { return null; }
};

/* ---------- Lobby: cached name, devices, preview ---------- */
function load(key) { try { return localStorage.getItem(key); } catch { return null; } }
function save(key, value) { try { localStorage.setItem(key, value); } catch {} }
$('name').value = load('lepak_name') || '';
$('name').oninput = () => save('lepak_name', $('name').value.trim());

let lobbyQueue = Promise.resolve(); // one device change at a time
const inLobby = fn => lobbyQueue = lobbyQueue.then(fn).catch(console.warn);

function renderLobby() {
  $('previewVideo').srcObject = camTrack ? new MediaStream([camTrack]) : null;
  $('previewOff').hidden = !!camTrack;
  for (const [id, on, name] of [['preMic', mic && micTrack, 'mic'], ['preCam', camTrack, 'video']]) {
    icon($(id), on ? name : name + '-off');
    $(id).classList.toggle('on', !on);
  }
}
async function listDevices() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  for (const [select, kind, track, key] of [['micSelect', 'audioinput', micTrack, 'lepak_mic'], ['camSelect', 'videoinput', camTrack, 'lepak_cam']]) {
    const found = devices.filter(d => d.kind === kind && d.deviceId);
    $(select).replaceChildren(...found.map((d, i) => new Option(d.label || `${select === 'micSelect' ? 'Microphone' : 'Camera'} ${i + 1}`, d.deviceId)));
    if (!found.length) $(select).add(new Option('Default (allow access to choose)', ''));
    const current = track?.getSettings().deviceId || load(key);
    if (found.some(d => d.deviceId === current)) $(select).value = current;
  }
}
inLobby(async () => {
  [micTrack, camTrack] = await Promise.all([getTrack('audio'), getTrack('video')]);
  mic = !!micTrack; cam = !!camTrack;
  if (!mic || !cam) $('error').textContent = 'Camera or mic unavailable. Check browser permissions; you can still join.';
  renderLobby();
  await listDevices();
});
$('preMic').onclick = () => inLobby(async () => {
  if (!micTrack) { micTrack = await getTrack('audio'); mic = !!micTrack; await listDevices(); }
  else mic = !mic;
  if (micTrack) micTrack.enabled = mic;
  renderLobby();
});
$('preCam').onclick = () => inLobby(async () => {
  if (camTrack) { camTrack.stop(); camTrack = null; } else camTrack = await getTrack('video');
  cam = !!camTrack;
  renderLobby(); await listDevices();
});
$('micSelect').onchange = () => inLobby(async () => {
  save('lepak_mic', $('micSelect').value);
  micTrack?.stop(); micTrack = await getTrack('audio');
  mic = mic && !!micTrack; if (micTrack) micTrack.enabled = mic;
  renderLobby();
});
$('camSelect').onchange = () => inLobby(async () => {
  save('lepak_cam', $('camSelect').value);
  if (camTrack) { camTrack.stop(); camTrack = await getTrack('video'); cam = !!camTrack; }
  renderLobby();
});

async function join(created) {
  myName = $('name').value.trim();
  if (!myName) return;
  save('lepak_name', myName);
  $('primary').disabled = true;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    audioCtx.resume();
    if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
    db = firebase.database();
    if (created) {
      room = [...crypto.getRandomValues(new Uint8Array(6))].map(n => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join('');
      history.pushState({}, '', roomUrl());
    }
    ref = db.ref('rooms/' + room);
    const existing = await ref.child('participants').get();
    if (existing.numChildren() >= 8) throw new Error('This room is full (8 people).');
    if (!existing.exists()) await Promise.all([ref.child('messages').remove(), ref.child('signals').remove()]);

    await lobbyQueue;
    me = ref.child('participants').push().key;

    $('landing').hidden = true; $('call').hidden = false;
    $('previewVideo').srcObject = null;
    $('roomLabel').textContent = room;
    if (!micTrack || !camTrack) $('status').textContent = 'Check mic and camera permissions';
    addTile(me);
    setLocalVideo();
    meter(me, micTrack);
    await announce();
    listen();
    syncUI();
    if (created) showInvite('Room created');
  } catch (err) {
    $('call').hidden = true; $('landing').hidden = false; $('primary').disabled = false;
    $('error').textContent = 'Could not join: ' + err.message;
  }
}

/* ---------- Presence, signaling, chat ---------- */
const state = () => ({ name: myName, mic, cam, deaf, screen: !!screenTrack, watchParty: watch, joinedAt: joinedAt || firebase.database.ServerValue.TIMESTAMP });

async function announce() {
  const mine = ref.child('participants/' + me);
  await mine.onDisconnect().remove();
  await ref.child('signals/' + me).onDisconnect().remove();
  await mine.set(state());
  joinedAt = (await mine.child('joinedAt').get()).val();
}

function listen() {
  ref.child('participants').on('value', snap => {
    people = snap.val() || {};
    Object.keys(peers).filter(id => !people[id]).forEach(closePeer);
    for (const [id, p] of Object.entries(people)) {
      if (id === me || !p.name) continue;
      addTile(id);
      // Only the lexicographically greater ID offers, so offers never collide.
      if (!peers[id]) {
        if (me > id) createPeer(id, true, Date.now());
        else log('waiting for offer from', id);
      }
    }
    // The last person's disconnect wipes the chat.
    const alone = Object.keys(people).length === 1 && people[me];
    const cleanup = ref.child('messages').onDisconnect();
    alone ? cleanup.remove() : cleanup.cancel();
    syncUI();
  });

  let queue = Promise.resolve(); // handle signals strictly in order
  ref.child('signals/' + me).on('child_added', snap => {
    const signal = snap.val();
    snap.ref.remove();
    queue = queue.then(() => onSignal(signal)).catch(console.warn);
  });

  ref.child('messages').orderByChild('time').startAt(joinedAt).on('child_added', snap => {
    const m = snap.val(), el = make('div', 'message', m.text);
    el.prepend(make('b', '', m.name));
    $('messages').append(el);
    $('messages').scrollTop = 1e9;
    if (!$('chat').classList.contains('open') && m.from !== me) { unread++; syncUI(); }
  });

  let dropped = false;
  db.ref('.info/connected').on('value', async s => {
    if (!s.val()) { dropped = true; $('status').textContent = 'Reconnecting…'; return; }
    if (!dropped) return;
    dropped = false;
    Object.keys(peers).forEach(closePeer);
    await announce();
    $('status').textContent = '';
  });
}

const send = (to, cid, data) => {
  log('send', data.sdp?.type || 'candidate', '->', to);
  return ref.child('signals/' + to).push({ from: me, cid, ...data })
    .catch(err => console.error('[lepak] signal write failed', err));
};
const early = {}; // candidates that arrive before their peer connection exists

function createPeer(id, offerer, cid) {
  const pc = new RTCPeerConnection(ICE);
  const peer = peers[id] = { pc, cid, offerer, level: 0, good: 0, bad: 0, pending: early[id + cid] || [], audio: [] };
  delete early[id + cid];
  log('new peer', id, offerer ? '(offerer)' : '(answerer)');
  pc.onicecandidate = e => {
    if (!e.candidate) return log('ICE gathering finished', id);
    log('local candidate type:', e.candidate.type, e.candidate.protocol); // "relay" means TURN works
    send(id, cid, { candidate: e.candidate.toJSON() });
  };
  pc.onicecandidateerror = e => console.warn('[lepak] ICE server error', e.url, e.errorCode, e.errorText);
  pc.oniceconnectionstatechange = () => log('iceConnectionState', id, pc.iceConnectionState);
  pc.onsignalingstatechange = () => log('signalingState', id, pc.signalingState);
  pc.ontrack = e => {
    const i = pc.getTransceivers().indexOf(e.transceiver); // 0 mic, 1 video, 2 screen audio
    const stream = new MediaStream([e.track]);
    log('ontrack', id, e.track.kind, 'slot', i);
    if (i === 1) {
      const video = addTile(id).video;
      const play = () => video.play().catch(err => console.warn('[lepak] video play:', err.name));
      video.srcObject = stream;
      e.track.onunmute = play; // fires when a camera or screen starts later
      play();
      syncUI();
      return;
    }
    const el = Object.assign(new Audio(), { srcObject: stream, autoplay: true, muted: deaf });
    peer.audio.push(el);
    el.play().catch(() => $('status').textContent = 'Tap anywhere to enable sound');
    if (i === 0) meter(id, e.track);
  };
  pc.onconnectionstatechange = () => {
    log('connectionState', id, pc.connectionState);
    if (pc.connectionState === 'failed' && offerer) offer(id, true);
    syncUI();
  };
  if (offerer) {
    [['audio', micTrack], ['video', screenTrack || camTrack], ['audio', screenAudio]]
      .forEach(([kind, track]) => pc.addTransceiver(track || kind, { direction: 'sendrecv' }));
    offer(id);
  }
  return peer;
}

async function offer(id, iceRestart = false) {
  const { pc, cid } = peers[id];
  await pc.setLocalDescription(await pc.createOffer({ iceRestart }));
  send(id, cid, { sdp: pc.localDescription.toJSON() });
  tune(peers[id]);
}

async function onSignal({ from, cid, sdp, candidate }) {
  log('received', sdp?.type || 'candidate', '<-', from);
  let peer = peers[from];
  if (sdp?.type === 'offer' && peer?.cid !== cid) { closePeer(from); peer = createPeer(from, false, cid); }
  if (!peer || peer.cid !== cid) {
    if (candidate) (early[from + cid] ||= []).push(candidate);
    return;
  }
  const pc = peer.pc;
  if (candidate) {
    if (pc.remoteDescription) await addCandidate(pc, candidate);
    else peer.pending.push(candidate);
    return;
  }
  await pc.setRemoteDescription(sdp);
  log('remote description set, flushing', peer.pending.length, 'candidates');
  for (const c of peer.pending.splice(0)) await addCandidate(pc, c);
  if (sdp.type === 'offer') {
    const tracks = [micTrack, screenTrack || camTrack, screenAudio];
    for (const [i, t] of pc.getTransceivers().entries()) {
      t.direction = 'sendrecv';
      await t.sender.replaceTrack(tracks[i] || null);
    }
    await pc.setLocalDescription(await pc.createAnswer());
    send(from, cid, { sdp: pc.localDescription.toJSON() });
  }
  tune(peer);
}

// One bad candidate must not stop the rest of the handshake.
const addCandidate = (pc, c) => pc.addIceCandidate(c).catch(err => console.warn('[lepak] addIceCandidate:', err.message));

function closePeer(id) {
  const peer = peers[id];
  if (peer) { peer.pc.close(); peer.audio.forEach(a => a.srcObject = null); delete peers[id]; }
  if (!people[id]) { document.getElementById('t-' + id)?.remove(); delete meters[id]; if (pinned === id) pinned = null; }
}

/* ---------- Tiles, layout, speaking ---------- */
function addTile(id) {
  let tile = $('t-' + id);
  if (tile) return tile;
  tile = make('div', 'tile');
  tile.id = 't-' + id;
  tile.video = Object.assign(make('video'), { autoplay: true, playsInline: true, muted: true });
  const tools = make('div', 'tools'), pin = make('button'), full = make('button');
  pin.title = 'Pin or unpin'; full.title = 'Fullscreen';
  icon(pin, 'pin'); icon(full, 'maximize');
  pin.onclick = () => { pinned = pinned === id ? null : id; syncUI(); };
  full.onclick = () => tile.requestFullscreen ? (document.fullscreenElement ? document.exitFullscreen() : tile.requestFullscreen()) : tile.video.webkitEnterFullscreen?.();
  tools.append(pin, full);
  tile.video.setAttribute('autoplay', '');
  tile.video.setAttribute('playsinline', '');
  tile.append(tile.video, make('div', 'avatar'), make('span', 'name'), make('span', 'quality'), tools);
  $('grid').append(tile);
  lucide.createIcons();
  return tile;
}

function syncUI() {
  if (!me) return;
  for (const tile of $('grid').children) {
    const id = tile.id.slice(2), mine = id === me;
    const p = mine ? state() : people[id];
    if (!p) continue;
    tile.querySelector('.name').textContent = `${p.name}${mine ? ' (you)' : ''}${p.deaf ? ' · deafened' : p.mic ? '' : ' · muted'}`;
    tile.querySelector('.avatar').textContent = (p.name || '?')[0].toUpperCase();
    tile.classList.toggle('off', !p.cam && !p.screen);
    tile.classList.toggle('screen', !!p.screen);
    tile.classList.toggle('mirror', mine && !p.screen);
  }
  const ids = [...$('grid').children].map(t => t.id.slice(2));
  const sharer = ids.find(id => id === me ? screenTrack : people[id]?.screen);
  const host = ids.find(id => id === me ? watch : people[id]?.watchParty);
  const main = host || pinned || sharer;
  document.body.classList.toggle('cinema', !!host);
  $('live').hidden = !host;
  if (host) $('live').textContent = `LIVE WATCH PARTY · ${host === me ? myName : people[host].name}`;
  ids.forEach(id => $('t-' + id).classList.toggle('main', id === main));
  $('grid').classList.toggle('spotlight', !!main);
  $('grid').style.setProperty('--cols', Math.ceil(Math.sqrt(ids.length)));
  $('grid').style.setProperty('--mcols', ids.length > 2 ? 2 : 1);
  $('grid').style.setProperty('--side', Math.max(ids.length - 1, 1));

  icon($('mic'), mic ? 'mic' : 'mic-off');
  icon($('cam'), cam ? 'video' : 'video-off');
  icon($('deaf'), deaf ? 'headphone-off' : 'headphones');
  icon($('share'), screenTrack && !watch ? 'monitor-off' : 'monitor-up');
  icon($('watch'), watch ? 'square' : 'clapperboard');
  $('watch').classList.toggle('on', watch);
  $('mic').classList.toggle('on', !mic);
  $('cam').classList.toggle('on', !cam);
  $('deaf').classList.toggle('on', deaf);
  $('share').classList.toggle('on', !!screenTrack && !watch);
  $('badge').textContent = unread; $('badge').hidden = !unread;
}

function meter(id, track) {
  if (!track) return;
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 512;
  audioCtx.createMediaStreamSource(new MediaStream([track])).connect(analyser);
  meters[id] = { analyser, data: new Float32Array(512) };
}
setInterval(() => {
  for (const [id, { analyser, data }] of Object.entries(meters)) {
    analyser.getFloatTimeDomainData(data);
    const rms = Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
    const live = id === me ? mic : people[id]?.mic;
    $('t-' + id)?.classList.toggle('speaking', !!live && rms > .035);
  }
}, 120);

/* ---------- Media controls ---------- */
const publish = () => ref.child('participants/' + me).update(state()).then(syncUI);
const replace = (index, track) => Promise.all(Object.values(peers).map(p =>
  p.pc.getTransceivers()[index]?.sender.replaceTrack(track || null).then(() => tune(p))));
function setLocalVideo() {
  const track = screenTrack || camTrack;
  $('t-' + me).video.srcObject = track ? new MediaStream([track]) : null;
}
function setMic(on) { mic = on && !!micTrack; if (micTrack) micTrack.enabled = mic; }
function setDeaf(on) {
  deaf = on;
  Object.values(peers).forEach(p => p.audio.forEach(a => a.muted = on));
}

$('mic').onclick = () => { if (deaf) { setDeaf(false); setMic(true); } else setMic(!mic); publish(); };
$('deaf').onclick = () => {
  if (!deaf) { micBeforeDeaf = mic; setDeaf(true); setMic(false); }
  else { setDeaf(false); setMic(micBeforeDeaf); }
  publish();
};
$('cam').onclick = async () => {
  $('cam').disabled = true;
  if (cam) { camTrack.stop(); camTrack = null; } else camTrack = await getTrack('video');
  cam = !!camTrack;
  if (!screenTrack) await replace(1, camTrack);
  setLocalVideo(); publish();
  $('cam').disabled = false;
};

if (!navigator.mediaDevices?.getDisplayMedia) $('share').hidden = $('watch').hidden = $('audioOpt').hidden = true;
async function capture(movie) {
  if (screenTrack && watch === movie) return stopShare();
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia(movie
      ? { video: { frameRate: { ideal: 30, max: 60 }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: true }
      : { video: { frameRate: { ideal: 30 } }, audio: $('shareAudio').checked });
    screenTrack?.stop(); screenAudio?.stop(); // switching between share and movie
    watch = movie;
    screenTrack = stream.getVideoTracks()[0];
    screenAudio = stream.getAudioTracks()[0] || null;
    screenTrack.contentHint = movie ? 'motion' : 'detail';
    $('status').textContent = movie && !screenAudio ? 'No movie sound: share a tab and turn on tab audio' : '';
    screenTrack.onended = stopShare;
    await replace(1, screenTrack); await replace(2, screenAudio);
    setLocalVideo(); publish();
  } catch (err) { if (err.name !== 'NotAllowedError') $('status').textContent = 'Screen share failed'; }
}
$('share').onclick = () => capture(false);
$('watch').onclick = () => capture(true);
async function stopShare() {
  screenTrack?.stop(); screenAudio?.stop();
  screenTrack = screenAudio = null;
  watch = false;
  $('status').textContent = '';
  await replace(1, camTrack); await replace(2, null);
  setLocalVideo(); publish();
}

/* ---------- Adaptive quality ---------- */
async function tune(peer) {
  const sender = peer.pc.getTransceivers()[1]?.sender, track = sender?.track;
  if (!track) return;
  const { h, br } = LEVELS[peer.level];
  const params = sender.getParameters();
  if (!params.encodings?.length) return; // not negotiated yet
  params.encodings[0].maxBitrate = br;
  params.encodings[0].scaleResolutionDownBy = Math.max(1, (track.getSettings().height || h) / h);
  await sender.setParameters(params).catch(console.warn);
}

setInterval(async () => {
  for (const peer of Object.values(peers)) {
    if (peer.pc.connectionState !== 'connected') continue;
    let loss = 0, rtt = 0, available = Infinity;
    (await peer.pc.getStats()).forEach(s => {
      if (s.type === 'remote-inbound-rtp' && s.kind === 'video') { loss = s.fractionLost || 0; rtt = s.roundTripTime || rtt; }
      if (s.type === 'candidate-pair' && s.nominated) {
        available = s.availableOutgoingBitrate || available;
        rtt = s.currentRoundTripTime || rtt;
      }
    });
    const bad = loss > .06 || rtt > .35 || available < LEVELS[peer.level].br * .5;
    peer.bad = bad ? peer.bad + 1 : 0;
    peer.good = !bad && loss < .02 && rtt < .25 ? peer.good + 1 : 0;
    if (peer.bad >= 2 && peer.level < 2) { peer.level++; peer.bad = 0; }
    if (peer.good >= 3 && peer.level > 0) { peer.level--; peer.good = 0; }
    await tune(peer);
  }
  // Capture only as large as the best connection needs.
  const levels = Object.values(peers).map(p => p.level);
  const h = LEVELS[levels.length ? Math.min(...levels) : 0].h;
  const track = screenTrack || camTrack;
  if (track && track.appliedHeight !== h) {
    track.appliedHeight = h;
    await track.applyConstraints({ width: { ideal: h * 16 / 9 }, height: { ideal: h }, frameRate: { ideal: 30 } }).catch(console.warn);
    Object.values(peers).forEach(tune);
  }
  for (const tile of $('grid').children) {
    const id = tile.id.slice(2), height = Math.min(tile.video.videoWidth, tile.video.videoHeight);
    const link = id === me ? 'connected' : peers[id]?.pc.connectionState || 'connecting';
    tile.querySelector('.quality').textContent = link !== 'connected' ? link : height ? height + 'p' : 'audio';
  }
}, 4000);

/* ---------- Chat, invite, leave ---------- */
function toggleChat(open) { $('chat').classList.toggle('open', open); if (open) { unread = 0; syncUI(); $('msg').focus(); } }
$('chatBtn').onclick = () => toggleChat(!$('chat').classList.contains('open'));
$('closeChat').onclick = () => toggleChat(false);
$('chatForm').onsubmit = e => {
  e.preventDefault();
  const text = $('msg').value.trim();
  if (text) ref.child('messages').push({ from: me, name: myName, text, time: firebase.database.ServerValue.TIMESTAMP });
  $('msg').value = '';
};

function showInvite(title) {
  $('modalTitle').textContent = title;
  $('link').value = roomUrl();
  $('copy').textContent = 'Copy link';
  $('nativeShare').hidden = !navigator.share;
  $('modal').hidden = false;
}
$('invite').onclick = () => showInvite('Invite people');
$('closeModal').onclick = () => $('modal').hidden = true;
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(roomUrl()); $('copy').textContent = 'Copied!'; }
  catch { $('link').select(); $('copy').textContent = 'Press Ctrl+C to copy'; }
};
$('nativeShare').onclick = () => navigator.share({ title: 'Join me on Lepak', url: roomUrl() }).catch(() => {});

$('leave').onclick = async () => {
  ref.off();
  if (Object.keys(people).length <= 1) await ref.remove();
  else await Promise.all([ref.child('participants/' + me).remove(), ref.child('signals/' + me).remove()]);
  [micTrack, camTrack, screenTrack, screenAudio].forEach(t => t?.stop());
  Object.values(peers).forEach(p => p.pc.close());
  location.href = location.pathname;
};

setInterval(() => $('clock').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), 1000);
document.addEventListener('click', () => {
  audioCtx?.resume();
  for (const tile of $('grid').children) if (tile.video.srcObject) tile.video.play().catch(() => {});
  Object.values(peers).forEach(p => p.audio.forEach(a => a.paused && a.play().catch(() => {})));
  if ($('status').textContent.startsWith('Tap')) $('status').textContent = '';
});