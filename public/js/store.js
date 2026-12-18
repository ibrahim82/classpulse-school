"use strict";
// ClassPulse data layer.
// Saves the teacher's workspace (classes, students, marks, activities,
// session reports) in this browser. When config.js has a Firebase project
// and the teacher signs in, the same workspace is synced to Firestore so it
// follows them to any device.

(function () {
  const KEY = "classpulse.workspace.v1";
  const listeners = new Set();
  let ws = null;
  let saveTimer = null;
  let cloud = null; // { f: CPFire connection, user }
  let cloudState = "off"; // off | signed-out | syncing | synced | error

  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const now = () => new Date().toISOString();

  // ---------- demo data: Grade 9 Advanced math ----------
  function demoWorkspace() {
    const classes = [
      { id: "c91", name: "Grade 9 Advanced Math", section: "9-1", color: "#6c3ce9", timetable: DEMO_TIMETABLE.c91 },
      { id: "c93", name: "Grade 9 Advanced Math", section: "9-3", color: "#00a6a6", timetable: DEMO_TIMETABLE.c93 },
      { id: "c95", name: "Grade 9 Advanced Math", section: "9-5", color: "#e21b3c", timetable: DEMO_TIMETABLE.c95 },
    ];
    const names = [
      "Ahmed S.", "Omar K.", "Hamad R.", "Khalid M.", "Saif A.", "Rashid N.",
      "Yousef H.", "Ali T.", "Mohammed F.", "Abdulla J.", "Sultan B.", "Hazza Q.",
    ];
    const students = [];
    classes.forEach((c, ci) => {
      names.forEach((n, i) => {
        if ((i + ci) % 4 === 3) return; // vary class sizes a little
        students.push({ id: c.id + "s" + i, classId: c.id, sid: String(7840100 + ci * 100 + i), name: n });
      });
    });
    const assessments = [];
    const marks = {};
    const plan = [
      ["Quiz 1 (SBQ)", "quiz"],
      ["Continuous assessment", "ca"],
      ["Project", "project"],
      ["Quiz 2 (SBQ)", "quiz"],
    ];
    classes.forEach((c, ci) => {
      plan.forEach(([name, category], pi) => {
        const a = { id: uid(), classId: c.id, term: 2, name, category, max: 100 };
        assessments.push(a);
        marks[a.id] = {};
        students
          .filter((s) => s.classId === c.id)
          .forEach((s, si) => {
            if (pi === 3 && si % 3 === 0) return; // Quiz 2 not marked for everyone yet
            let base = 62 + ((si * 37 + ci * 5) % 32) + ((pi * 7 + si * 3) % 9) - 4;
            if (c.id === "c95") base -= pi * 4; // 9-5 slips a little each assessment
            if (s.name === "Hazza Q." && c.id === "c95") base = 48 + pi * 2;
            if (s.name === "Rashid N." && c.id === "c93" && pi === 3) base = 44; // a sudden drop on Quiz 2
            marks[a.id][s.id] = Math.max(0, Math.min(100, base));
          });
      });
    });
    const activities = [
      {
        id: uid(),
        title: "Two-step equations check",
        phase: "check",
        updatedAt: now(),
        questions: [
          {
            type: "mcq",
            text: "Solve 3x + 5 = 20",
            seconds: 30,
            options: [
              { text: "x = 5", correct: true, misconception: "" },
              { text: "x = 15", correct: false, misconception: "Forgot to divide after subtracting" },
              { text: "x = 25/3", correct: false, misconception: "Added 5 instead of subtracting" },
              { text: "x = 3", correct: false, misconception: "Guessed / divided first" },
            ],
          },
          {
            type: "mcq",
            text: "Solve 2x − 7 = 9",
            seconds: 30,
            options: [
              { text: "x = 1", correct: false, misconception: "Sign error moving terms" },
              { text: "x = 8", correct: true, misconception: "" },
              { text: "x = 16", correct: false, misconception: "Forgot to divide after subtracting" },
              { text: "x = 2", correct: false, misconception: "Guessed / divided first" },
            ],
          },
          {
            type: "numeric",
            text: "Solve 5x + 4 = 29. Type the value of x.",
            seconds: 45,
            answer: 5,
            tolerance: 0,
            misconceptions: [
              { value: 25, label: "Forgot to divide after subtracting" },
              { value: 6.6, label: "Added 4 instead of subtracting" },
            ],
          },
        ],
      },
      {
        id: uid(),
        title: "Exit ticket: slope from two points",
        phase: "exit",
        updatedAt: now(),
        questions: [
          {
            type: "mcq",
            text: "Slope of the line through (1, 2) and (3, 8)?",
            seconds: 40,
            options: [
              { text: "3", correct: true, misconception: "" },
              { text: "1/3", correct: false, misconception: "Run over rise (x and y swapped)" },
              { text: "6", correct: false, misconception: "Used only the change in y" },
              { text: "−3", correct: false, misconception: "Subtracted in different orders" },
            ],
          },
        ],
      },
    ];
    const out = {
      version: 1,
      demo: true,
      updatedAt: now(),
      settings: { lang: "en", currentTerm: 2, passMark: 60 },
      classes,
      students,
      assessments,
      marks,
      activities,
      reports: [],
    };
    refreshDemoSessions(out);
    return out;
  }

  // Demo timetable: four Grade 9 lessons a week per section (day 1 = Monday).
  const DEMO_TIMETABLE = {
    c91: [{ day: 1, period: 1 }, { day: 2, period: 3 }, { day: 3, period: 2 }, { day: 4, period: 4 }],
    c93: [{ day: 1, period: 3 }, { day: 2, period: 5 }, { day: 4, period: 2 }, { day: 5, period: 1 }],
    c95: [{ day: 1, period: 7 }, { day: 2, period: 8 }, { day: 3, period: 7 }, { day: 4, period: 8 }],
  };

  // Fictional live-session history for the demo: four weeks of sessions at
  // each section's timetabled lessons, ending today. Rebuilt when it gets
  // old, so the dashboard's "this week" always has something to show.
  function refreshDemoSessions(w) {
    const today = new Date();
    if (w.demoSessionsAt && today - new Date(w.demoSessionsAt) < 3 * 24 * 3600 * 1000 && w.reports.some((r) => r.demo)) return false;
    const act = w.activities[0];
    if (!act) return false;
    w.classes.forEach((c) => {
      if (DEMO_TIMETABLE[c.id] && !Array.isArray(c.timetable)) c.timetable = DEMO_TIMETABLE[c.id];
    });
    const periods = (w.settings.periods && w.settings.periods.length ? w.settings.periods : (window.CPInsights && window.CPInsights.DEFAULT_PERIODS) || ["07:30", "08:20", "09:10", "10:20", "11:10", "12:00", "12:50", "13:40"]);
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const labels = act.questions.map((q) => (q.type === "mcq" ? q.options.filter((o) => !o.correct).map((o) => o.misconception) : q.misconceptions.map((m) => m.label)));
    const made = [];
    for (let back = 27; back >= 0; back--) {
      const d = new Date(today);
      d.setDate(today.getDate() - back);
      const dow = d.getDay();
      w.classes.forEach((c) => {
        (DEMO_TIMETABLE[c.id] || []).forEach((slot, li) => {
          if (slot.day !== dow || (li + Math.floor(back / 7)) % 2 === 1) return; // two sessions a week per section
          const [hh, mm] = periods[slot.period - 1].split(":").map(Number);
          d.setHours(hh, mm + 20, 0, 0);
          if (d > today) return;
          const weeksAgo = Math.floor(back / 7);
          const roster = w.students.filter((s) => s.classId === c.id);
          const results = [];
          const groups = new Map();
          roster.forEach((s, si) => {
            if (s.name === "Ali T." && c.id === "c93" && back < 7) return; // missed this week's sessions
            if (rnd() < 0.06) return; // the odd absence
            let p = 0.7 + ((si * 13) % 26) / 100 + (rnd() - 0.5) * 0.16;
            if (slot.period >= 7) p -= 0.13; // last periods of the day
            if (c.id === "c95") p -= (3 - weeksAgo) * 0.035; // 9-5 slipping week by week
            const target = (s.name === "Omar K." && c.id === "c91") || (s.name === "Hazza Q." && c.id === "c95");
            if (target && back < 7) p = 0.25;
            const total = act.questions.length;
            const correct = Math.max(0, Math.min(total, Math.round(p * total)));
            results.push({ name: s.name, score: correct * 700, correct, total });
            for (let qi = correct; qi < total; qi++) {
              const opts = labels[qi] || [];
              const label = target ? "Forgot to divide after subtracting" : opts[Math.floor(rnd() * opts.length)] || "Unlabelled error";
              if (!groups.has(label)) groups.set(label, { label, students: new Set(), questions: new Set() });
              groups.get(label).students.add(s.name);
              groups.get(label).questions.add(qi + 1);
            }
          });
          results.sort((a, b) => b.score - a.score);
          made.push({
            id: uid(),
            demo: true,
            code: String(100000 + Math.floor(rnd() * 899999)),
            title: act.title,
            activityId: act.id,
            classId: c.id,
            startedAt: new Date(d.getTime() - 12 * 60000).toISOString(),
            date: d.toISOString(),
            report: {
              players: results.length,
              perQuestion: act.questions.map((q, qi) => ({ text: q.text, answered: results.length, correct: results.filter((r) => r.correct > qi).length })),
              groups: [...groups.values()].map((g) => ({ label: g.label, students: [...g.students].sort(), questions: [...g.questions] })).sort((a, b) => b.students.length - a.students.length),
              results,
            },
          });
        });
      });
    }
    w.reports = made.reverse().concat(w.reports.filter((r) => !r.demo)).slice(0, 100);
    w.demoSessionsAt = today.toISOString();
    return true;
  }

  function emptyWorkspace() {
    return {
      version: 1,
      demo: false,
      updatedAt: now(),
      settings: { lang: "en", currentTerm: 1, passMark: 60 },
      classes: [],
      students: [],
      assessments: [],
      marks: {},
      activities: [],
      reports: [],
    };
  }

  function normalize(w) {
    const base = emptyWorkspace();
    if (!w || typeof w !== "object") return demoWorkspace();
    const out = Object.assign(base, w);
    out.settings = Object.assign(emptyWorkspace().settings, w.settings || {});
    ["classes", "students", "assessments", "activities", "reports"].forEach((k) => {
      if (!Array.isArray(out[k])) out[k] = [];
    });
    if (!out.marks || typeof out.marks !== "object") out.marks = {};
    if (out.demo) refreshDemoSessions(out);
    return out;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      ws = raw ? normalize(JSON.parse(raw)) : demoWorkspace();
    } catch (_) {
      ws = demoWorkspace();
    }
    return ws;
  }

  function persistLocal() {
    try {
      localStorage.setItem(KEY, JSON.stringify(ws));
    } catch (_) {
      /* storage full or blocked */
    }
  }

  function emit() {
    listeners.forEach((fn) => {
      try {
        fn(ws);
      } catch (e) {
        console.error(e);
      }
    });
  }

  // Every change goes through update(), which saves locally at once and to
  // the cloud a moment later.
  function update(fn) {
    fn(ws);
    ws.updatedAt = now();
    persistLocal();
    emit();
    if (cloud && cloud.user) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(pushCloud, 1200);
    }
  }

  // ---------- cloud sync (Firebase, optional) ----------
  // Each signed-in teacher has one Firestore document, workspaces/{uid},
  // holding the whole workspace as JSON. Anonymous accounts (used for live
  // sessions) never sync.
  const cfg = () => window.CLASSPULSE_CONFIG || {};
  const cloudConfigured = () => !!(window.CPFire && window.CPFire.configured());
  const MAX_CLOUD_BYTES = 900 * 1024; // Firestore allows 1 MiB per document
  const appUrl = () => new URL("app.html", location.href).href;

  function setCloudState(s) {
    cloudState = s;
    emit();
  }

  const teacherOf = (u) => (u && !u.isAnonymous ? u : null);

  async function initCloud() {
    if (!cloudConfigured()) return;
    try {
      const f = await window.CPFire.load();
      cloud = { f, user: teacherOf(f.auth.currentUser) };
      // Finish an email-link sign-in when the teacher comes back from the email.
      if (f.sdk.isSignInWithEmailLink(f.auth, location.href)) {
        let email = localStorage.getItem("cp.signin.email");
        if (!email) email = window.prompt("Confirm your email address") || "";
        if (email) {
          await f.sdk.signInWithEmailLink(f.auth, email, location.href);
          localStorage.removeItem("cp.signin.email");
        }
        history.replaceState(null, "", location.pathname);
      }
      f.sdk.onAuthStateChanged(f.auth, (u) => {
        const was = cloud.user && cloud.user.uid;
        cloud.user = teacherOf(u);
        if (cloud.user && cloud.user.uid !== was) pullCloud();
        if (!cloud.user) setCloudState("signed-out");
      });
      if (cloud.user) await pullCloud();
      else setCloudState("signed-out");
    } catch (e) {
      console.error(e);
      setCloudState("error");
    }
  }

  const wsDoc = () => cloud.f.sdk.doc(cloud.f.db, "workspaces", cloud.user.uid);

  async function pullCloud() {
    if (!cloud || !cloud.user) return;
    setCloudState("syncing");
    try {
      const snap = await cloud.f.sdk.getDoc(wsDoc());
      const row = snap.exists() ? snap.data() : null;
      if (row && row.json && (ws.demo || !ws.updatedAt || new Date(row.updatedAt) > new Date(ws.updatedAt))) {
        ws = normalize(JSON.parse(row.json));
        persistLocal();
        emit();
        setCloudState("synced");
      } else {
        await pushCloud();
      }
    } catch (e) {
      console.error(e);
      setCloudState("error");
    }
  }

  async function pushCloud() {
    if (!cloud || !cloud.user) return;
    const json = JSON.stringify(ws);
    if (json.length > MAX_CLOUD_BYTES) return setCloudState("error");
    setCloudState("syncing");
    try {
      await cloud.f.sdk.setDoc(wsDoc(), { json, updatedAt: ws.updatedAt || now() });
      setCloudState("synced");
    } catch (e) {
      console.error(e);
      setCloudState("error");
    }
  }

  async function signInEmail(email) {
    if (!cloud) throw new Error("cloud not configured");
    await cloud.f.sdk.sendSignInLinkToEmail(cloud.f.auth, email, { url: appUrl(), handleCodeInApp: true });
    localStorage.setItem("cp.signin.email", email);
  }

  async function signInGoogle() {
    if (!cloud) throw new Error("cloud not configured");
    await cloud.f.sdk.signInWithPopup(cloud.f.auth, new cloud.f.sdk.GoogleAuthProvider());
  }

  // Needs a Microsoft app registration (school IT) added in Firebase first.
  async function signInMicrosoft() {
    if (!cloud) throw new Error("cloud not configured");
    await cloud.f.sdk.signInWithPopup(cloud.f.auth, new cloud.f.sdk.OAuthProvider("microsoft.com"));
  }

  async function signOut() {
    if (cloud) await cloud.f.sdk.signOut(cloud.f.auth);
  }

  // ---------- queries ----------
  const get = () => ws;
  const classById = (id) => ws.classes.find((c) => c.id === id);
  const studentsOf = (classId) =>
    ws.students.filter((s) => s.classId === classId).sort((a, b) => a.name.localeCompare(b.name));
  const assessmentsOf = (classId, term) =>
    ws.assessments.filter((a) => a.classId === classId && Number(a.term) === Number(term));
  const mark = (aid, sid) => (ws.marks[aid] ? ws.marks[aid][sid] : undefined);

  // Average of the marks a student has in a term, each scaled to 100.
  function termAverage(classId, term, sid) {
    const vals = assessmentsOf(classId, term)
      .map((a) => {
        const m = mark(a.id, sid);
        return m === undefined || m === "" ? null : (Number(m) / (Number(a.max) || 100)) * 100;
      })
      .filter((v) => v !== null && Number.isFinite(v));
    if (!vals.length) return null;
    return vals.reduce((x, y) => x + y, 0) / vals.length;
  }

  // CSV with one row per student, in student-ID order, for entering marks
  // into the school gradebook (Al Manhal). Excel-friendly: UTF-8 BOM.
  function marksCsv(classId, term, assessmentIds) {
    const c = classById(classId);
    const list = assessmentsOf(classId, term).filter((a) => !assessmentIds || assessmentIds.includes(a.id));
    const esc = (v) => {
      const s = v === undefined || v === null ? "" : String(v);
      const safe = /^[=+\-@]/.test(s) ? "'" + s : s; // stop spreadsheet formulas
      return /[",\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
    };
    const header = ["Student ID", "Student name", "Class", "Term"].concat(list.map((a) => a.name + " (/" + (a.max || 100) + ")"));
    const rows = ws.students
      .filter((s) => s.classId === classId)
      .sort((a, b) => String(a.sid).localeCompare(String(b.sid), undefined, { numeric: true }))
      .map((s) => [s.sid, s.name, c ? c.section || c.name : "", "Term " + term].concat(list.map((a) => mark(a.id, s.id))));
    return "﻿" + [header].concat(rows).map((r) => r.map(esc).join(",")).join("\r\n");
  }

  window.CPStore = {
    uid,
    load,
    get,
    update,
    onChange: (fn) => listeners.add(fn),
    classById,
    studentsOf,
    assessmentsOf,
    mark,
    termAverage,
    marksCsv,
    demoWorkspace,
    emptyWorkspace,
    normalize,
    reset(kind) {
      ws = kind === "empty" ? emptyWorkspace() : demoWorkspace();
      ws.updatedAt = now();
      persistLocal();
      emit();
      if (cloud && cloud.user) pushCloud();
    },
    replace(w) {
      ws = normalize(w);
      ws.updatedAt = now();
      persistLocal();
      emit();
      if (cloud && cloud.user) pushCloud();
    },
    cloud: {
      init: initCloud,
      configured: cloudConfigured,
      microsoftEnabled: () => !!cfg().microsoftLogin,
      state: () => cloudState,
      user: () => (cloud && cloud.user ? cloud.user : null),
      signInEmail,
      signInGoogle,
      signInMicrosoft,
      signOut,
      syncNow: pushCloud,
    },
  };
})();
