"use strict";
// Checks the teacher dashboard insights on a small, hand-made workspace.
const assert = require("assert");
const I = require("../public/js/insights.js");

const now = new Date(2026, 11, 17, 15, 0); // Thursday 17 Dec 2026, 3 PM
const at = (daysAgo, hh, mm) => {
  const d = new Date(now);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
};
const names = ["Amna", "Bushra", "Dana", "Eman", "Fatima", "Hind"];
const classes = [
  { id: "a", name: "Math", section: "9-1", timetable: [{ day: 1, period: 1 }, { day: 3, period: 2 }] },
  { id: "b", name: "Math", section: "9-2", timetable: [{ day: 2, period: 7 }, { day: 4, period: 8 }] },
];
const students = [];
classes.forEach((c) => names.forEach((n, i) => students.push({ id: c.id + i, classId: c.id, sid: String(i), name: n })));

// Live sessions: class a in the morning does well; class b late in the day does
// worse, and worse again in the last two weeks. Hind in class a struggles this
// week and repeats one mistake; Eman in class a misses this week's sessions.
const reports = [];
function session(classId, when, accFor, groups) {
  const results = names
    .filter((n) => !(classId === "a" && n === "Eman" && new Date(when) > new Date(now - 7 * 864e5)))
    .map((n) => {
      const correct = accFor(n);
      return { name: n, score: correct * 500, correct, total: 4 };
    });
  reports.push({ id: String(reports.length), classId, date: when, title: "t", report: { results, groups: groups || [] } });
}
for (let wk = 5; wk >= 0; wk--) {
  const recent = wk < 2;
  // Monday P1 and Wednesday P2 for class a
  session("a", at(wk * 7 + 3, 7, 50), (n) => (n === "Hind" && wk === 0 ? 1 : 3), wk === 0 ? [{ label: "Sign error", students: ["Hind"], questions: [1] }] : []);
  session("a", at(wk * 7 + 1, 8, 40), (n) => (n === "Hind" && wk === 0 ? 1 : 3), wk === 0 ? [{ label: "Sign error", students: ["Hind"], questions: [2] }] : []);
  // Tuesday P7 and Thursday P8 for class b
  const bAcc = (n) => (recent ? (n === "Amna" ? 1 : 2) : n === "Amna" || n === "Bushra" ? 3 : 2);
  session("b", at(wk * 7 + 2, 13, 10), bAcc);
  session("b", at(wk * 7 + 0, 14, 0), bAcc);
}

// Gradebook: class b slips across the term but stays above the pass mark.
const assessments = [];
const marks = {};
["Quiz 1", "CA", "Project", "Quiz 2"].forEach((name, pi) => {
  classes.forEach((c) => {
    const a = { id: c.id + "x" + pi, classId: c.id, term: 2, name, category: "quiz", max: 100 };
    assessments.push(a);
    marks[a.id] = {};
    students
      .filter((s) => s.classId === c.id)
      .forEach((s) => {
        let v = 80;
        if (c.id === "b") v = 80 - pi * 5;
        if (c.id === "a" && s.name === "Dana" && pi === 3) v = 50;
        marks[a.id][s.id] = v;
      });
  });
});

const w = { settings: { passMark: 60, currentTerm: 2 }, classes, students, assessments, marks, activities: [], reports };

// periods
assert.strictEqual(I.periodAt(new Date(2026, 0, 5, 7, 50), I.DEFAULT_PERIODS), 1);
assert.strictEqual(I.periodAt(new Date(2026, 0, 5, 14, 0), I.DEFAULT_PERIODS), 8);
assert.strictEqual(I.periodAt(new Date(2026, 0, 5, 6, 0), I.DEFAULT_PERIODS), 0);
assert.strictEqual(I.periodAt(new Date(2026, 0, 5, 16, 0), I.DEFAULT_PERIODS), 0);

// a session without a class is matched to the class whose register fits
assert.strictEqual(I.classOfReport({ report: { results: [{ name: "amna " }, { name: "Dana" }, { name: "Zed" }] } }, w), "a");

// 1. students who need help this week
const help = I.studentsNeedingHelp(w, now);
const byName = (n, c) => help.find((h) => h.student.name === n && h.classId === c);
const hind = byName("Hind", "a");
assert.ok(hind, "Hind needs help");
assert.ok(hind.reasons.some((r) => r.kind === "liveLow" && r.value === 25));
assert.ok(hind.reasons.some((r) => r.kind === "misconception" && r.label === "Sign error"));
assert.strictEqual(hind.next, "reteach");
const eman = byName("Eman", "a");
assert.ok(eman && eman.reasons.some((r) => r.kind === "missed" && r.n === 2), "Eman missed both sessions");
const dana = byName("Dana", "a");
assert.ok(dana && dana.reasons.some((r) => r.kind === "drop" && r.to === 50 && r.from === 80), "Dana dropped on Quiz 2");
assert.ok(!byName("Amna", "a"), "Amna is fine");
assert.strictEqual(help[0].student.name, "Hind");

// 2. class quietly falling behind
const trends = I.classTrends(w, now);
assert.strictEqual(trends[0].classId, "b");
assert.strictEqual(trends[0].status, "quiet");
const kinds = trends[0].signals.map((s) => s.kind).sort();
assert.deepStrictEqual(kinds, ["gap", "live", "trend"]);
assert.strictEqual(trends.find((r) => r.classId === "a").status, "steady");

// 3. timetable
const tt = I.timetableImpact(w, now);
const period = tt.findings.find((f) => f.kind === "period");
assert.ok(period && period.from === 7 && period.to === 8, "late periods flagged");
assert.ok(period.acc < period.rest);
assert.ok(tt.findings.some((f) => f.kind === "class" && f.classId === "b" && f.inWeak === 2 && f.of === 2));
assert.deepStrictEqual(tt.missing, []);

// missing data is reported, not guessed
const bare = Object.assign({}, w, { classes: classes.map((c) => Object.assign({}, c, { timetable: [] })), reports: reports.slice(0, 3) });
const tb = I.timetableImpact(bare, now);
assert.deepStrictEqual(tb.missing.map((m) => m.kind), ["timetable", "sessions"]);
assert.deepStrictEqual(tb.findings, []);

console.log("insights test passed");
