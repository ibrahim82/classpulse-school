"use strict";
// How the teacher and student pages talk to a live session.
// Two ways, with the same functions:
//  - "server": the ClassPulse Node server (server.js), over fetch + SSE.
//  - "firebase": Firestore, when config.js has a Firebase project. No server
//    is needed, so this works on GitHub Pages. The teacher's browser holds the
//    answer key, scores the answers and writes each student's result; students
//    only ever see the question text and their own result.
// Errors carry .code: notFound | nameTaken | ended | full | tooLate | failed.
(function () {
  const Core = window.CPLiveCore;

  function err(code, message) {
    const e = new Error(message || code);
    e.code = code;
    return e;
  }

  // ---------- server ----------
  const server = {
    mode: "server",

    async create(activity) {
      const r = await fetch("api/live", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ activity }) });
      if (!r.ok) throw err("failed", String(r.status));
      const j = await r.json();
      return { code: j.code, hostToken: j.hostToken };
    },

    watchHost(saved, _activity, onState, onLost) {
      const es = new EventSource("api/live/" + encodeURIComponent(saved.code) + "/host?token=" + encodeURIComponent(saved.hostToken));
      es.onmessage = (ev) => onState(JSON.parse(ev.data));
      es.onerror = async () => {
        try {
          const r = await fetch("api/live/" + encodeURIComponent(saved.code));
          if (r.status === 404) {
            es.close();
            onLost();
          }
        } catch (_) {
          /* network blip: EventSource retries */
        }
      };
      return () => es.close();
    },

    async control(saved, op, extra) {
      await fetch("api/live/" + encodeURIComponent(saved.code) + "/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.assign({ token: saved.hostToken, op }, extra || {})),
      });
    },

    async join(code, name) {
      const r = await fetch("api/live/" + code + "/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 404) throw err("notFound");
      if (r.status === 409 && j.error === "name taken") throw err("nameTaken");
      if (r.status === 409 && j.error === "session ended") throw err("ended");
      if (r.status === 409 && j.error === "session full") throw err("full");
      if (!r.ok) throw err("failed", j.error || "Error");
      return { code, playerId: j.playerId, name: j.name };
    },

    watchPlayer(me, onState, onLost) {
      const es = new EventSource("api/live/" + me.code + "/play?player=" + encodeURIComponent(me.playerId));
      es.onmessage = (ev) => {
        const st = JSON.parse(ev.data);
        onState(st);
        if (st.status === "ended") es.close();
      };
      es.onerror = async () => {
        try {
          const r = await fetch("api/live/" + me.code);
          if (r.status === 404) {
            es.close();
            onLost();
          }
        } catch (_) {
          /* retrying */
        }
      };
      return () => es.close();
    },

    async answer(me, value) {
      const r = await fetch("api/live/" + me.code + "/answer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ player: me.playerId, value }) });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        if (j.error === "not accepting answers" || j.error === "already answered") throw err("tooLate");
        throw err("failed", j.error || "Error");
      }
    },
  };

  // ---------- firebase ----------
  // live/{code}                  session: owner, title, status, current, revealed,
  //                              question (student view), starts.{i} (server time)
  // live/{code}/names/{key}      one per name, so two students can't share one
  // live/{code}/players/{uid}    name, joinedAt
  // live/{code}/answers/{uid_i}  uid, q, value, at (server time); one per question
  // live/{code}/results/{uid}    score, rank, players, correct.{i}; written by the teacher
  const nameKey = (name) => encodeURIComponent(name.toLowerCase()).slice(0, 120);
  const millis = (ts) => (ts && typeof ts.toMillis === "function" ? ts.toMillis() : null);
  const denied = (e) => e && (e.code === "permission-denied" || e.code === "firestore/permission-denied");

  // Rebuilds the in-memory session the shared rules expect from Firestore data.
  function buildSession(code, activity, sess, players, answers) {
    const s = {
      code,
      activity,
      status: sess.status,
      current: sess.current,
      revealed: !!sess.revealed,
      players: new Map(),
    };
    const starts = sess.starts || {};
    for (const [uid, p] of players) s.players.set(uid, { id: uid, name: p.name, key: p.key, score: 0, answers: [] });
    for (const a of answers.values()) {
      const p = s.players.get(a.uid);
      const q = activity.questions[a.q];
      if (!p || !q || p.answers[a.q]) continue;
      const value = Number(a.value);
      const valid = q.type === "mcq" ? Number.isInteger(value) && value >= 0 && value < q.options.length : Number.isFinite(value);
      const correct = valid && Core.isCorrect(q, value);
      const t0 = millis(starts[a.q]);
      const t1 = millis(a.at);
      const elapsed = t0 && t1 ? (t1 - t0) / 1000 : q.seconds;
      p.score += Core.pointsFor(q, correct, elapsed);
      p.answers[a.q] = { value, correct, misconception: correct || !valid ? "" : Core.misconceptionFor(q, value) };
    }
    return s;
  }

  const firebase = {
    mode: "firebase",

    async create(activity) {
      const f = await window.CPFire.ensureUser();
      const { sdk, db, auth } = f;
      const clean = Core.sanitizeActivity(activity);
      if (!clean.questions.length) throw err("failed", "activity has no questions");
      for (let i = 0; i < 20; i++) {
        const code = String(100000 + Math.floor(Math.random() * 900000));
        try {
          await sdk.setDoc(sdk.doc(db, "live", code), {
            owner: auth.currentUser.uid,
            title: clean.title,
            status: "lobby",
            current: -1,
            revealed: false,
            total: clean.questions.length,
            question: null,
            starts: {},
            createdAt: sdk.serverTimestamp(),
          });
          return { code };
        } catch (e) {
          if (!denied(e)) throw e; // code taken by another teacher: try another
        }
      }
      throw err("failed", "no free code");
    },

    watchHost(saved, activity, onState, onLost) {
      const clean = Core.sanitizeActivity(activity || { questions: [] });
      const stops = [];
      let stopped = false;
      let sess = null;
      const players = new Map();
      const answers = new Map();
      const emit = () => {
        if (!sess) return;
        const s = buildSession(saved.code, clean, sess, players, answers);
        saved._session = s;
        onState(Core.hostState(s));
      };
      window.CPFire.ensureUser().then(({ sdk, db }) => {
        if (stopped) return;
        const base = sdk.doc(db, "live", saved.code);
        const fail = () => onLost();
        stops.push(
          sdk.onSnapshot(
            base,
            (snap) => {
              if (!snap.exists()) return onLost();
              sess = snap.data({ serverTimestamps: "estimate" });
              emit();
            },
            fail
          )
        );
        const sync = (map) => (qs) => {
          qs.docChanges().forEach((c) => {
            if (c.type === "removed") map.delete(c.doc.id);
            else map.set(c.doc.id, c.doc.data({ serverTimestamps: "estimate" }));
          });
          emit();
        };
        stops.push(sdk.onSnapshot(sdk.collection(base, "players"), sync(players), fail));
        stops.push(sdk.onSnapshot(sdk.collection(base, "answers"), sync(answers), fail));
      }, onLost);
      saved._activity = clean;
      return () => {
        stopped = true;
        stops.forEach((s) => s());
      };
    },

    async control(saved, op, extra) {
      const { sdk, db } = await window.CPFire.ensureUser();
      const base = sdk.doc(db, "live", saved.code);
      const s = saved._session;
      const activity = saved._activity;
      if (!s || !activity) return;
      const writeResults = (batch) => {
        const board = Core.scoreboard(s);
        for (const p of s.players.values()) {
          const correct = {};
          p.answers.forEach((a, i) => {
            if (a) correct[i] = a.correct;
          });
          batch.set(sdk.doc(base, "results", p.id), {
            score: p.score,
            rank: board.findIndex((r) => r.name === p.name) + 1,
            players: board.length,
            correct,
          });
        }
      };
      const batch = sdk.writeBatch(db);
      if (op === "next") {
        const n = s.current + 1;
        if (n >= activity.questions.length) {
          writeResults(batch);
          batch.update(base, { status: "ended", question: null });
        } else {
          batch.update(base, {
            status: "question",
            current: n,
            revealed: false,
            question: Core.publicQuestion(activity.questions[n], n, activity.questions.length),
            ["starts." + n]: sdk.serverTimestamp(),
          });
        }
      } else if (op === "reveal") {
        if (s.status !== "question") return;
        writeResults(batch);
        batch.update(base, { revealed: true });
      } else if (op === "end") {
        writeResults(batch);
        batch.update(base, { status: "ended", question: null });
      } else if (op === "kick") {
        const p = [...s.players.values()].find((x) => x.name === (extra && extra.name));
        if (!p) return;
        batch.delete(sdk.doc(base, "players", p.id));
        if (p.key) batch.delete(sdk.doc(base, "names", p.key));
      } else return;
      await batch.commit();
    },

    async join(code, name) {
      const f = await window.CPFire.ensureUser();
      const { sdk, db, auth } = f;
      const uid = auth.currentUser.uid;
      const base = sdk.doc(db, "live", code);
      let snap;
      try {
        snap = await sdk.getDoc(base);
      } catch (e) {
        throw err("notFound");
      }
      if (!snap.exists()) throw err("notFound");
      if (snap.data().status === "ended") throw err("ended");
      const clean = Core.cleanText(name, 40);
      const key = nameKey(clean);
      const batch = sdk.writeBatch(db);
      batch.set(sdk.doc(base, "names", key), { uid });
      batch.set(sdk.doc(base, "players", uid), { name: clean, key, joinedAt: sdk.serverTimestamp() });
      try {
        await batch.commit();
      } catch (e) {
        if (!denied(e)) throw err("failed", e.message);
        // Already in this session on this device, or someone else has the name.
        const mine = await sdk.getDoc(sdk.doc(base, "players", uid)).catch(() => null);
        if (mine && mine.exists()) return { code, playerId: uid, name: mine.data().name };
        throw err("nameTaken");
      }
      return { code, playerId: uid, name: clean };
    },

    watchPlayer(me, onState, onLost) {
      const stops = [];
      let stopped = false;
      let sess = null;
      let result = {};
      let inSession = false;
      const answered = new Set();
      const emit = () => {
        if (!sess || !inSession) return;
        const st = {
          code: me.code,
          status: sess.status,
          title: sess.title,
          name: me.name,
          score: result.score || 0,
          question: sess.status === "question" ? sess.question : null,
          answered: answered.has(sess.current),
          revealed: !!sess.revealed,
        };
        const c = result.correct && result.correct[sess.current];
        if (st.revealed && st.answered && typeof c === "boolean") st.correct = c;
        if ((st.revealed || st.status === "ended") && result.rank) {
          st.rank = result.rank;
          st.players = result.players;
        }
        me._question = sess.current;
        onState(st);
      };
      window.CPFire.ensureUser().then(({ sdk, db, auth }) => {
        if (stopped) return;
        const uid = auth.currentUser.uid;
        const base = sdk.doc(db, "live", me.code);
        const fail = () => onLost();
        stops.push(
          sdk.onSnapshot(
            base,
            (snap) => {
              if (!snap.exists()) return onLost();
              sess = snap.data();
              emit();
            },
            fail
          )
        );
        stops.push(
          sdk.onSnapshot(
            sdk.doc(base, "players", uid),
            (snap) => {
              if (!snap.exists()) {
                if (inSession) return onLost(); // removed by the teacher
                return;
              }
              inSession = true;
              emit();
            },
            fail
          )
        );
        stops.push(
          sdk.onSnapshot(
            sdk.doc(base, "results", uid),
            (snap) => {
              result = snap.exists() ? snap.data() : {};
              emit();
            },
            () => {}
          )
        );
        stops.push(
          sdk.onSnapshot(
            sdk.query(sdk.collection(base, "answers"), sdk.where("uid", "==", uid)),
            (qs) => {
              answered.clear();
              qs.forEach((d) => answered.add(d.data().q));
              emit();
            },
            () => {}
          )
        );
      }, onLost);
      return () => {
        stopped = true;
        stops.forEach((s) => s());
      };
    },

    async answer(me, value) {
      const { sdk, db, auth } = await window.CPFire.ensureUser();
      const uid = auth.currentUser.uid;
      const q = me._question;
      const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
      if (!Number.isFinite(n)) throw err("failed", "not a number");
      try {
        await sdk.setDoc(sdk.doc(db, "live", me.code, "answers", uid + "_" + q), { uid, q, value: n, at: sdk.serverTimestamp() });
      } catch (e) {
        if (denied(e)) throw err("tooLate");
        throw err("failed", e.message);
      }
    },
  };

  const useFirebase = () => !!(window.CPFire && window.CPFire.configured());
  window.CPLive = {
    get mode() {
      return useFirebase() ? "firebase" : "server";
    },
    get api() {
      return useFirebase() ? firebase : server;
    },
  };
})();
