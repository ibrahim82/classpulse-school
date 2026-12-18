"use strict";
// Teacher dashboard insights, worked out from data ClassPulse already holds:
// live session reports, the gradebook, class rosters and each course's
// weekly timetable. Pure functions: they read a workspace and return plain
// objects, so they run the same in the browser and in tests.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CPInsights = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const DAY = 24 * 60 * 60 * 1000;
  // School days, Monday (1) to Friday (5), as Date.getDay() numbers them.
  const SCHOOL_DAYS = [1, 2, 3, 4, 5];
  // Default bell times: the start of each period. Teachers can change them.
  const DEFAULT_PERIODS = ["07:30", "08:20", "09:10", "10:20", "11:10", "12:00", "12:50", "13:40"];

  const pct = (c, t) => (t ? (c / t) * 100 : null);
  const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const norm = (s) => String(s || "").trim().toLowerCase();
  const minutes = (hhmm) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };

  function periodsOf(w) {
    const p = w.settings && Array.isArray(w.settings.periods) ? w.settings.periods.filter((x) => minutes(x) !== null) : [];
    return p.length ? p : DEFAULT_PERIODS;
  }

  // Which period (1-based) a moment falls in, or 0 if before school / after it.
  function periodAt(date, periods) {
    const m = date.getHours() * 60 + date.getMinutes();
    const starts = periods.map(minutes);
    let found = 0;
    starts.forEach((s, i) => {
      if (m >= s) found = i + 1;
    });
    if (!found) return 0;
    // A period lasts until the next one starts, or 50 minutes for the last one.
    const end = found < starts.length ? starts[found] : starts[found - 1] + 50;
    return m < end + 15 ? found : 0; // a little slack for sessions that end late
  }

  // The class a session was run with: the one it was started from, or else
  // the class whose register matches most of the names that joined.
  function classOfReport(r, w) {
    if (r.classId && w.classes.some((c) => c.id === r.classId)) return r.classId;
    const names = ((r.report && r.report.results) || []).map((x) => norm(x.name));
    if (!names.length) return null;
    let best = null;
    let bestN = 0;
    w.classes.forEach((c) => {
      const roster = new Set(w.students.filter((s) => s.classId === c.id).map((s) => norm(s.name)));
      const n = names.filter((x) => roster.has(x)).length;
      if (n > bestN) {
        best = c.id;
        bestN = n;
      }
    });
    return bestN >= Math.max(2, Math.ceil(names.length / 2)) ? best : null;
  }

  function sessions(w) {
    return (w.reports || [])
      .filter((r) => r && r.report && Array.isArray(r.report.results))
      .map((r) => {
        const when = new Date(r.startedAt || r.date);
        const results = r.report.results;
        const c = results.reduce((a, x) => a + (Number(x.correct) || 0), 0);
        const t = results.reduce((a, x) => a + (Number(x.total) || 0), 0);
        return { r, classId: classOfReport(r, w), when, acc: pct(c, t), results };
      })
      .filter((s) => !isNaN(s.when));
  }

  function assessmentPct(w, a, studentId) {
    const m = w.marks[a.id] ? w.marks[a.id][studentId] : undefined;
    if (m === undefined || m === "" || !Number.isFinite(Number(m))) return null;
    return (Number(m) / (Number(a.max) || 100)) * 100;
  }

  // ---------- 1. which students need help this week ----------
  function studentsNeedingHelp(w, now, opts) {
    now = now || new Date();
    const pass = Number(w.settings.passMark) || 60;
    const term = Number((opts && opts.term) || w.settings.currentTerm || 1);
    const since = now.getTime() - 7 * DAY;
    const week = sessions(w).filter((s) => s.when.getTime() >= since && s.when.getTime() <= now.getTime());
    const out = [];
    w.students.forEach((st) => {
      const reasons = [];
      let weight = 0;
      const mine = week.filter((s) => s.classId === st.classId);
      let c = 0;
      let t = 0;
      let joined = 0;
      const misc = new Map();
      mine.forEach((s) => {
        const res = s.results.find((x) => norm(x.name) === norm(st.name));
        if (res) {
          joined++;
          c += Number(res.correct) || 0;
          t += Number(res.total) || 0;
        }
        (s.r.report.groups || []).forEach((g) => {
          if ((g.students || []).some((n) => norm(n) === norm(st.name))) misc.set(g.label, (misc.get(g.label) || 0) + 1);
        });
      });
      const liveAcc = pct(c, t);
      const missed = mine.length - joined;
      if (liveAcc !== null && Math.round(liveAcc) < pass) {
        reasons.push({ kind: "liveLow", value: Math.round(liveAcc), n: joined });
        weight += liveAcc < pass - 20 ? 3 : 2;
      }
      if (missed >= 2) {
        reasons.push({ kind: "missed", n: missed, of: mine.length });
        weight += 2;
      }
      const repeat = [...misc.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1])[0];
      if (repeat) {
        reasons.push({ kind: "misconception", label: repeat[0], n: repeat[1] });
        weight += 1;
      }
      // Gradebook: the latest marked assessment against their own average before it.
      const as = w.assessments.filter((a) => a.classId === st.classId && Number(a.term) === term);
      const series = as.map((a) => ({ a, v: assessmentPct(w, a, st.id) })).filter((x) => x.v !== null);
      if (series.length >= 2) {
        const last = series[series.length - 1];
        const before = mean(series.slice(0, -1).map((x) => x.v));
        if (before - last.v >= 15) {
          reasons.push({ kind: "drop", name: last.a.name, from: Math.round(before), to: Math.round(last.v) });
          weight += 2;
        }
      }
      const avg = series.length ? mean(series.map((x) => x.v)) : null;
      if (avg !== null && Math.round(avg) < pass) {
        reasons.push({ kind: "belowPass", value: Math.round(avg) });
        weight += 2;
      }
      if (weight < 2) return;
      // One clear next step, from the strongest signal.
      let next = "checkIn";
      if (repeat) next = "reteach";
      else if (reasons.some((r) => r.kind === "missed")) next = "catchUp";
      else if (reasons.some((r) => r.kind === "belowPass" || r.kind === "drop")) next = "support";
      out.push({ student: st, classId: st.classId, reasons, weight, next, misconception: repeat ? repeat[0] : null, liveAcc, avg });
    });
    return out.sort((a, b) => b.weight - a.weight || (a.liveAcc === null ? 101 : a.liveAcc) - (b.liveAcc === null ? 101 : b.liveAcc));
  }

  // ---------- 2. which class is quietly falling behind ----------
  function classTrends(w, now, opts) {
    now = now || new Date();
    const pass = Number(w.settings.passMark) || 60;
    const term = Number((opts && opts.term) || w.settings.currentTerm || 1);
    const all = sessions(w);
    const avgOf = (a) => {
      const vals = w.students.filter((s) => s.classId === a.classId).map((s) => assessmentPct(w, a, s.id)).filter((v) => v !== null);
      return mean(vals);
    };
    const rows = w.classes.map((c) => {
      const as = w.assessments.filter((a) => a.classId === c.id && Number(a.term) === term);
      const points = as.map((a) => ({ name: a.name, v: avgOf(a) })).filter((p) => p.v !== null);
      // Gap to the other sections on assessments with the same name.
      const gaps = points.map((p) => {
        const others = w.assessments
          .filter((a) => a.classId !== c.id && Number(a.term) === term && norm(a.name) === norm(p.name))
          .map(avgOf)
          .filter((v) => v !== null);
        return others.length ? p.v - mean(others) : null;
      });
      const gapNow = gaps.length ? gaps[gaps.length - 1] : null;
      const gapFirst = gaps.find((g) => g !== null);
      const firsts = points.slice(0, Math.max(1, points.length - 2)).map((p) => p.v);
      const lasts = points.slice(-2).map((p) => p.v);
      const trend = points.length >= 3 ? mean(lasts) - mean(firsts) : null;
      const mine = all.filter((s) => s.classId === c.id && s.acc !== null);
      const recent = mine.filter((s) => now - s.when <= 14 * DAY && s.when <= now).map((s) => s.acc);
      const earlier = mine.filter((s) => now - s.when > 14 * DAY && now - s.when <= 42 * DAY).map((s) => s.acc);
      const liveNow = mean(recent);
      const liveBefore = mean(earlier);
      const liveChange = liveNow !== null && liveBefore !== null ? liveNow - liveBefore : null;
      const studs = w.students.filter((s) => s.classId === c.id);
      const below = studs.filter((s) => {
        const v = mean(as.map((a) => assessmentPct(w, a, s.id)).filter((x) => x !== null));
        return v !== null && v < pass;
      }).length;
      const avg = mean(points.map((p) => p.v));
      const signals = [];
      if (trend !== null && trend <= -4) signals.push({ kind: "trend", value: Math.round(trend) });
      if (gapNow !== null && gapNow <= -4 && (gapFirst === undefined || gapFirst === null || gapNow < gapFirst - 2)) signals.push({ kind: "gap", value: Math.round(gapNow) });
      if (liveChange !== null && liveChange <= -8) signals.push({ kind: "live", from: Math.round(liveBefore), to: Math.round(liveNow) });
      let status = "steady";
      if (signals.length) status = avg !== null && avg >= pass ? "quiet" : "behind";
      else if ((trend !== null && trend >= 4) || (liveChange !== null && liveChange >= 8)) status = "improving";
      return {
        classId: c.id,
        avg,
        points,
        trend,
        gapNow,
        liveNow,
        liveBefore,
        liveChange,
        below,
        students: studs.length,
        sessions: mine.length,
        signals,
        status,
      };
    });
    const rank = { behind: 0, quiet: 1, steady: 2, improving: 3 };
    return rows.sort((a, b) => rank[a.status] - rank[b.status] || b.signals.length - a.signals.length);
  }

  // ---------- 3. where the timetable is hurting learning ----------
  function timetableImpact(w, now) {
    now = now || new Date();
    const periods = periodsOf(w);
    const all = sessions(w).filter((s) => s.acc !== null && now - s.when <= 70 * DAY && s.when <= now);
    const cells = {};
    const byPeriod = {};
    const byDay = {};
    all.forEach((s) => {
      const d = s.when.getDay();
      const p = periodAt(s.when, periods);
      if (!p || !SCHOOL_DAYS.includes(d)) return;
      const k = d + "-" + p;
      (cells[k] = cells[k] || { day: d, period: p, accs: [], classes: new Set() }).accs.push(s.acc);
      if (s.classId) cells[k].classes.add(s.classId);
      (byPeriod[p] = byPeriod[p] || []).push(s.acc);
      (byDay[d] = byDay[d] || []).push(s.acc);
    });
    const placed = Object.values(cells).reduce((a, c) => a + c.accs.length, 0);
    const overall = mean([].concat(...Object.values(cells).map((c) => c.accs)));
    const findings = [];
    if (placed >= 6 && overall !== null) {
      // Periods that run well below the rest of the day.
      const periodRows = Object.keys(byPeriod).map((p) => ({ period: Number(p), acc: mean(byPeriod[p]), n: byPeriod[p].length }));
      // Join neighbouring weak periods into one span (e.g. periods 7 to 8).
      const weak = periodRows.filter((r) => r.n >= 2 && r.acc <= overall - 8).sort((a, b) => a.period - b.period);
      const spans = [];
      weak.forEach((r) => {
        const last = spans[spans.length - 1];
        if (last && r.period === last.to + 1) {
          last.to = r.period;
          last.rows.push(r);
        } else spans.push({ from: r.period, to: r.period, rows: [r] });
      });
      spans.forEach((sp) => {
        const accs = [].concat(...sp.rows.map((r) => byPeriod[r.period]));
        const otherAccs = [].concat(...periodRows.filter((r) => r.period < sp.from || r.period > sp.to).map((r) => byPeriod[r.period]));
        findings.push({ kind: "period", from: sp.from, to: sp.to, acc: Math.round(mean(accs)), rest: Math.round(mean(otherAccs) || overall), n: accs.length });
      });
      Object.keys(byDay).forEach((d) => {
        const accs = byDay[d];
        const rest = [].concat(...Object.keys(byDay).filter((x) => x !== d).map((x) => byDay[x]));
        if (accs.length >= 3 && rest.length && mean(accs) <= mean(rest) - 8) findings.push({ kind: "day", day: Number(d), acc: Math.round(mean(accs)), rest: Math.round(mean(rest)), n: accs.length });
      });
      // Classes whose lessons mostly sit in those weak periods.
      const weakSet = new Set([].concat(...spans.map((sp) => sp.rows.map((r) => r.period))));
      w.classes.forEach((c) => {
        const tt = Array.isArray(c.timetable) ? c.timetable : [];
        if (!tt.length || !weakSet.size) return;
        const inWeak = tt.filter((l) => weakSet.has(Number(l.period))).length;
        if (inWeak / tt.length >= 0.5) findings.push({ kind: "class", classId: c.id, inWeak, of: tt.length });
      });
    }
    const missing = [];
    const noTimetable = w.classes.filter((c) => !Array.isArray(c.timetable) || !c.timetable.length).map((c) => c.id);
    if (noTimetable.length) missing.push({ kind: "timetable", classIds: noTimetable });
    if (placed < 6) missing.push({ kind: "sessions", have: placed, need: 6 });
    return {
      periods,
      days: SCHOOL_DAYS,
      cells: Object.values(cells).map((c) => ({ day: c.day, period: c.period, acc: Math.round(mean(c.accs)), n: c.accs.length, classes: [...c.classes] })),
      overall: overall === null ? null : Math.round(overall),
      sessions: placed,
      findings,
      missing,
    };
  }

  return { DEFAULT_PERIODS, SCHOOL_DAYS, periodAt, classOfReport, studentsNeedingHelp, classTrends, timetableImpact };
});
