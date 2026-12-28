import { initializeApp } from "https://www.gstatic.com/firebasejs/GANTI_VERSI_SDK/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/GANTI_VERSI_SDK/firebase-auth.js";
import {
  getDatabase,
  ref,
  get,
  set,
  update,
  remove,
  onValue,
  onDisconnect,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/GANTI_VERSI_SDK/firebase-database.js";







// firebase-init.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

// Konfigurasi Firebase untuk projek cinecraft anda
const firebaseConfig = {
  apiKey: "API_KEY_ANDA", // Gantikan dengan API Key sebenar anda
  authDomain: "cinecraft-server.firebaseapp.com",
  projectId: "cinecraft-server",
  storageBucket: "cinecraft-server.firebasestorage.app",
  messagingSenderId: "241359373587",
  appId: "APP_ID_ANDA",  // Gantikan dengan App ID sebenar anda
  // MASUKKAN LINK RTDB ANDA DI SINI:
  databaseURL: "https://cinecraft-server-default-rtdb.asia-southeast1.firebasedatabase.app"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Realtime Database dan eksport untuk digunakan di fail lain (cth: game.js)
export const db = getDatabase(app);















const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

const toEmail = name => `${name.toLowerCase()}@cinecraft.nazeemfahman.com`;

window.FB = {
  auth,
  db,
  uid: () => auth.currentUser?.uid || null,

  async register(username, password, gender) {
    const key = username.toLowerCase();
    const cred = await createUserWithEmailAndPassword(auth, toEmail(username), password);
    const uid = cred.user.uid;
    const starterSave = {
      gender, cash: 0, bank: 0, tier: 1, level: 1,
      gear: false, raw: 0, edit: 0, videos: [], staff: {}, cars: {}, payrollLog: []
    };
    await update(ref(db), {
      [`usernames/${key}`]: uid,
      [`players/${uid}/profile`]: { username, gender, createdAt: serverTimestamp() },
      [`players/${uid}/save`]: starterSave
    });
    return { uid, username, save: starterSave };
  },

  async login(username, password) {
    const cred = await signInWithEmailAndPassword(auth, toEmail(username), password);
    const uid = cred.user.uid;
    const [profSnap, saveSnap] = await Promise.all([
      get(ref(db, `players/${uid}/profile`)),
      get(ref(db, `players/${uid}/save`))
    ]);
    return {
      uid,
      username: profSnap.val()?.username || username,
      save: saveSnap.val() || { gender: 'male', cash: 0, bank: 0, tier: 1, level: 1, videos: [] }
    };
  },

  async saveData(data) {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    await set(ref(db, `players/${uid}/save`), data);
  },

  async updateProfileMeta(meta) {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    await update(ref(db, `players/${uid}/profile`), meta);
  },

  async claimPlot(idx, info) {
    const uid = auth.currentUser?.uid;
    if (!uid) return { ok: false };
    const plotRef = ref(db, `plots/${idx}`);
    const res = await runTransaction(plotRef, cur => {
      if (cur && cur.uid !== uid) return; // plot dah diambil player lain
      return { uid, ...info, at: Date.now() };
    });
    if (res.committed && res.snapshot.val()?.uid === uid) {
      onDisconnect(plotRef).remove();
      return { ok: true };
    }
    return { ok: false, owner: res.snapshot.val()?.company || 'Pemain lain' };
  },

  async releasePlot(idx) {
    const uid = auth.currentUser?.uid;
    if (idx == null || !uid) return;
    const snap = await get(ref(db, `plots/${idx}/uid`));
    if (snap.val() === uid) await remove(ref(db, `plots/${idx}`));
  },

  watchPlots(cb) {
    return onValue(ref(db, 'plots'), snap => cb(snap.val() || {}));
  },

  startPresence() {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    onDisconnect(ref(db, `presence/${uid}`)).remove();
  },

  setPresence(state) {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    set(ref(db, `presence/${uid}`), { ...state, t: Date.now() });
  },

  watchPresence(cb) {
    return onValue(ref(db, 'presence'), snap => cb(snap.val() || {}));
  },

  async logout(plotIdx) {
    const uid = auth.currentUser?.uid;
    if (plotIdx != null) await this.releasePlot(plotIdx);
    if (uid) await remove(ref(db, `presence/${uid}`));
    await signOut(auth);
  }
};

window.dispatchEvent(new Event('fb-ready'));

