"use strict";
// ClassPulse data layer.
// Saves the teacher's workspace (classes, students, marks, activities,
// session reports) in this browser. When the server is configured with a
// Supabase project and the teacher signs in, the same workspace is synced to
// the cloud so it follows them to any device.

(function () {
  const KEY = "classpulse.workspace.v1";
  const listeners = new Set();
  let ws = null;
  let saveTimer = null;
  let cloud = null; // { client, user }
  let cloudState = "off"; // off | signed-out | syncing | synced | error

  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const now = () => new Date().toISOString();

  // ---------- demo data: Grade 9 Advanced math ----------
  function demoWorkspace() {
    const classes = [
      { id: "c91", name: "Grade 9 Advanced Math", section: "9-1", color: "#6c3ce9" },
      { id: "c93", name: "Grade 9 Advanced Math", section: "9-3", color: "#00a6a6" },
      { id: "c95", name: "Grade 9 Advanced Math", section: "9-5", color: "#e21b3c" },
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
            const base = 52 + ((si * 37 + ci * 11 + pi * 7) % 46);
            marks[a.id][s.id] = Math.min(100, base);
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
    return {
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

  // ---------- cloud sync (Supabase, optional) ----------
  const cfg = () => window.CLASSPULSE_CONFIG || {};
  const cloudConfigured = () => !!(cfg().supabaseUrl && cfg().supabaseKey);

  function setCloudState(s) {
    cloudState = s;
    emit();
  }

  async function initCloud() {
    if (!cloudConfigured()) return;
    try {
      const mod = await import("https://esm.sh/@supabase/supabase-js@2");
      const client = mod.createClient(cfg().supabaseUrl, cfg().supabaseKey, {
        auth: { persistSession: true, detectSessionInUrl: true },
      });
      cloud = { client, user: null };
      const { data } = await client.auth.getSession();
      cloud.user = data.session ? data.session.user : null;
      client.auth.onAuthStateChange((_e, session) => {
        const was = cloud.user && cloud.user.id;
        cloud.user = session ? session.user : null;
        if (cloud.user && cloud.user.id !== was) pullCloud();
        if (!cloud.user) setCloudState("signed-out");
      });
      if (cloud.user) await pullCloud();
      else setCloudState("signed-out");
    } catch (e) {
      console.error(e);
      setCloudState("error");
    }
  }

  async function pullCloud() {
    if (!cloud || !cloud.user) return;
    setCloudState("syncing");
    const { data, error } = await cloud.client
      .from("teacher_workspaces")
      .select("data, updated_at")
      .eq("owner_id", cloud.user.id)
      .maybeSingle();
    if (error) return setCloudState("error");
    if (data && data.data && (ws.demo || !ws.updatedAt || new Date(data.updated_at) > new Date(ws.updatedAt))) {
      ws = normalize(data.data);
      persistLocal();
      emit();
      setCloudState("synced");
    } else {
      await pushCloud();
    }
  }

  async function pushCloud() {
    if (!cloud || !cloud.user) return;
    setCloudState("syncing");
    const { error } = await cloud.client
      .from("teacher_workspaces")
      .upsert({ owner_id: cloud.user.id, data: ws, updated_at: ws.updatedAt });
    setCloudState(error ? "error" : "synced");
  }

  async function signInEmail(email) {
    if (!cloud) throw new Error("cloud not configured");
    const { error } = await cloud.client.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: new URL("app.html", location.href).href },
    });
    if (error) throw error;
  }

  async function signInMicrosoft() {
    if (!cloud) throw new Error("cloud not configured");
    const { error } = await cloud.client.auth.signInWithOAuth({
      provider: "azure",
      options: { scopes: "email", redirectTo: new URL("app.html", location.href).href },
    });
    if (error) throw error;
  }

  async function signOut() {
    if (cloud) await cloud.client.auth.signOut();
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
      signInMicrosoft,
      signOut,
      syncNow: pushCloud,
    },
  };
})();
