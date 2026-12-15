"use strict";
// Firebase mode, end to end, against the local Firebase emulators:
//   npm run test:firebase
// Loads the real browser scripts (fire.js, live-core.js, live-client.js,
// store.js) in separate sandboxes, one per person, with the Node build of the
// Firebase SDK. Checks cloud sync, a whole live session, and that the
// security rules keep students away from what isn't theirs.
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const app = require("firebase/app");
const auth = require("firebase/auth");
const fsdk = require("firebase/firestore");

const ROOT = path.join(__dirname, "..");
const PROJECT = process.env.GCLOUD_PROJECT || "demo-classpulse";
const [fsHost, fsPort] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
const AUTH = "http://" + (process.env.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099");
const sdkBase = { ...app, ...auth, ...fsdk };
let n = 0;

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

// A browser-like sandbox for one person.
function person(files) {
  const name = "p" + ++n;
  const sdk = { ...sdkBase, initializeApp: (c) => app.initializeApp(c, name) };
  const win = {
    console,
    setTimeout,
    clearTimeout,
    URL,
    JSON,
    Math,
    Date,
    Promise,
    Map,
    Set,
    Error,
    localStorage: memStorage(),
    sessionStorage: memStorage(),
    location: { href: "http://localhost/app.html", pathname: "/app.html", protocol: "http:" },
    history: { replaceState() {} },
    document: { baseURI: "http://localhost/" },
    __cpFirebaseSdk: sdk,
    CLASSPULSE_CONFIG: {
      firebase: { apiKey: "demo-key", authDomain: "localhost", projectId: PROJECT, appId: "1:1:web:1" },
      firebaseEmulator: { auth: AUTH, firestoreHost: fsHost, firestorePort: Number(fsPort) },
    },
  };
  win.window = win;
  // Runs in this realm (not vm) so objects the scripts build are plain objects
  // to the Firebase SDK; `with` points the scripts' globals at this sandbox.
  for (const f of files) {
    const code = fs.readFileSync(path.join(ROOT, "public/js", f), "utf8");
    new Function("window", "with (window) {\n" + code + "\n}\n//# sourceURL=" + f)(win);
  }
  win.sdk = sdk;
  return win;
}

const until = async (fn, what, ms = 8000) => {
  const t0 = Date.now();
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error("timed out waiting for " + what);
    await new Promise((r) => setTimeout(r, 50));
  }
};

const rejects = async (p, what) => {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error("expected refusal: " + what);
};

