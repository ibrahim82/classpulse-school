"use strict";
// ClassPulse School teacher app.
(function () {
  const S = window.CPStore;
  const $ = (sel, el) => (el || document).querySelector(sel);
  const esc = window.cpEsc;
  const ui = {
    tab: sessionStorage.getItem("cp.tab") || "home",
    classId: null,
    term: null,
    editing: null, // activity draft being edited
    course: null, // open course page: "content" | "gradebook" | "register"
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
  const TABS = ["home", "classes", "grades", "activities", "live", "reports", "settings"];
  const TAB_KEYS = { home: "tabHome", classes: "tabClasses", grades: "tabGrades", activities: "tabActivities", live: "tabLive", reports: "tabReports", settings: "tabSettings" };

  // Simple line icons drawn for ClassPulse (24x24, stroke only).
  const ICON_PATHS = {
    home: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="4" rx="1.5"/><rect x="13.5" y="10.5" width="7" height="10" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    classes: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 1 4 17.5z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 0 1.5-1.5z"/>',
    grades: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    activities: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.4"/><path d="M12 17h.01"/>',
    live: '<circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
    reports: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
    play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5 3.5-5 3.5z"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  };
  const icon = (k) => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (ICON_PATHS[k] || "") + "</svg>";

  function pageHead(title, sub, actionsHtml) {
    return '<div class="page-head"><h1>' + esc(title) + "</h1>" + (actionsHtml || "") + (sub ? "<p>" + sub + "</p>" : "") + "</div>";
  }

  function renderShell() {
    const w = S.get();
    document.documentElement.lang = lang();
    document.documentElement.dir = lang() === "ar" ? "rtl" : "ltr";
    $("#langBtn").textContent = t("langBtn");
    $("#tabs").innerHTML = TABS.map((k) => '<button data-action="tab" data-tab="' + k + '" class="' + (ui.tab === k ? "on" : "") + '"' + (ui.tab === k ? ' aria-current="page"' : "") + ">" + icon(k) + "<span>" + t(TAB_KEYS[k]) + "</span></button>").join("");
    const b = $("#demoBanner");
    b.classList.toggle("hidden", !w.demo);
    b.innerHTML = '<span class="chip">Demo</span> ' + esc(t("demoBanner"));
    const user = S.cloud.user && S.cloud.user();
    const name = (user && (user.displayName || (user.email || "").split("@")[0])) || t("teacher");
    $("#meName").textContent = name;
    $("#meAvatar").textContent = name.trim().charAt(0).toUpperCase() || "T";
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
    let fn = { home: viewHome, classes: viewClasses, grades: viewGrades, activities: viewActivities, live: viewLive, reports: viewReports, settings: viewSettings }[ui.tab] || viewClasses;
    if (ui.tab === "classes" && ui.course && S.classById(ui.classId)) fn = viewCourse;
    v.innerHTML = fn();
  }

  // A course banner made from the course colour (no pictures needed).
  function banner(c) {
    const col = c.color || "#6c3ce9";
    return "background-color:" + col + ";background-image:linear-gradient(135deg,rgba(255,255,255,.18) 0 25%,transparent 25% 50%,rgba(255,255,255,.1) 50% 75%,transparent 75%),linear-gradient(120deg,rgba(0,0,0,0),rgba(0,0,0,.25));background-size:46px 46px,100% 100%";
  }

  // ---------- dashboard ----------
  const secOf = (id) => {
    const c = S.classById(id);
    return c ? c.section || c.name : "";
  };
  const classChip = (id) => {
    const c = S.classById(id);
    return c ? '<span class="cchip" style="--cc:' + esc(c.color || "#6c3ce9") + '" dir="ltr">' + esc(c.section || c.name) + "</span>" : "";
  };
  const dayName = (d) => t("day" + d);
  const periodSpan = (a, b) => (a === b ? t("periodN", { n: a }) : t("periodsNM", { n: a, m: b }));

  function reasonText(r) {
    if (r.kind === "liveLow") return t("rLiveLow", { v: r.value });
    if (r.kind === "missed") return t("rMissed", { n: r.n });
    if (r.kind === "misconception") return t("rMis", { n: r.n, label: r.label });
    if (r.kind === "drop") return t("rDrop", { name: r.name, to: r.to, from: r.from });
    if (r.kind === "belowPass") return t("rBelow", { v: r.value });
    return "";
  }

  function spark(points) {
    if (points.length < 2) return "";
    const W = 120;
    const H = 34;
    const vs = points.map((p) => p.v);
    const lo = Math.min(50, ...vs);
    const hi = Math.max(100, ...vs);
    const xy = vs.map((v, i) => [4 + (i * (W - 8)) / (vs.length - 1), H - 4 - ((v - lo) / (hi - lo)) * (H - 8)]);
    const last = xy[xy.length - 1];
    return '<svg class="spark" viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" aria-hidden="true"><polyline points="' + xy.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ") + '"/><circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="3"/></svg>';
  }

  function viewHome() {
    const w = S.get();
    const I = window.CPInsights;
    const nowD = new Date();
    const help = I.studentsNeedingHelp(w, nowD, { term: ui.term });
    const trends = I.classTrends(w, nowD, { term: ui.term });
    const tt = I.timetableImpact(w, nowD);
    const flagged = trends.filter((r) => r.status === "quiet" || r.status === "behind");
    const periodFinding = tt.findings.find((f) => f.kind === "period");
    const weekFrom = new Date(nowD.getTime() - 6 * 864e5);
    const fmt = (d) => d.toLocaleDateString(lang() === "ar" ? "ar-AE" : "en-GB", { day: "numeric", month: "short" });

    if (!w.classes.length) return pageHead(t("dashTitle"), "") + '<div class="card"><p class="muted">' + t("noClasses") + "</p></div>";

    const tiles =
      '<div class="tiles">' +
      '<button class="tile" data-action="jump" data-target="q-help"><span class="ico">' + icon("users") + '</span><span class="num">' + help.length + "</span><span>" + t("tileHelp") + "</span></button>" +
      '<button class="tile ' + (flagged.length ? "warn" : "") + '" data-action="jump" data-target="q-class"><span class="ico">' + icon("alert") + '</span><span class="num">' + (flagged.length ? flagged.map((r) => "<bdi>" + esc(secOf(r.classId)) + "</bdi>").join(", ") : "—") + "</span><span>" + (flagged.length ? t("tileClass") : t("tileClassNone")) + "</span></button>" +
      '<button class="tile ' + (periodFinding ? "warn" : "") + '" data-action="jump" data-target="q-time"><span class="ico">' + icon("clock") + '</span><span class="num">' + (periodFinding ? esc(periodSpan(periodFinding.from, periodFinding.to)) : "—") + "</span><span>" + (periodFinding ? t("tileTime") : t("tileTimeNone")) + "</span></button>" +
      "</div>";

    // 1. students
    const SHOW = 6;
    const row = (h) =>
      '<div class="item"><span class="avatar sm">' + esc((h.student.name || "?").charAt(0)) + '</span><div class="txt"><b><bdi>' + esc(h.student.name) + "</bdi> " + classChip(h.classId) + '</b><div class="reasons">' + h.reasons.map((r) => '<span class="chip ' + (r.kind === "misconception" ? "info" : r.kind === "missed" ? "" : "bad") + '">' + esc(reasonText(r)) + "</span>").join("") + '</div><span class="next">' + esc(t("next_" + h.next, { label: h.misconception || "" })) + '</span></div><div class="acts"><button class="ghost small" data-action="openCourseTab" data-id="' + esc(h.classId) + '" data-ct="gradebook">' + t("ct_gradebook") + "</button></div></div>";
    const helpHtml =
      '<section class="outline qcard" id="q-help"><div class="outline-head"><h2>' + t("qHelp") + '</h2><span class="muted small">' + esc(fmt(weekFrom) + " – " + fmt(nowD)) + "</span></div>" +
      '<p class="qnote">' + t("qHelpNote") + "</p>" +
      (help.length ? help.slice(0, SHOW).map(row).join("") + (help.length > SHOW ? '<details class="more"><summary>' + t("showMore", { n: help.length - SHOW }) + "</summary>" + help.slice(SHOW).map(row).join("") + "</details>" : "") : '<p class="empty">' + t("qHelpNone") + "</p>") +
      "</section>";

    // 2. classes
    const statusChip = (r) => '<span class="chip ' + { quiet: "bad", behind: "bad", steady: "", improving: "ok" }[r.status] + '">' + t("st_" + r.status) + "</span>";
    const num = (v, suffix) => (v === null || v === undefined ? "–" : (v > 0 ? "+" : "") + Math.round(v) + (suffix || ""));
    const classRows = trends
      .map(
        (r) =>
          '<div class="item crow' + (r.status === "quiet" || r.status === "behind" ? " flag" : "") + '">' + classChip(r.classId) +
          '<div class="txt"><b>' + esc(S.classById(r.classId).name) + " " + statusChip(r) + "</b><span>" + esc(t("classLine", { avg: r.avg === null ? "–" : Math.round(r.avg), below: r.below, n: r.students })) + "</span></div>" +
          '<div class="kpis"><div><small>' + t("kTrend") + "</small><b><bdi dir=\"ltr\">" + num(r.trend) + '</bdi></b></div><div><small>' + t("kGap") + "</small><b><bdi dir=\"ltr\">" + num(r.gapNow) + '</bdi></b></div><div><small>' + t("kLive") + '</small><b><bdi dir="ltr">' + (r.liveBefore === null || r.liveNow === null ? "–" : Math.round(r.liveBefore) + "% → " + Math.round(r.liveNow) + "%") + "</bdi></b></div></div>" +
          spark(r.points) + "</div>"
      )
      .join("");
    const story = flagged
      .map((r) => {
        const parts = r.signals.map((sg) => (sg.kind === "trend" ? t("sigTrend", { v: -sg.value }) : sg.kind === "gap" ? t("sigGap", { v: -sg.value }) : t("sigLive", { from: sg.from, to: sg.to })));
        return '<div class="callout"><b>' + esc(t(r.status === "quiet" ? "storyQuiet" : "storyBehind", { sec: secOf(r.classId), avg: Math.round(r.avg) })) + "</b><ul>" + parts.map((p) => "<li>" + esc(p) + "</li>").join("") + "</ul><p>" + t("storyNext") + "</p></div>";
      })
      .join("");
    const classHtml =
      '<section class="outline qcard" id="q-class"><div class="outline-head"><h2>' + t("qClass") + "</h2></div>" +
      '<p class="qnote">' + t("qClassNote") + "</p>" + story + classRows + "</section>";

    // 3. timetable
    const cellAt = (d, p) => tt.cells.find((c) => c.day === d && c.period === p);
    const shade = (acc) => {
      if (tt.overall === null) return "";
      const diff = acc - tt.overall;
      return diff <= -8 ? "lo" : diff >= 5 ? "hi" : "mid";
    };
    const lessons = {};
    w.classes.forEach((c) => (c.timetable || []).forEach((l) => ((lessons[l.day + "-" + l.period] = lessons[l.day + "-" + l.period] || []).push(c.id))));
    const grid =
      '<div class="tablewrap"><table class="heat"><tr><th></th>' + tt.periods.map((p, i) => "<th>" + t("periodShort", { n: i + 1 }) + '<span class="muted small" dir="ltr">' + esc(p) + "</span></th>").join("") + "</tr>" +
      tt.days
        .map(
          (d) =>
            "<tr><th>" + dayName(d) + "</th>" +
            tt.periods
              .map((_, i) => {
                const c = cellAt(d, i + 1);
                const who = (lessons[d + "-" + (i + 1)] || []).map((id) => '<span class="dot" style="background:' + esc((S.classById(id) || {}).color || "#999") + '" title="' + esc(secOf(id)) + '"></span>').join("");
                return c ? '<td class="' + shade(c.acc) + '" title="' + esc(t("cellTip", { acc: c.acc, n: c.n })) + '"><b>' + c.acc + "%</b>" + who + "</td>" : '<td class="none">' + who + "</td>";
              })
              .join("") + "</tr>"
        )
        .join("") + "</table></div>" +
      '<p class="legend small muted"><span class="sw lo"></span>' + t("legLo") + ' <span class="sw hi"></span>' + t("legHi") + " · " + w.classes.map((c) => '<span class="dot" style="background:' + esc(c.color || "#999") + '"></span>' + esc(c.section || c.name)).join(" ") + " " + t("legLessons") + "</p>";
    const findings = tt.findings
      .map((f) => {
        if (f.kind === "period") return "<li>" + esc(t("fPeriod", { span: periodSpan(f.from, f.to), acc: f.acc, rest: f.rest, n: f.n })) + "</li>";
        if (f.kind === "day") return "<li>" + esc(t("fDay", { day: dayName(f.day), acc: f.acc, rest: f.rest })) + "</li>";
        if (f.kind === "class") return "<li><b>" + esc(t("fClass", { sec: secOf(f.classId), k: f.inWeak, of: f.of })) + "</b> " + esc(t("fClassNext", { sec: secOf(f.classId) })) + "</li>";
        return "";
      })
      .join("");
    const missing = tt.missing
      .map((m) =>
        m.kind === "timetable"
          ? '<div class="callout soft">' + esc(t("missTT", { list: m.classIds.map(secOf).join(", ") })) + " " + m.classIds.map((id) => '<button class="link" data-action="openCourseTab" data-id="' + esc(id) + '" data-ct="timetable">' + esc(t("addTTFor", { sec: secOf(id) })) + "</button>").join(" ") + "</div>"
          : '<div class="callout soft">' + esc(t("missSessions", { have: m.have, need: m.need })) + "</div>"
      )
      .join("");
    const timeHtml =
      '<section class="outline qcard" id="q-time"><div class="outline-head"><h2>' + t("qTime") + '</h2><button class="ghost small" data-action="goSettings">' + icon("clock") + t("bellTimes") + "</button></div>" +
      '<p class="qnote">' + esc(t("qTimeNote", { n: tt.sessions, avg: tt.overall === null ? "–" : tt.overall })) + "</p>" + missing +
      (findings ? '<div class="callout"><ul>' + findings + "</ul></div>" : "") + '<div class="heatwrap">' + grid + "</div></section>";

    return pageHead(t("dashTitle"), esc(t("dashSub", { term: ui.term }))) + tiles + helpHtml + classHtml + timeHtml + '<p class="muted small foot">' + t("dashFoot") + "</p>";
  }

  function viewTimetable(c) {
    const I = window.CPInsights;
    const periods = (S.get().settings.periods && S.get().settings.periods.length ? S.get().settings.periods : I.DEFAULT_PERIODS);
    const has = (d, p) => (c.timetable || []).some((l) => Number(l.day) === d && Number(l.period) === p);
    return (
      '<div class="card"><h2>' + t("ttTitle") + '</h2><p class="muted small">' + t("ttHelp") + '</p><div class="tablewrap"><table class="tt"><tr><th></th>' +
      periods.map((p, i) => "<th>" + t("periodShort", { n: i + 1 }) + '<span class="muted small" dir="ltr">' + esc(p) + "</span></th>").join("") + "</tr>" +
      I.SCHOOL_DAYS.map((d) => "<tr><th>" + t("day" + d) + "</th>" + periods.map((_, i) => '<td><button class="slot' + (has(d, i + 1) ? " on" : "") + '" data-action="ttToggle" data-day="' + d + '" data-period="' + (i + 1) + '" aria-pressed="' + has(d, i + 1) + '" aria-label="' + esc(t("day" + d) + " " + t("periodN", { n: i + 1 })) + '">' + (has(d, i + 1) ? esc(c.section || "✓") : "") + "</button></td>").join("") + "</tr>").join("") +
      '</table></div><p class="small muted" style="margin-top:.6rem">' + t("ttCount", { n: (c.timetable || []).length }) + ' <button class="link" data-action="goSettings">' + t("bellTimes") + "</button></p></div>"
    );
  }

  // ---------- courses ----------
  function viewClasses() {
    const w = S.get();
    const term = Number(ui.term);
    const cards = w.classes
      .map((c) => {
        const n = w.students.filter((s) => s.classId === c.id).length;
        const na = w.assessments.filter((a) => a.classId === c.id && Number(a.term) === term).length;
        return (
          '<button class="ccard" data-action="openClass" data-id="' + esc(c.id) + '"><div class="img" style="' + esc(banner(c)) + '"><span class="code" dir="ltr">' + esc(c.section || "—") + '</span></div><div class="body"><span class="cid">' + esc(t("term") + " " + term + (c.section ? " · " + c.section : "")) + '</span><span class="name">' + esc(c.name) + '</span><span class="meta"><span>' + icon("users") + n + " " + t("students") + "</span><span>" + icon("grades") + na + " " + t("assessmentsShort") + "</span></span></div></button>"
        );
      })
      .join("");
    const form =
      '<details class="card create"' + (w.classes.length ? "" : " open") + "><summary>" + icon("plus") + " " + t("createCourse") + '</summary><div class="row" style="margin-top:.4rem"><div><label>' + t("className") + '</label><input id="newClassName" placeholder="Grade 9 Advanced Math"></div><div><label>' + t("section") + '</label><input id="newClassSection" placeholder="9-1"></div><div class="fit"><button data-action="addClass">' + t("addClass") + "</button></div></div></details>";
    return (
      pageHead(t("coursesTitle"), esc(t("coursesSub", { n: w.classes.length, term }))) +
      form +
      (w.classes.length ? '<div class="grid">' + cards + "</div>" : '<p class="muted">' + t("noClasses") + "</p>")
    );
  }

  const COURSE_TABS = ["content", "gradebook", "register", "timetable"];

  function viewCourse() {
    const w = S.get();
    const c = S.classById(ui.classId);
    const ct = COURSE_TABS.includes(ui.course) ? ui.course : "content";
    const n = S.studentsOf(c.id).length;
    const head =
      '<div class="course-head" style="' + esc(banner(c)) + '"><button class="back small" data-action="backToCourses" title="' + esc(t("allCourses")) + '">' + icon("back") + "<span>" + t("allCourses") + '</span></button><div><div class="cid" dir="auto">' + esc((c.section ? c.section + " · " : "") + t("term") + " " + ui.term) + "</div><h1>" + esc(c.name) + "</h1></div></div>" +
      '<nav class="course-tabs">' + COURSE_TABS.map((k) => '<button data-action="courseTab" data-ct="' + k + '" class="' + (ct === k ? "on" : "") + '">' + t("ct_" + k) + "</button>").join("") + "</nav>";
    if (ct === "gradebook") return head + viewGrades(true);
    if (ct === "register") return head + viewRegister(c);
    if (ct === "timetable") return head + viewTimetable(c);
    const as = S.assessmentsOf(c.id, ui.term);
    const pass = Number(w.settings.passMark) || 60;
    const details =
      '<aside class="details"><h2>' + t("detailsActions") + "</h2>" +
      '<button class="it" data-action="courseTab" data-ct="register">' + icon("users") + "<div><b>" + t("ct_register") + "</b><span>" + n + " " + t("students") + "</span></div></button>" +
      '<div class="it">' + icon("calendar") + '<div style="flex:1"><b>' + t("term") + '</b><select data-change="pickTerm" aria-label="' + esc(t("term")) + '">' + [1, 2, 3].map((x) => '<option value="' + x + '"' + (x === Number(ui.term) ? " selected" : "") + ">" + t("term") + " " + x + "</option>").join("") + "</select></div></div>" +
      '<button class="it" data-action="courseTab" data-ct="timetable">' + icon("calendar") + "<div><b>" + t("ct_timetable") + "</b><span>" + t("ttCount", { n: (c.timetable || []).length }) + "</span></div></button>" +
      '<button class="it" data-action="tab" data-tab="live">' + icon("live") + "<div><b>" + t("startLiveSession") + "</b><span>" + t("startLiveHint") + "</span></div></button>" +
      '<button class="it" data-action="courseTab" data-ct="gradebook">' + icon("grades") + "<div><b>" + t("ct_gradebook") + "</b><span>" + as.length + " " + t("assessmentsShort") + "</span></div></button>" +
      '<button class="it" data-action="exportCsv">' + icon("download") + "<div><b>" + t("exportShort") + "</b><span>" + t("exportShortHint") + "</span></div></button>" +
      '<div class="sep"></div><button class="it danger" data-action="delClass">' + icon("trash") + "<div><b>" + t("deleteClass") + "</b></div></button></aside>";
    const acts = w.activities.length
      ? w.activities
          .map(
            (a) =>
              '<div class="item"><span class="ico">' + icon("activities") + '</span><div class="txt"><b data-action="editActivity" data-id="' + esc(a.id) + '">' + esc(a.title) + "</b><span>" + t("phase_" + (a.phase || "check")) + " · " + a.questions.length + " " + t("questions") + '</span></div><div class="acts"><button class="small" data-action="launchActivity" data-id="' + esc(a.id) + '">' + icon("play") + t("launch") + '</button><button class="ghost small" data-action="editActivity" data-id="' + esc(a.id) + '">' + t("edit") + "</button></div></div>"
          )
          .join("")
      : '<p class="empty">' + t("noActivities") + "</p>";
    const assess = as.length
      ? as
          .map((a) => {
            const vals = S.studentsOf(c.id).map((s) => S.mark(a.id, s.id)).filter((m) => m !== undefined && m !== "");
            const avg = vals.length ? (vals.reduce((x, y) => x + Number(y), 0) / vals.length / (Number(a.max) || 100)) * 100 : null;
            const chip = avg === null ? '<span class="chip">' + t("noMarks") + "</span>" : '<span class="chip ' + (avg < pass ? "bad" : "ok") + '">' + t("classAvg") + " " + avg.toFixed(0) + "%</span>";
            return '<div class="item"><span class="ico amber">' + icon("doc") + '</span><div class="txt"><b data-action="courseTab" data-ct="gradebook">' + esc(a.name) + "</b><span>" + t("cat_" + a.category) + " · " + t("maxMark") + " " + esc(a.max) + " · " + vals.length + "/" + n + " " + t("marked") + '</span></div><div class="acts">' + chip + "</div></div>";
          })
          .join("")
      : '<p class="empty">' + t("noAssessments") + "</p>";
    const outline =
      '<section class="outline"><div class="outline-head"><h2>' + t("courseContent") + '</h2><button class="small" data-action="newActivity">' + icon("plus") + t("newActivity") + "</button></div>" +
      '<div class="folder">' + icon("folder") + t("folderActivities") + "</div>" + acts +
      '<div class="folder">' + icon("folder") + esc(t("folderAssessments", { n: ui.term })) + "</div>" + assess + "</section>";
    return head + '<div class="course-layout">' + details + outline + "</div>";
  }

  function viewRegister(c) {
    const list = S.studentsOf(c.id);
    return (
      '<div class="card"><h2>' + t("ct_register") + " · " + list.length + " " + t("students") + "</h2>" +
      '<div class="row"><div><label>' + t("studentId") + '</label><input id="newSid"></div><div><label>' + t("studentName") + '</label><input id="newSname"></div><div class="fit"><button data-action="addStudent">' + t("addStudent") + "</button></div></div>" +
      (list.length
        ? '<ul class="list" style="margin-top:.8rem">' + list.map((s) => '<li><span class="avatar sm">' + esc((s.name || "?").trim().charAt(0)) + '</span><span class="muted small" style="min-width:6rem" dir="ltr">' + esc(s.sid) + '</span><span class="grow">' + esc(s.name) + '</span><button class="ghost small" data-action="delStudent" data-id="' + esc(s.id) + '">' + t("remove") + "</button></li>").join("") + "</ul>"
        : '<p class="muted" style="margin-top:.6rem">' + t("noStudents") + "</p>") +
      '<details style="margin-top:1rem"><summary>' + t("pasteRoster") + '</summary><p class="muted small">' + t("pasteHelp") + '</p><textarea id="roster" rows="6" placeholder="7840101, Ahmed S.\n7840102, Omar K."></textarea><p style="margin-top:.5rem"><button data-action="importRoster">' + t("importRoster") + "</button></p></details>" +
      '<p class="muted small" style="margin-top:.8rem">' + t("privacy") + "</p></div>"
    );
  }

  // ---------- gradebook ----------
  function viewGrades(inCourse) {
    const w = S.get();
    const c = S.classById(ui.classId);
    const top = inCourse ? "" : pageHead(t("gradesTitle"), esc(t("gradesSub")));
    if (!c) return top + '<div class="card">' + t("pickClass") + "</div>";
    const pass = Number(w.settings.passMark) || 60;
    const list = S.studentsOf(c.id).sort((a, b) => String(a.sid).localeCompare(String(b.sid), undefined, { numeric: true }));
    const as = S.assessmentsOf(c.id, ui.term);
    const cats = ["ca", "quiz", "project", "ssa", "eot", "other"];
    let html =
      top + '<div class="card"><div class="row">' + (inCourse ? "" : "<div><label>" + t("class") + "</label>" + classSelect() + "</div>") + '<div style="flex:0 1 220px"><label>' + t("term") + '</label><select data-change="pickTerm">' +
      [1, 2, 3].map((n) => '<option value="' + n + '"' + (n === Number(ui.term) ? " selected" : "") + ">" + t("term") + " " + n + "</option>").join("") +
      "</select></div></div>" +
      '<details style="margin-top:.8rem"><summary>' + icon("plus") + " " + t("addAssessment") + '</summary><div class="row" style="margin-top:.2rem"><div><label>' + t("assessmentName") + '</label><input id="newAName" placeholder="Quiz 3 (SBQ)"></div><div><label>' + t("category") + '</label><select id="newACat">' +
      cats.map((k) => '<option value="' + k + '">' + t("cat_" + k) + "</option>").join("") +
      '</select></div><div style="flex:0 1 110px"><label>' + t("maxMark") + '</label><input id="newAMax" type="number" min="1" value="100"></div><div class="fit"><button data-action="addAssessment">' + t("addAssessment") + "</button></div></div></details></div>";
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
    const items = w.activities
      .map(
        (a) =>
          '<div class="item"><span class="ico">' + icon("activities") + '</span><div class="txt"><b data-action="editActivity" data-id="' + esc(a.id) + '">' + esc(a.title) + "</b><span>" + t("phase_" + (a.phase || "check")) + " · " + a.questions.length + " " + t("questions") + '</span></div><div class="acts"><button class="small" data-action="launchActivity" data-id="' + esc(a.id) + '">' + icon("play") + t("launch") + '</button><button class="ghost small" data-action="editActivity" data-id="' + esc(a.id) + '">' + t("edit") + '</button><button class="ghost small" data-action="dupActivity" data-id="' + esc(a.id) + '">' + t("duplicate") + '</button><button class="danger small" data-action="delActivity" data-id="' + esc(a.id) + '">' + t("del") + "</button></div></div>"
      )
      .join("");
    return (
      pageHead(t("bankTitle"), esc(t("bankSub")), '<button data-action="newActivity">' + icon("plus") + t("newActivity") + "</button>") +
      '<section class="outline"><div class="folder">' + icon("folder") + t("folderActivities") + " · " + w.activities.length + "</div>" +
      (w.activities.length ? items : '<p class="empty">' + t("noActivities") + "</p>") + "</section>"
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
      pageHead(a.id ? t("editActivity") : t("newActivity"), esc(t("editorSub"))) +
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

  async function startLive(activityId, classId) {
    const a = S.get().activities.find((x) => x.id === activityId);
    if (!a) return;
    if (location.protocol === "file:" || !liveAvailable()) return toast(t("liveOffline"));
    try {
      const j = await window.CPLive.api.create(a);
      const saved = { code: j.code, hostToken: j.hostToken, mode: window.CPLive.mode, activityId: a.id, title: a.title, classId: classId || "", startedAt: new Date().toISOString(), savedReport: false };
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
      w.reports.unshift({ id: S.uid(), code: st.code, title: st.title, activityId: ui.live.activityId, classId: ui.live.classId || "", startedAt: ui.live.startedAt || "", date: new Date().toISOString(), report: st.report });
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
    const top = pageHead(t("liveTitle"), esc(t("liveSub")));
    if (!ui.live && !liveAvailable()) return top + '<div class="card"><p class="muted">' + t("liveOffline") + "</p></div>";
    if (!ui.live) {
      if (!w.activities.length) return top + '<div class="card">' + t("noActivities") + "</div>";
      return (
        top + '<div class="card"><h2>' + t("chooseActivity") + '</h2><div class="row"><div><label>' + t("chooseActivity") + '</label><select id="liveActivity">' +
        w.activities.map((a) => '<option value="' + esc(a.id) + '">' + esc(a.title) + " (" + a.questions.length + ")</option>").join("") +
        '</select></div><div><label>' + t("liveWithClass") + '</label><select id="liveClass"><option value="">' + t("noClassPicked") + "</option>" +
        w.classes.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === ui.classId ? " selected" : "") + ">" + esc(classLabel(c)) + "</option>").join("") +
        '</select></div><div class="fit"><button data-action="startLive">' + t("start") + "</button></div></div></div>"
      );
    }
    const st = ui.live.state;
    if (!st) return '<div class="card">…</div>';
    const players = st.players || [];
    let html = pageHead(st.title || t("liveTitle"), "");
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
    const top = pageHead(t("tabReports"), esc(t("reports")));
    if (!w.reports.length) return top + '<div class="card"><p class="muted">' + t("noReports") + "</p></div>";
    return top + w.reports.map((r) => reportHtml(r, false)).join("");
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
      pageHead(t("settings"), "") +
      '<div class="card"><h2>' + t("general") + '</h2><div class="row"><div><label>' + t("language") + '</label><select data-change="lang"><option value="en"' + (lang() === "en" ? " selected" : "") + '>English</option><option value="ar"' + (lang() === "ar" ? " selected" : "") + '>العربية</option></select></div><div><label>' + t("currentTerm") + '</label><select data-change="curTerm">' +
      [1, 2, 3].map((n) => '<option value="' + n + '"' + (n === Number(w.settings.currentTerm) ? " selected" : "") + ">" + t("term") + " " + n + "</option>").join("") +
      '</select></div><div><label>' + t("passMark") + '</label><input type="number" min="0" max="100" value="' + esc(w.settings.passMark) + '" data-change="passMark"></div></div></div>' +
      '<div class="card" id="bellTimes"><h2>' + t("bellTimes") + '</h2><p class="muted small">' + t("bellHelp") + '</p><div class="bells">' +
      window.CPInsights.DEFAULT_PERIODS.map((d, i) => {
        const v = (w.settings.periods && w.settings.periods[i]) || d;
        return '<label>' + t("periodN", { n: i + 1 }) + '<input type="time" value="' + esc(v) + '" data-change="bellTime" data-i="' + i + '"></label>';
      }).join("") + "</div></div>" +
      '<div class="card"><h2>' + t("account") + "</h2>" + account + "</div>" +
      '<div class="card"><h2>' + t("backup") + '</h2><div class="row"><div class="fit"><button class="ghost" data-action="exportJson">' + t("exportJson") + '</button></div><div class="fit"><label class="btn ghost" style="margin:0;font-weight:600">' + t("importJson") + '<input type="file" accept="application/json,.json" data-change="importJson" class="hidden"></label></div></div>' +
      '<div class="row" style="margin-top:1rem"><div class="fit"><button class="danger" data-action="startEmpty">' + t("startEmpty") + '</button></div><div class="fit"><button class="ghost" data-action="resetDemo">' + t("resetDemo") + "</button></div></div></div>"
    );
  }

  function goBank() {
    ui.tab = "activities";
    ui.course = null;
    sessionStorage.setItem("cp.tab", ui.tab);
  }

  // ---------- events ----------
  const actions = {
    tab(el) {
      ui.tab = el.dataset.tab;
      ui.course = null;
      sessionStorage.setItem("cp.tab", ui.tab);
      render();
    },
    openClass(el) {
      ui.classId = el.dataset.id;
      ui.course = "content";
      render();
    },
    backToCourses() {
      ui.course = null;
      render();
    },
    courseTab(el) {
      ui.course = el.dataset.ct;
      render();
    },
    addClass() {
      const name = $("#newClassName").value.trim();
      const section = $("#newClassSection").value.trim();
      if (!name && !section) return;
      const colors = ["#6c3ce9", "#00a6a6", "#e21b3c", "#d89e00", "#26890c", "#1368ce"];
      const id = S.uid();
      ui.classId = id;
      ui.course = "register";
      S.update((w) => w.classes.push({ id, name: name || section, section, color: colors[w.classes.length % colors.length] }));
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
      ui.course = null;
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
      goBank();
      ui.editing = { id: null, title: "", phase: "check", questions: [blankQuestion("mcq")] };
      render();
    },
    editActivity(el) {
      const a = S.get().activities.find((x) => x.id === el.dataset.id);
      if (!a) return;
      goBank();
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
      startLive(el.dataset.id, ui.tab === "classes" && ui.course ? ui.classId : "");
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
      startLive($("#liveActivity").value, $("#liveClass") ? $("#liveClass").value : "");
    },
    ttToggle(el) {
      const day = Number(el.dataset.day);
      const period = Number(el.dataset.period);
      S.update((w) => {
        const c = w.classes.find((x) => x.id === ui.classId);
        if (!c) return;
        const tt = Array.isArray(c.timetable) ? c.timetable : [];
        const i = tt.findIndex((l) => Number(l.day) === day && Number(l.period) === period);
        if (i >= 0) tt.splice(i, 1);
        else tt.push({ day, period });
        c.timetable = tt.sort((a, b) => a.day - b.day || a.period - b.period);
      });
    },
    goSettings() {
      ui.tab = "settings";
      ui.course = null;
      sessionStorage.setItem("cp.tab", ui.tab);
      render();
    },
    openCourseTab(el) {
      ui.tab = "classes";
      ui.classId = el.dataset.id;
      ui.course = el.dataset.ct || "content";
      sessionStorage.setItem("cp.tab", ui.tab);
      render();
    },
    jump(el) {
      const t = document.getElementById(el.dataset.target);
      if (t && t.scrollIntoView) t.scrollIntoView({ behavior: "smooth", block: "start" });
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
    bellTime(el) {
      const i = Number(el.dataset.i);
      if (!/^\d{1,2}:\d{2}$/.test(el.value)) return;
      S.update((w) => {
        const p = (w.settings.periods && w.settings.periods.length ? w.settings.periods : window.CPInsights.DEFAULT_PERIODS).slice();
        p[i] = el.value;
        w.settings.periods = p;
      });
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
  if (!TABS.includes(ui.tab)) ui.tab = "home";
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
