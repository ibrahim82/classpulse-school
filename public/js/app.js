"use strict";
// ClassPulse School teacher app.
(function () {
  const S = window.CPStore;
  const $ = (sel, el) => (el || document).querySelector(sel);
  const esc = window.cpEsc;
  const ui = {
    tab: sessionStorage.getItem("cp.tab") || "classes",
    classId: null,
    term: null,
    editing: null, // activity draft being edited
    live: null, // { code, hostToken, state, es }
    serverOk: null, // false on static hosting (e.g. GitHub Pages): no live sessions
  };
  const lang = () => S.get().settings.lang || "en";
  const t = (k, v) => window.cpT(lang(), k, v);

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2200);
  }

  function download(name, text, type) {
    const blob = new Blob([text], { type: type || "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
  }

  function ensureClass() {
    const w = S.get();
    if (!w.classes.find((c) => c.id === ui.classId)) ui.classId = w.classes[0] ? w.classes[0].id : null;
    if (!ui.term) ui.term = w.settings.currentTerm || 1;
  }

  function classLabel(c) {
    return c ? (c.section ? c.section + " · " : "") + c.name : "";
  }

  function classSelect() {
    return (
      '<select data-change="pickClass">' +
      S.get()
        .classes.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === ui.classId ? " selected" : "") + ">" + esc(classLabel(c)) + "</option>")
        .join("") +
      "</select>"
    );
  }

  // ---------- shell ----------
  const TABS = ["classes", "grades", "activities", "live", "reports", "settings"];
  const TAB_KEYS = { classes: "tabClasses", grades: "tabGrades", activities: "tabActivities", live: "tabLive", reports: "tabReports", settings: "tabSettings" };

  function renderShell() {
    const w = S.get();
    document.documentElement.lang = lang();
    document.documentElement.dir = lang() === "ar" ? "rtl" : "ltr";
    $("#langBtn").textContent = t("langBtn");
    $("#tabs").innerHTML = TABS.map((k) => '<button data-action="tab" data-tab="' + k + '" class="' + (ui.tab === k ? "on" : "") + '">' + t(TAB_KEYS[k]) + "</button>").join("");
    const b = $("#demoBanner");
    b.classList.toggle("hidden", !w.demo);
    b.innerHTML = '<span class="chip">Demo</span> ' + esc(t("demoBanner"));
    const st = S.cloud.state();
    const map = {
      off: ["", t("savedLocal")],
      "signed-out": ["", t("savedLocal")],
      syncing: ["on", t("cloudSyncing")],
      synced: ["on", t("cloudSynced")],
      error: ["err", t("cloudError")],
    };
    const [dot, label] = map[st] || map.off;
    $("#syncState").innerHTML = '<span class="status-dot ' + dot + '"></span>' + esc(label);
  }

  function render() {
    ensureClass();
    renderShell();
    const v = $("#view");
    const fn = { classes: viewClasses, grades: viewGrades, activities: viewActivities, live: viewLive, reports: viewReports, settings: viewSettings }[ui.tab] || viewClasses;
    v.innerHTML = fn();
  }

  // ---------- classes ----------
  function viewClasses() {
    const w = S.get();
    const cards = w.classes
      .map((c) => {
        const n = w.students.filter((s) => s.classId === c.id).length;
        return (
          '<div class="card" style="cursor:pointer" data-action="openClass" data-id="' + esc(c.id) + '"><div class="banner" style="background:' + esc(c.color || "#6c3ce9") + '"></div><h3>' +
          esc(c.section || "") + "</h3><p>" + esc(c.name) + '</p><p class="muted small">' + n + " " + t("students") + (c.id === ui.classId ? ' · <span class="chip info">✓</span>' : "") + "</p></div>"
        );
      })
      .join("");
    let html =
      '<div class="card"><h2>' + t("yourClasses") + '</h2><div class="row"><div><label>' + t("className") + '</label><input id="newClassName" placeholder="Grade 9 Advanced Math"></div><div><label>' + t("section") + '</label><input id="newClassSection" placeholder="9-1"></div><div class="fit"><button data-action="addClass">' + t("addClass") + "</button></div></div></div>" +
      (w.classes.length ? '<div class="grid">' + cards + "</div>" : '<p class="muted">' + t("noClasses") + "</p>");
    const c = S.classById(ui.classId);
    if (c) {
      const list = S.studentsOf(c.id);
      html +=
        '<div class="card" style="margin-top:1rem"><div class="row"><h2 style="flex:1">' + t("studentsTitle") + " · " + esc(classLabel(c)) + '</h2><div class="fit"><button class="danger small" data-action="delClass">' + t("deleteClass") + "</button></div></div>" +
        '<div class="row"><div><label>' + t("studentId") + '</label><input id="newSid"></div><div><label>' + t("studentName") + '</label><input id="newSname"></div><div class="fit"><button data-action="addStudent">' + t("addStudent") + "</button></div></div>" +
        (list.length
          ? '<ul class="list" style="margin-top:.8rem">' + list.map((s) => '<li><span class="muted small" style="min-width:6rem">' + esc(s.sid) + '</span><span class="grow">' + esc(s.name) + '</span><button class="ghost small" data-action="delStudent" data-id="' + esc(s.id) + '">' + t("remove") + "</button></li>").join("") + "</ul>"
          : '<p class="muted" style="margin-top:.6rem">' + t("noStudents") + "</p>") +
        "<details style=\"margin-top:1rem\"><summary style=\"cursor:pointer;font-weight:600\">" + t("pasteRoster") + '</summary><p class="muted small">' + t("pasteHelp") + '</p><textarea id="roster" rows="6" placeholder="7840101, Ahmed S.\n7840102, Omar K."></textarea><p style="margin-top:.5rem"><button data-action="importRoster">' + t("importRoster") + "</button></p></details>" +
        '<p class="muted small" style="margin-top:.8rem">' + t("privacy") + "</p></div>";
    }
    return html;
  }

  // ---------- gradebook ----------
  function viewGrades() {
    const w = S.get();
    const c = S.classById(ui.classId);
    if (!c) return '<div class="card">' + t("pickClass") + "</div>";
    const pass = Number(w.settings.passMark) || 60;
    const list = S.studentsOf(c.id).sort((a, b) => String(a.sid).localeCompare(String(b.sid), undefined, { numeric: true }));
    const as = S.assessmentsOf(c.id, ui.term);
    const cats = ["ca", "quiz", "project", "ssa", "eot", "other"];
    let html =
      '<div class="card"><h2>' + t("gradebook") + '</h2><div class="row"><div><label>' + t("class") + "</label>" + classSelect() + "</div><div><label>" + t("term") + '</label><select data-change="pickTerm">' +
      [1, 2, 3].map((n) => '<option value="' + n + '"' + (n === Number(ui.term) ? " selected" : "") + ">" + t("term") + " " + n + "</option>").join("") +
      "</select></div></div>" +
      '<div class="row" style="margin-top:.6rem"><div><label>' + t("assessmentName") + '</label><input id="newAName" placeholder="Quiz 3 (SBQ)"></div><div><label>' + t("category") + '</label><select id="newACat">' +
      cats.map((k) => '<option value="' + k + '">' + t("cat_" + k) + "</option>").join("") +
      '</select></div><div style="flex:0 1 110px"><label>' + t("maxMark") + '</label><input id="newAMax" type="number" min="1" value="100"></div><div class="fit"><button data-action="addAssessment">' + t("addAssessment") + "</button></div></div></div>";
    if (!as.length) return html + '<p class="muted">' + t("noAssessments") + "</p>";
    const head =
      "<tr><th>" + t("studentId") + "</th><th>" + t("studentName") + "</th>" +
      as.map((a) => "<th title=\"" + esc(t("cat_" + a.category)) + '">' + esc(a.name) + ' <span class="muted small">/' + esc(a.max) + '</span> <button class="ghost small noprint" title="' + esc(t("del")) + '" data-action="delAssessment" data-id="' + esc(a.id) + '">×</button></th>').join("") +
      "<th>" + t("termAvg") + "</th><th>" + t("status") + "</th></tr>";
    const rows = list
      .map((s) => {
        const avg = S.termAverage(c.id, ui.term, s.id);
        const cells = as
          .map((a) => {
            const m = S.mark(a.id, s.id);
            const low = m !== undefined && m !== "" && (Number(m) / (Number(a.max) || 100)) * 100 < pass;
            return '<td class="' + (low ? "low" : "") + '"><input class="mark" type="number" min="0" max="' + esc(a.max) + '" step="0.5" value="' + (m === undefined ? "" : esc(m)) + '" data-change="mark" data-a="' + esc(a.id) + '" data-s="' + esc(s.id) + '" aria-label="' + esc(s.name + " " + a.name) + '"></td>';
          })
          .join("");
        const status = avg === null ? '<span class="chip">' + t("noMarks") + "</span>" : avg < pass ? '<span class="chip bad">' + t("atRisk", { p: pass }) + "</span>" : '<span class="chip ok">' + t("onTrack") + "</span>";
        return "<tr><td>" + esc(s.sid) + "</td><td>" + esc(s.name) + "</td>" + cells + "<td><b>" + (avg === null ? "–" : avg.toFixed(1)) + "</b></td><td>" + status + "</td></tr>";
      })
      .join("");
    const avgRow =
      "<tr><th></th><th>" + t("classAvg") + "</th>" +
      as.map((a) => {
        const vals = list.map((s) => S.mark(a.id, s.id)).filter((m) => m !== undefined && m !== "");
        return "<th>" + (vals.length ? (vals.reduce((x, y) => x + Number(y), 0) / vals.length).toFixed(1) : "–") + "</th>";
      }).join("") +
      "<th></th><th></th></tr>";
    return (
      html +
      '<div class="tablewrap"><table>' + head + rows + avgRow + "</table></div>" +
      '<div class="card" style="margin-top:1rem"><button data-action="exportCsv">' + t("exportCsv") + '</button><p class="muted small" style="margin-top:.4rem">' + t("exportHelp") + "</p></div>"
    );
  }

  // ---------- activities ----------
  const PHASES = ["starter", "check", "exit"];

  function blankQuestion(type) {
    return type === "numeric"
      ? { type: "numeric", text: "", seconds: 45, answer: 0, tolerance: 0, misconceptions: [] }
      : {
          type: "mcq",
          text: "",
          seconds: 30,
          options: [
            { text: "", correct: true, misconception: "" },
            { text: "", correct: false, misconception: "" },
            { text: "", correct: false, misconception: "" },
            { text: "", correct: false, misconception: "" },
          ],
        };
  }

  function viewActivities() {
    if (ui.editing) return viewEditor();
    const w = S.get();
    const cards = w.activities
      .map(
        (a) =>
          '<div class="card"><span class="chip info">' + t("phase_" + (a.phase || "check")) + "</span><h3 style=\"margin-top:.4rem\">" + esc(a.title) + '</h3><p class="muted small">' + a.questions.length + " " + t("questions") + '</p><div class="row" style="margin-top:.6rem"><div class="fit"><button class="small" data-action="launchActivity" data-id="' + esc(a.id) + '">' + t("launch") + '</button></div><div class="fit"><button class="ghost small" data-action="editActivity" data-id="' + esc(a.id) + '">' + t("edit") + '</button></div><div class="fit"><button class="ghost small" data-action="dupActivity" data-id="' + esc(a.id) + '">' + t("duplicate") + '</button></div><div class="fit"><button class="danger small" data-action="delActivity" data-id="' + esc(a.id) + '">' + t("del") + "</button></div></div></div>"
      )
      .join("");
    return (
      '<div class="row" style="margin-bottom:1rem"><h2 style="flex:1">' + t("activities") + '</h2><div class="fit"><button data-action="newActivity">' + t("newActivity") + "</button></div></div>" +
      (w.activities.length ? '<div class="grid">' + cards + "</div>" : '<p class="muted">' + t("noActivities") + "</p>")
    );
  }

  function viewEditor() {
    const a = ui.editing;
    const qs = a.questions
      .map((q, qi) => {
        let body =
          '<div class="row"><div style="flex:3 1 260px"><label>' + t("questionText") + " " + (qi + 1) + '</label><textarea data-input="qtext" data-q="' + qi + '">' + esc(q.text) + '</textarea></div><div style="flex:0 1 110px"><label>' + t("seconds") + '</label><input type="number" min="5" max="600" value="' + esc(q.seconds) + '" data-input="qsec" data-q="' + qi + '"></div></div>';
        if (q.type === "mcq") {
          body +=
            q.options
              .map(
                (o, oi) =>
                  '<div class="optrow"><input type="radio" name="corr' + qi + '" title="' + t("correct") + '" ' + (o.correct ? "checked" : "") + ' data-change="ocorr" data-q="' + qi + '" data-o="' + oi + '"><input placeholder="' + t("option") + " " + (oi + 1) + '" value="' + esc(o.text) + '" data-input="otext" data-q="' + qi + '" data-o="' + oi + '"><input class="mis" placeholder="' + esc(t("misconceptionPh")) + '" value="' + esc(o.misconception) + '" ' + (o.correct ? "disabled" : "") + ' data-input="omis" data-q="' + qi + '" data-o="' + oi + '" title="' + esc(t("misconception")) + '"><button class="ghost small" data-action="delOption" data-q="' + qi + '" data-o="' + oi + '">×</button></div>'
              )
              .join("") +
            '<p class="muted small">' + t("correct") + ": ◉ · " + t("misconception") + "</p>" +
            (q.options.length < 6 ? '<button class="ghost small" data-action="addOption" data-q="' + qi + '">' + t("addOption") + "</button>" : "");
        } else {
          body +=
            '<div class="row"><div><label>' + t("answer") + '</label><input type="number" step="any" value="' + esc(q.answer) + '" data-input="nans" data-q="' + qi + '"></div><div><label>' + t("tolerance") + '</label><input type="number" step="any" min="0" value="' + esc(q.tolerance) + '" data-input="ntol" data-q="' + qi + '"></div></div><label>' + t("wrongAnswers") + "</label>" +
            q.misconceptions
              .map(
                (m, mi) =>
                  '<div class="optrow" style="grid-template-columns:8rem 1fr auto"><input type="number" step="any" placeholder="' + t("value") + '" value="' + esc(m.value) + '" data-input="mval" data-q="' + qi + '" data-m="' + mi + '"><input placeholder="' + esc(t("misconceptionPh")) + '" value="' + esc(m.label) + '" data-input="mlab" data-q="' + qi + '" data-m="' + mi + '"><button class="ghost small" data-action="delWrong" data-q="' + qi + '" data-m="' + mi + '">×</button></div>'
              )
              .join("") +
            '<button class="ghost small" data-action="addWrong" data-q="' + qi + '">' + t("addWrong") + "</button>";
        }
        return '<div class="qedit">' + body + '<div class="row" style="margin-top:.5rem"><div class="fit"><button class="ghost small" data-action="moveQ" data-q="' + qi + '" data-d="-1">↑ ' + t("up") + '</button></div><div class="fit"><button class="ghost small" data-action="moveQ" data-q="' + qi + '" data-d="1">↓ ' + t("down") + '</button></div><div class="fit"><button class="danger small" data-action="delQ" data-q="' + qi + '">' + t("del") + "</button></div></div></div>";
      })
      .join("");
    return (
      '<div class="card"><div class="row"><div style="flex:3 1 260px"><label>' + t("title") + '</label><input value="' + esc(a.title) + '" data-input="atitle"></div><div><label>' + t("phase") + '</label><select data-change="aphase">' +
      PHASES.map((p) => '<option value="' + p + '"' + (a.phase === p ? " selected" : "") + ">" + t("phase_" + p) + "</option>").join("") +
      "</select></div></div>" + qs +
      '<div class="row" style="margin-top:.8rem"><div class="fit"><button class="ghost" data-action="addQ" data-type="mcq">+ ' + t("addMcq") + '</button></div><div class="fit"><button class="ghost" data-action="addQ" data-type="numeric">+ ' + t("addNumeric") + '</button></div><span class="spacer"></span><div class="fit"><button class="ghost" data-action="cancelEdit">' + t("cancel") + '</button></div><div class="fit"><button data-action="saveActivity">' + t("save") + "</button></div></div></div>"
    );
  }

  function validateActivity(a) {
    const qs = a.questions.filter((q) => q.text.trim());
    if (!qs.length) return t("needQuestion");
    for (const q of qs) {
      if (q.type === "mcq") {
        const filled = q.options.filter((o) => o.text.trim());
        if (filled.length < 2 || filled.filter((o) => o.correct).length !== 1) return t("needCorrect");
      }
    }
    return "";
  }

  function cleanActivity(a) {
    const out = JSON.parse(JSON.stringify(a));
    out.title = out.title.trim() || t("newActivity");
    out.questions = out.questions
      .filter((q) => q.text.trim())
      .map((q) => {
        if (q.type === "mcq") q.options = q.options.filter((o) => o.text.trim());
        else {
          q.answer = Number(q.answer);
          q.tolerance = Math.abs(Number(q.tolerance) || 0);
          q.misconceptions = q.misconceptions.filter((m) => String(m.value).trim() !== "" && m.label.trim()).map((m) => ({ value: Number(m.value), label: m.label.trim() }));
        }
        q.seconds = Math.min(Math.max(Number(q.seconds) || 30, 5), 600);
        return q;
      });
    out.updatedAt = new Date().toISOString();
    return out;
  }

  // ---------- live ----------
  function liveSaved() {
    try {
      return JSON.parse(sessionStorage.getItem("cp.live") || "null");
    } catch (_) {
      return null;
    }
  }

  async function startLive(activityId) {
    const a = S.get().activities.find((x) => x.id === activityId);
    if (!a) return;
    if (location.protocol === "file:" || !liveAvailable()) return toast(t("liveOffline"));
    try {
      const j = await window.CPLive.api.create(a);
      const saved = { code: j.code, hostToken: j.hostToken, mode: window.CPLive.mode, activityId: a.id, title: a.title, savedReport: false };
      sessionStorage.setItem("cp.live", JSON.stringify(saved));
      ui.tab = "live";
      sessionStorage.setItem("cp.tab", "live");
      connectLive(saved);
      render();
    } catch (e) {
      console.error(e);
      toast(window.CPLive.mode === "firebase" ? t("liveCloudError") : t("liveOffline"));
    }
  }

  // Live sessions work through the ClassPulse server or, when it's set up,
  // through Firebase (which needs no server, e.g. on GitHub Pages).
  const liveAvailable = () => window.CPLive.mode === "firebase" || ui.serverOk !== false;

  function connectLive(saved) {
    if (ui.live && ui.live.stop) ui.live.stop();
    const live = { ...saved, state: null, stop: null };
    ui.live = live;
    const activity = S.get().activities.find((x) => x.id === saved.activityId);
    live.stop = window.CPLive.api.watchHost(
      live,
      activity,
      (state) => {
        if (ui.live !== live) return;
        live.state = state;
        if (state.status === "ended" && state.report && !live.savedReport) saveReport();
        if (ui.tab === "live") render();
      },
      () => {
        if (ui.live !== live) return;
        if (live.stop) live.stop();
        sessionStorage.removeItem("cp.live");
        ui.live = null;
        toast(t("sessionLost"));
        if (ui.tab === "live") render();
      }
    );
  }

  function saveReport() {
    const st = ui.live.state;
    ui.live.savedReport = true;
    const saved = liveSaved();
    if (saved) {
      saved.savedReport = true;
      sessionStorage.setItem("cp.live", JSON.stringify(saved));
    }
    S.update((w) => {
      w.reports.unshift({ id: S.uid(), code: st.code, title: st.title, activityId: ui.live.activityId, date: new Date().toISOString(), report: st.report });
      w.reports = w.reports.slice(0, 100);
    });
  }

  async function control(op, extra) {
    if (!ui.live) return;
    try {
      await window.CPLive.api.control(ui.live, op, extra);
    } catch (e) {
      console.error(e);
      toast(t("liveCloudError"));
    }
  }

  function joinUrl() {
    return new URL(location.pathname.endsWith(".html") ? "join.html" : "join", location.href).href;
  }

  function viewLive() {
    const w = S.get();
    if (!ui.live && !liveAvailable()) return '<div class="card"><h2>' + t("liveTitle") + '</h2><p class="muted">' + t("liveOffline") + "</p></div>";
    if (!ui.live) {
      if (!w.activities.length) return '<div class="card">' + t("noActivities") + "</div>";
      return (
        '<div class="card"><h2>' + t("liveTitle") + '</h2><div class="row"><div><label>' + t("chooseActivity") + '</label><select id="liveActivity">' +
        w.activities.map((a) => '<option value="' + esc(a.id) + '">' + esc(a.title) + " (" + a.questions.length + ")</option>").join("") +
        '</select></div><div class="fit"><button data-action="startLive">' + t("start") + "</button></div></div></div>"
      );
    }
    const st = ui.live.state;
    if (!st) return '<div class="card">…</div>';
    const players = st.players || [];
    let html = "";
    if (st.status !== "ended") {
      html +=
        '<div class="card"><p class="center muted">' + t("joinAt") + ' <b dir="ltr">' + esc(joinUrl()) + "</b> " + t("andEnter") + '</p><div class="join" dir="ltr">' + esc(st.code.slice(0, 3) + " " + st.code.slice(3)) + '</div><p class="center" style="margin-top:.5rem"><b>' + players.length + "</b> " + t("joined") + (players.length ? ": " + players.map((p) => esc(p.name)).join(", ") : "") + "</p></div>";
    }
    if (st.status === "lobby") {
      html += '<div class="card center"><p class="muted">' + t("waiting") + '</p><p style="margin-top:.6rem"><button data-action="live" data-op="next" ' + (players.length ? "" : "") + ">" + t("begin") + '</button> <button class="ghost" data-action="live" data-op="end">' + t("finish") + "</button></p></div>";
    } else if (st.status === "question" && st.question) {
      const q = st.question;
      const s = st.stats || { answered: 0, correct: 0 };
      let opts = "";
      if (q.type === "mcq") {
        opts =
          '<div class="bars">' +
          q.options
            .map((o, i) => {
              const n = s.counts ? s.counts[i] : 0;
              const pct = s.answered ? Math.round((n / s.answered) * 100) : 0;
              return '<div class="b"><span>' + (st.revealed && o.correct ? "✓ " : "") + esc(o.text) + '</span><div class="bar"><i class="' + (st.revealed && o.correct ? "ok" : "") + '" style="width:' + (st.revealed ? pct : 0) + '%"></i></div><b>' + (st.revealed ? n : "") + "</b></div>";
            })
            .join("") +
          "</div>";
      } else if (st.revealed) {
        opts = "<p><b>" + t("answer") + ": " + esc(q.answer) + "</b> · " + s.correct + "/" + s.answered + "</p>";
      }
      html +=
        '<div class="card"><p class="muted small">' + t("questionOf", { i: st.current + 1, n: st.total }) + '</p><h2 style="font-size:1.5rem">' + esc(q.text) + "</h2>" + opts +
        '<p style="margin:.6rem 0"><b>' + s.answered + "/" + players.length + "</b> " + t("answered") + "</p>" +
        '<div class="row"><div class="fit">' + (st.revealed ? '<button data-action="live" data-op="next">' + (st.current + 1 >= st.total ? t("finish") : t("next")) + "</button>" : '<button data-action="live" data-op="reveal">' + t("reveal") + "</button>") + '</div><div class="fit"><button class="ghost" data-action="live" data-op="end">' + t("finish") + "</button></div></div></div>";
      if (st.revealed && st.leaderboard && st.leaderboard.length) {
        html += '<div class="card"><h3>' + t("leaderboard") + '</h3><ol style="padding-inline-start:1.2rem">' + st.leaderboard.slice(0, 5).map((p) => "<li>" + esc(p.name) + " · <b>" + p.score + "</b></li>").join("") + "</ol></div>";
      }
    } else if (st.status === "ended") {
      html += reportHtml({ title: st.title, report: st.report }, true);
    }
    return html;
  }

  function reportHtml(r, live) {
    const rep = r.report || { groups: [], results: [], perQuestion: [] };
    const groups = rep.groups.length
      ? rep.groups
          .map(
            (g) =>
              '<div class="card"><span class="chip bad">' + g.students.length + "</span> <b>" + esc(g.label) + '</b><p class="small muted">Q' + g.questions.join(", Q") + "</p><p>" + g.students.map(esc).join(", ") + '</p><details><summary class="small" style="cursor:pointer">' + t("parentDraft") + '</summary><div class="small" style="background:#f0fbf7;border:1px solid #bfe8d2;border-radius:10px;padding:.6rem;margin:.4rem 0;white-space:pre-line">' +
              esc(t("parentMsg", { topic: r.title, mis: g.label })) + '</div><button class="ghost small" data-action="copyText" data-text="' + esc(t("parentMsg", { topic: r.title, mis: g.label })) + '">' + t("copy") + "</button></details></div>"
          )
          .join("")
      : '<p class="muted">' + t("noGroups") + "</p>";
    const results = rep.results.length
      ? '<div class="tablewrap"><table><tr><th>#</th><th>' + t("studentName") + "</th><th>✓</th><th>%</th></tr>" +
        rep.results.map((x, i) => "<tr><td>" + (i + 1) + "</td><td>" + esc(x.name) + "</td><td>" + x.correct + "/" + x.total + "</td><td>" + Math.round((x.correct / Math.max(1, x.total)) * 100) + "</td></tr>").join("") +
        "</table></div>"
      : "";
    const w = S.get();
    const gb = rep.results.length && w.classes.length
      ? '<div class="row" style="margin-top:.8rem"><div><label>' + t("class") + '</label><select id="gbClass">' + w.classes.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === ui.classId ? " selected" : "") + ">" + esc(classLabel(c)) + "</option>").join("") + '</select></div><div class="fit"><button class="ghost" data-action="toGradebook" data-id="' + esc(r.id || "") + '">' + t("addToGradebook") + "</button></div></div>"
      : "";
    return (
      '<div class="card"><h2>' + (live ? t("sessionEnded") + " · " : "") + esc(r.title) + "</h2>" + (r.date ? '<p class="muted small">' + esc(new Date(r.date).toLocaleString(lang() === "ar" ? "ar-AE" : "en-GB")) + "</p>" : "") +
      '<h3 style="margin-top:.8rem">' + t("groupsTitle") + "</h3>" + groups + '<h3 style="margin-top:.8rem">' + t("results") + "</h3>" + results + gb +
      (live ? '<p style="margin-top:1rem"><button data-action="newLive">' + t("newSession") + "</button></p>" : '<p style="margin-top:1rem"><button class="danger small" data-action="delReport" data-id="' + esc(r.id) + '">' + t("deleteReport") + "</button></p>") +
      "</div>"
    );
  }

  function addResultsToGradebook(rep, title, classId) {
    const roster = S.studentsOf(classId);
    const byName = new Map(roster.map((s) => [s.name.trim().toLowerCase(), s]));
    const bySid = new Map(roster.map((s) => [String(s.sid).trim(), s]));
    let matched = 0;
    let missed = 0;
    S.update((w) => {
      const a = { id: S.uid(), classId, term: Number(ui.term) || w.settings.currentTerm || 1, name: title, category: "quiz", max: 100 };
      w.assessments.push(a);
      w.marks[a.id] = {};
      rep.results.forEach((x) => {
        const s = byName.get(x.name.trim().toLowerCase()) || bySid.get(x.name.trim());
        if (!s) return missed++;
        matched++;
        w.marks[a.id][s.id] = Math.round((x.correct / Math.max(1, x.total)) * 100);
      });
    });
    toast(t("addedToGradebook", { n: matched, m: missed }));
  }

  // ---------- reports ----------
  function viewReports() {
    const w = S.get();
    if (!w.reports.length) return '<div class="card"><h2>' + t("reports") + '</h2><p class="muted">' + t("noReports") + "</p></div>";
    return '<h2 style="margin-bottom:.6rem">' + t("reports") + "</h2>" + w.reports.map((r) => reportHtml(r, false)).join("");
  }

  // ---------- settings ----------
  function viewSettings() {
    const w = S.get();
    const user = S.cloud.user();
    let account;
    if (!S.cloud.configured()) account = '<p class="muted">' + t("cloudOff") + "</p>";
    else if (user) account = "<p>" + esc(t("signedInAs", { e: user.email || "" })) + '</p><p style="margin-top:.5rem"><button class="ghost" data-action="signOut">' + t("signOut") + "</button></p>";
    else
      account =
        '<p class="muted small">' + t("cloudHint") + '</p><p style="margin-top:.5rem"><button data-action="googleLogin">' + t("googleLogin") + "</button>" +
        (S.cloud.microsoftEnabled() ? ' <button data-action="msLogin">' + t("msLogin") + "</button>" : "") + "</p>" +
        '<div class="row" style="margin-top:.5rem"><div><input id="loginEmail" type="email" placeholder="' + esc(t("emailPh")) + '"></div><div class="fit"><button class="ghost" data-action="emailLogin">' + t("sendLink") + "</button></div></div>";
    return (
      '<div class="card"><h2>' + t("settings") + '</h2><div class="row"><div><label>' + t("language") + '</label><select data-change="lang"><option value="en"' + (lang() === "en" ? " selected" : "") + '>English</option><option value="ar"' + (lang() === "ar" ? " selected" : "") + '>العربية</option></select></div><div><label>' + t("currentTerm") + '</label><select data-change="curTerm">' +
      [1, 2, 3].map((n) => '<option value="' + n + '"' + (n === Number(w.settings.currentTerm) ? " selected" : "") + ">" + t("term") + " " + n + "</option>").join("") +
      '</select></div><div><label>' + t("passMark") + '</label><input type="number" min="0" max="100" value="' + esc(w.settings.passMark) + '" data-change="passMark"></div></div></div>' +
      '<div class="card"><h2>' + t("account") + "</h2>" + account + "</div>" +
      '<div class="card"><h2>' + t("backup") + '</h2><div class="row"><div class="fit"><button class="ghost" data-action="exportJson">' + t("exportJson") + '</button></div><div class="fit"><label class="btn ghost" style="margin:0;font-weight:600">' + t("importJson") + '<input type="file" accept="application/json,.json" data-change="importJson" class="hidden"></label></div></div>' +
      '<div class="row" style="margin-top:1rem"><div class="fit"><button class="danger" data-action="startEmpty">' + t("startEmpty") + '</button></div><div class="fit"><button class="ghost" data-action="resetDemo">' + t("resetDemo") + "</button></div></div></div>"
    );
  }

  // ---------- events ----------
  const actions = {
    tab(el) {
      ui.tab = el.dataset.tab;
      sessionStorage.setItem("cp.tab", ui.tab);
      render();
    },
    openClass(el) {
      ui.classId = el.dataset.id;
      render();
    },
    addClass() {
      const name = $("#newClassName").value.trim();
      const section = $("#newClassSection").value.trim();
      if (!name && !section) return;
      const colors = ["#6c3ce9", "#00a6a6", "#e21b3c", "#d89e00", "#26890c", "#1368ce"];
      const id = S.uid();
      S.update((w) => w.classes.push({ id, name: name || section, section, color: colors[w.classes.length % colors.length] }));
      ui.classId = id;
    },
    delClass() {
      if (!confirm(t("confirmDeleteClass"))) return;
      const id = ui.classId;
      S.update((w) => {
        const aids = w.assessments.filter((a) => a.classId === id).map((a) => a.id);
        aids.forEach((a) => delete w.marks[a]);
        w.assessments = w.assessments.filter((a) => a.classId !== id);
        w.students = w.students.filter((s) => s.classId !== id);
        w.classes = w.classes.filter((c) => c.id !== id);
      });
    },
    addStudent() {
      const sid = $("#newSid").value.trim();
      const name = $("#newSname").value.trim();
      if (!name) return;
      S.update((w) => w.students.push({ id: S.uid(), classId: ui.classId, sid, name }));
    },
    delStudent(el) {
      const id = el.dataset.id;
      S.update((w) => {
        w.students = w.students.filter((s) => s.id !== id);
        Object.values(w.marks).forEach((m) => delete m[id]);
      });
    },
    importRoster() {
      const lines = $("#roster").value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
        // skip a header row such as "Student ID, Name" or "رقم الطالب, الاسم"
        .filter((l, i) => !(i === 0 && !/\d/.test(l) && /name|id|اسم|رقم/i.test(l)));
      const rows = lines
        .map((l) => {
          const parts = l.split(/\t|,|;/).map((x) => x.trim()).filter(Boolean);
          if (!parts.length) return null;
          if (parts.length === 1) return { sid: "", name: parts[0] };
          // ID is the part made of digits; the rest is the name
          const idIdx = parts.findIndex((p) => /^\d[\d\s-]*$/.test(p));
          if (idIdx === -1) return { sid: "", name: parts.join(" ") };
          return { sid: parts[idIdx], name: parts.filter((_, i) => i !== idIdx).join(" ") };
        })
        .filter((r) => r && r.name && !/^(student\s*)?name$|^الاسم$|^اسم الطالب$/i.test(r.name));
      S.update((w) => rows.forEach((r) => w.students.push({ id: S.uid(), classId: ui.classId, sid: r.sid, name: r.name })));
      toast(t("imported", { n: rows.length }));
    },
    addAssessment() {
      const name = $("#newAName").value.trim();
      if (!name) return;
      const max = Math.max(1, Number($("#newAMax").value) || 100);
      const category = $("#newACat").value;
      S.update((w) => {
        const a = { id: S.uid(), classId: ui.classId, term: Number(ui.term), name, category, max };
        w.assessments.push(a);
        w.marks[a.id] = {};
      });
    },
    delAssessment(el) {
      if (!confirm(t("deleteAssessment"))) return;
      const id = el.dataset.id;
      S.update((w) => {
        w.assessments = w.assessments.filter((a) => a.id !== id);
        delete w.marks[id];
      });
    },
    exportCsv() {
      const c = S.classById(ui.classId);
      const name = ("marks_" + (c ? c.section || c.name : "class") + "_term" + ui.term + ".csv").replace(/[^\w.\-]+/g, "_");
      download(name, S.marksCsv(ui.classId, ui.term), "text/csv;charset=utf-8");
    },
    newActivity() {
      ui.editing = { id: null, title: "", phase: "check", questions: [blankQuestion("mcq")] };
      render();
    },
    editActivity(el) {
      const a = S.get().activities.find((x) => x.id === el.dataset.id);
      if (!a) return;
      ui.editing = JSON.parse(JSON.stringify(a));
      render();
    },
    dupActivity(el) {
      const a = S.get().activities.find((x) => x.id === el.dataset.id);
      if (!a) return;
      const copy = JSON.parse(JSON.stringify(a));
      copy.id = S.uid();
      copy.title = a.title + " (2)";
      S.update((w) => w.activities.unshift(copy));
    },
    delActivity(el) {
      if (!confirm(t("confirmDeleteActivity"))) return;
      S.update((w) => (w.activities = w.activities.filter((x) => x.id !== el.dataset.id)));
    },
    launchActivity(el) {
      startLive(el.dataset.id);
    },
    addQ(el) {
      ui.editing.questions.push(blankQuestion(el.dataset.type));
      render();
    },
    delQ(el) {
      ui.editing.questions.splice(Number(el.dataset.q), 1);
      render();
    },
    moveQ(el) {
      const i = Number(el.dataset.q);
      const j = i + Number(el.dataset.d);
      const qs = ui.editing.questions;
      if (j < 0 || j >= qs.length) return;
      [qs[i], qs[j]] = [qs[j], qs[i]];
      render();
    },
    addOption(el) {
      ui.editing.questions[Number(el.dataset.q)].options.push({ text: "", correct: false, misconception: "" });
      render();
    },
    delOption(el) {
      const q = ui.editing.questions[Number(el.dataset.q)];
      if (q.options.length <= 2) return;
      const [removed] = q.options.splice(Number(el.dataset.o), 1);
      if (removed.correct) q.options[0].correct = true;
      render();
    },
    addWrong(el) {
      ui.editing.questions[Number(el.dataset.q)].misconceptions.push({ value: "", label: "" });
      render();
    },
    delWrong(el) {
      ui.editing.questions[Number(el.dataset.q)].misconceptions.splice(Number(el.dataset.m), 1);
      render();
    },
    cancelEdit() {
      ui.editing = null;
      render();
    },
    saveActivity() {
      const err = validateActivity(ui.editing);
      if (err) return toast(err);
      const a = cleanActivity(ui.editing);
      S.update((w) => {
        if (a.id) {
          const i = w.activities.findIndex((x) => x.id === a.id);
          if (i >= 0) w.activities[i] = a;
          else w.activities.unshift(a);
        } else {
          a.id = S.uid();
          w.activities.unshift(a);
        }
      });
      ui.editing = null;
      toast(t("saved"));
      render();
    },
    startLive() {
      startLive($("#liveActivity").value);
    },
    live(el) {
      if (el.dataset.op === "end" && !confirm(t("endConfirm"))) return;
      control(el.dataset.op);
    },
    newLive() {
      if (ui.live && ui.live.stop) ui.live.stop();
      ui.live = null;
      sessionStorage.removeItem("cp.live");
      render();
    },
    toGradebook(el) {
      const classId = $("#gbClass").value;
      let rep, title;
      if (el.dataset.id) {
        const r = S.get().reports.find((x) => x.id === el.dataset.id);
        if (!r) return;
        rep = r.report;
        title = r.title;
      } else {
        rep = ui.live.state.report;
        title = ui.live.state.title;
      }
      addResultsToGradebook(rep, title, classId);
    },
    delReport(el) {
      S.update((w) => (w.reports = w.reports.filter((r) => r.id !== el.dataset.id)));
    },
    copyText(el) {
      const txt = el.dataset.text;
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject())
        .then(() => toast(t("copied")))
        .catch(() => {
          const ta = document.createElement("textarea");
          ta.value = txt;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
          toast(t("copied"));
        });
    },
    exportJson() {
      download("classpulse-backup-" + new Date().toISOString().slice(0, 10) + ".json", JSON.stringify(S.get(), null, 1), "application/json");
    },
    startEmpty() {
      if (confirm(t("confirmReset"))) S.reset("empty");
    },
    resetDemo() {
      if (confirm(t("confirmReset"))) S.reset("demo");
    },
    async emailLogin() {
      const e = $("#loginEmail").value.trim();
      if (!e) return;
      try {
        await S.cloud.signInEmail(e);
        toast(t("linkSent"));
      } catch (err) {
        toast(err.message || "Error");
      }
    },
    async googleLogin() {
      try {
        await S.cloud.signInGoogle();
      } catch (err) {
        toast(err.message || "Error");
      }
    },
    async msLogin() {
      try {
        await S.cloud.signInMicrosoft();
      } catch (err) {
        toast(err.message || "Error");
      }
    },
    async signOut() {
      await S.cloud.signOut();
      render();
    },
  };

  const changes = {
    pickClass(el) {
      ui.classId = el.value;
      render();
    },
    pickTerm(el) {
      ui.term = Number(el.value);
      render();
    },
    mark(el) {
      const v = el.value.trim();
      const a = S.get().assessments.find((x) => x.id === el.dataset.a);
      let n = v === "" ? undefined : Number(v);
      if (n !== undefined && (!Number.isFinite(n) || n < 0)) n = undefined;
      if (n !== undefined && a) n = Math.min(n, Number(a.max) || 100);
      S.update((w) => {
        w.marks[el.dataset.a] = w.marks[el.dataset.a] || {};
        if (n === undefined) delete w.marks[el.dataset.a][el.dataset.s];
        else w.marks[el.dataset.a][el.dataset.s] = n;
      });
    },
    ocorr(el) {
      const q = ui.editing.questions[Number(el.dataset.q)];
      q.options.forEach((o, i) => (o.correct = i === Number(el.dataset.o)));
      render();
    },
    aphase(el) {
      ui.editing.phase = el.value;
    },
    lang(el) {
      S.update((w) => (w.settings.lang = el.value));
    },
    curTerm(el) {
      ui.term = Number(el.value);
      S.update((w) => (w.settings.currentTerm = Number(el.value)));
    },
    passMark(el) {
      const n = Math.min(100, Math.max(0, Number(el.value) || 60));
      S.update((w) => (w.settings.passMark = n));
    },
    importJson(el) {
      const f = el.files && el.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const data = JSON.parse(r.result);
          if (!confirm(t("confirmReset"))) return;
          S.replace(data);
        } catch (_) {
          toast("Invalid file");
        }
      };
      r.readAsText(f);
    },
  };

  // Typing in the editor updates the draft without re-rendering (keeps focus).
  const inputs = {
    atitle: (el) => (ui.editing.title = el.value),
    qtext: (el) => (ui.editing.questions[+el.dataset.q].text = el.value),
    qsec: (el) => (ui.editing.questions[+el.dataset.q].seconds = el.value),
    otext: (el) => (ui.editing.questions[+el.dataset.q].options[+el.dataset.o].text = el.value),
    omis: (el) => (ui.editing.questions[+el.dataset.q].options[+el.dataset.o].misconception = el.value),
    nans: (el) => (ui.editing.questions[+el.dataset.q].answer = el.value),
    ntol: (el) => (ui.editing.questions[+el.dataset.q].tolerance = el.value),
    mval: (el) => (ui.editing.questions[+el.dataset.q].misconceptions[+el.dataset.m].value = el.value),
    mlab: (el) => (ui.editing.questions[+el.dataset.q].misconceptions[+el.dataset.m].label = el.value),
  };

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el || !actions[el.dataset.action]) return;
    e.preventDefault();
    actions[el.dataset.action](el);
  });
  document.addEventListener("change", (e) => {
    const el = e.target.closest("[data-change]");
    if (el && changes[el.dataset.change]) changes[el.dataset.change](el);
  });
  document.addEventListener("input", (e) => {
    const el = e.target.closest("[data-input]");
    if (el && inputs[el.dataset.input] && ui.editing) inputs[el.dataset.input](el);
  });
  // After leaving the marks table, redraw so averages and colours update.
  document.addEventListener("focusout", (e) => {
    if (!e.target.classList || !e.target.classList.contains("mark")) return;
    const next = e.relatedTarget;
    if (!next || !next.classList || !next.classList.contains("mark")) setTimeout(render, 0);
  });
  $("#langBtn").addEventListener("click", () => S.update((w) => (w.settings.lang = lang() === "en" ? "ar" : "en")));

  // Re-render on data changes, except while typing a mark (keeps focus).
  S.onChange(() => {
    const a = document.activeElement;
    if (a && a.classList && a.classList.contains("mark")) {
      renderShell();
      return;
    }
    render();
  });

  S.load();
  if (!TABS.includes(ui.tab)) ui.tab = "classes";
  const saved = liveSaved();
  if (saved && location.protocol !== "file:") {
    if ((saved.mode || "server") === window.CPLive.mode) connectLive(saved);
    else sessionStorage.removeItem("cp.live");
  }
  render();
  S.cloud.init();
  fetch("healthz", { cache: "no-store" })
    .then((r) => r.ok && r.headers.get("content-type").includes("json"))
    .catch(() => false)
    .then((ok) => {
      ui.serverOk = !!ok;
      if (ui.tab === "live") render();
    });
})();
