// Patrols public posts and replies; removes blocked text and bans after 3 strikes.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { initializeApp, cert } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";

// Reuse Bawangers' own word filter sitting right next to this script.
const html = readFileSync(new URL("index.html", import.meta.url), "utf8");
const source = html.split("//SAFETY-START")[1].split("//SAFETY-END")[0];
const unsafe = new Function(source + "; return unsafe;")();

const app = initializeApp({
  credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),
  databaseURL: process.env.FIREBASE_DB_URL,
});
const db = getDatabase(app);
const read = async (path) => (await db.ref(path).get()).val() || {};
const admin = (await db.ref("system/adminUid").get()).val();
const actions = [];

async function punish(path, item) {
  await db.ref(path).remove();
  await db.ref("securityLogs").push({ uid: item.uid, path, ts: Date.now() });
  const strikes = (await db.ref(`strikes/${item.uid}`).transaction((n) => (n || 0) + 1)).snapshot.val();
  if (strikes >= 3 && item.uid !== admin) {
    await db.ref(`bannedUids/${item.uid}`).set({ ts: Date.now(), by: "sentinel", reason: "Clause 2: three strikes" });
  }
  actions.push(`Removed ${path} (user ${item.uid}, strike ${strikes})`);
}

for (const [id, post] of Object.entries(await read("posts"))) {
  if (unsafe(post.text)) await punish(`posts/${id}`, post);
}
for (const [postId, replies] of Object.entries(await read("comments"))) {
  for (const [id, reply] of Object.entries(replies)) {
    if (unsafe(reply.text)) await punish(`comments/${postId}/${id}`, reply);
  }
}

const sha = (s) => createHash("sha256").update(s).digest("hex");
const canon = (e) => {
  let [n, d] = e.trim().toLowerCase().split("@");
  if (d === "gmail.com" || d === "googlemail.com") {
    n = n.split("+")[0].replace(/\./g, "");
    d = "gmail.com";
  }
  return `${n}@${d}`;
};
const signals = await read("signals");
const users = await read("users");
const banned = await read("bannedUids");
const registry = {};
for (const node of ["bannedEmails", "bannedUsernames", "bannedIps", "bannedDevices"]) registry[node] = await read(node);
const mine = signals[admin] || {};

for (const uid of Object.keys(users)) {
  if (uid === admin || banned[uid]?.full) continue;
  const account = await getAuth(app).getUser(uid).catch(() => null);
  const s = signals[uid] || {};
  const keys = {
    bannedEmails: account?.email ? sha(canon(account.email)) : null,
    bannedUsernames: users[uid].username || null,
    bannedIps: s.ip && s.ip !== mine.ip ? sha(s.ip) : null,
    bannedDevices: s.deviceHash !== mine.deviceHash ? s.deviceHash || null : null,
  };
  const evaded = Object.entries(keys).some(([node, key]) => key && registry[node][key]);
  if (!banned[uid] && !evaded) continue;

  const ts = Date.now();
  const reason = banned[uid]?.reason || "Ban evasion";
  const update = {
    [`bannedUids/${uid}`]: { ts, by: "sentinel", reason, full: true },
    [`adminSecurity/banAudit/${uid}`]: {
      uid, reason, ts,
      username: keys.bannedUsernames,
      emailHash: keys.bannedEmails,
      ip: keys.bannedIps ? s.ip : null,
      ipHash: keys.bannedIps,
      deviceHash: keys.bannedDevices,
    },
  };
  for (const [node, key] of Object.entries(keys)) if (key) update[`${node}/${key}`] = { uid, ts };
  await db.ref().update(update);
  actions.push(`Banned ${keys.bannedUsernames || uid}: ${reason}. IP for Cloudflare: ${keys.bannedIps ? s.ip : "none"}`);
}

if (actions.length && process.env.WEBHOOK_URL) {
  await fetch(process.env.WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: actions.join("\n").slice(0, 1900) }),
  });
}
console.log(`Sweep done: ${actions.length} action(s).`);
process.exit(0);