async function main() {
  const LIVE = ["fire.js", "live-core.js", "live-client.js"];

  // ---------- teacher: sign in and sync ----------
  const T = person([...LIVE, "store.js"]);
  T.CPStore.load();
  await T.CPStore.cloud.init();
  assert.strictEqual(T.CPStore.cloud.state(), "signed-out");
  const tf = await T.CPFire.load();
  await T.sdk.createUserWithEmailAndPassword(tf.auth, "teacher@example.com", "secret-pass-1");
  await until(() => T.CPStore.cloud.state() === "synced", "first sync");
  T.CPStore.update((w) => (w.settings.passMark = 55));
  await until(() => T.CPStore.cloud.state() === "synced", "sync after change");
  await new Promise((r) => setTimeout(r, 1500)); // debounced push
  await until(() => T.CPStore.cloud.state() === "synced", "debounced sync");

  // Same teacher on a second device gets the workspace.
  const T2 = person([...LIVE, "store.js"]);
  T2.CPStore.load();
  await T2.CPStore.cloud.init();
  const t2f = await T2.CPFire.load();
  await T2.sdk.signInWithEmailAndPassword(t2f.auth, "teacher@example.com", "secret-pass-1");
  await until(() => T2.CPStore.get().settings.passMark === 55, "workspace on second device");
  console.log("ok  cloud sync across devices");

  // ---------- live session ----------
  const activity = T.CPStore.get().activities[0];
  assert(activity && activity.questions.length >= 2, "demo activity");
  const live = T.CPLive.api;
  assert.strictEqual(T.CPLive.mode, "firebase");
  const saved = await live.create(activity);
  assert(/^\d{6}$/.test(saved.code));
  let host = null;
  live.watchHost(saved, activity, (s) => (host = s), () => assert.fail("host lost"));
  await until(() => host && host.status === "lobby", "lobby");

  const A = person(LIVE);
  const B = person(LIVE);
  const meA = await A.CPLive.api.join(saved.code, "Mariam");
  const meB = await B.CPLive.api.join(saved.code, "Omar");
  const e1 = await rejects(person(LIVE).CPLive.api.join(saved.code, "mariam"), "duplicate name");
  assert.strictEqual(e1.code, "nameTaken");
  const e2 = await rejects(person(LIVE).CPLive.api.join("000000", "X"), "unknown code");
  assert.strictEqual(e2.code, "notFound");
  let stA = null;
  let stB = null;
  A.CPLive.api.watchPlayer(meA, (s) => (stA = s), () => assert.fail("A lost"));
  B.CPLive.api.watchPlayer(meB, (s) => (stB = s), () => assert.fail("B lost"));
  await until(() => host.players.length === 2, "two players");
  console.log("ok  join, duplicate name refused, unknown code refused");

  // Question 1
  await live.control(saved, "next");
  await until(() => stA && stA.question && stA.question.index === 0 && stB && stB.question, "question 1");
  assert(!("answer" in stA.question) && !JSON.stringify(stA).includes("correct\":true"), "no answer key for students");
  const q0 = activity.questions[0];
  const right0 = q0.type === "mcq" ? q0.options.findIndex((o) => o.correct) : q0.answer;
  const wrong0 = q0.type === "mcq" ? q0.options.findIndex((o) => !o.correct) : q0.answer + 99;
  await A.CPLive.api.answer(meA, right0);
  await B.CPLive.api.answer(meB, wrong0);
  const e3 = await rejects(A.CPLive.api.answer(meA, wrong0), "second answer");
  assert.strictEqual(e3.code, "tooLate");
  await until(() => host.stats && host.stats.answered === 2, "two answers");
  assert.strictEqual(host.stats.correct, 1);
  await until(() => stA.answered && stB.answered, "students see answered");
  await live.control(saved, "reveal");
  await until(() => stA.revealed && stA.correct === true && stB.correct === false && stA.rank === 1, "reveal results");
  assert(stA.score >= 500 && stA.score <= 1000, "speed points " + stA.score);
  assert.strictEqual(stB.score, 0);
  const late = await rejects(B.CPLive.api.answer(meB, right0), "answer after reveal");
  assert.strictEqual(late.code, "tooLate");
  console.log("ok  question, scoring, reveal, late answers refused");

  // ---------- rules: what students must not do ----------
  const bf = await B.CPFire.ensureUser();
  const base = B.sdk.doc(bf.db, "live", saved.code);
  const aUid = meA.playerId;
  await rejects(B.sdk.getDoc(B.sdk.doc(base, "answers", aUid + "_0")), "read someone else's answer");
  await rejects(B.sdk.getDoc(B.sdk.doc(base, "results", aUid)), "read someone else's result");
  await rejects(B.sdk.getDoc(B.sdk.doc(base, "players", aUid)), "read someone else's player record");
  await rejects(B.sdk.setDoc(B.sdk.doc(base, "results", meB.playerId), { score: 9999 }), "write own score");
  await rejects(B.sdk.updateDoc(base, { status: "ended" }), "change the session");
  await rejects(B.sdk.getDoc(B.sdk.doc(bf.db, "workspaces", T.CPStore.cloud.user().uid)), "read the teacher's workspace");
  await rejects(B.sdk.setDoc(B.sdk.doc(bf.db, "workspaces", meB.playerId), { json: "{}", updatedAt: "x" }), "anonymous workspace");
  await rejects(B.sdk.getDocs ? B.sdk.getDocs(B.sdk.collection(bf.db, "live")) : Promise.reject(new Error("n/a")), "list sessions");
  console.log("ok  rules keep students to their own data");

  // Question 2, then end.
  await live.control(saved, "next");
  await until(() => stA.question && stA.question.index === 1 && !stA.revealed, "question 2");
  const q1 = activity.questions[1];
  const wrong1 = q1.type === "mcq" ? q1.options.findIndex((o) => !o.correct) : q1.answer + 99;
  await A.CPLive.api.answer(meA, wrong1);
  await until(() => host.stats && host.stats.answered === 1, "one answer to q2");

  // Kick Omar.
  let bLost = false;
  const C = person(LIVE);
  const meC = await C.CPLive.api.join(saved.code, "Kicked Kid");
  C.CPLive.api.watchPlayer(meC, () => {}, () => (bLost = true));
  await until(() => host.players.length === 3, "third player");
  await live.control(saved, "kick", { name: "Kicked Kid" });
  await until(() => bLost && host.players.length === 2, "kicked player removed");
  console.log("ok  kick");

  await live.control(saved, "end");
  await until(() => host.status === "ended" && host.report && stA.status === "ended" && stA.rank, "ended");
  assert.strictEqual(host.report.players, 2);
  assert(host.report.groups.length >= 1, "misconception groups");
  const lastJoin = await rejects(person(LIVE).CPLive.api.join(saved.code, "Late"), "join after end");
  assert.strictEqual(lastJoin.code, "ended");
  console.log("ok  end, report with " + host.report.groups.length + " misconception group(s)");

  console.log("firebase test passed");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
