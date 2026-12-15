// ClassPulse live-session rules, shared by the Node server and the browser
// (the Firebase mode runs them in the teacher's browser). No dependencies.
(function (root) {
  "use strict";

  function cleanText(v, max) {
    return String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
  }

  function sanitizeActivity(a) {
    const qs = Array.isArray(a && a.questions) ? a.questions.slice(0, 50) : [];
    return {
      title: cleanText(a && a.title, 120) || "Activity",
      phase: cleanText(a && a.phase, 30),
      questions: qs.map((q) => {
        const type = q && q.type === "numeric" ? "numeric" : "mcq";
        const out = {
          type,
          text: cleanText(q && q.text, 500),
          seconds: Math.min(Math.max(Number(q && q.seconds) || 30, 5), 600),
        };
        if (type === "mcq") {
          out.options = (Array.isArray(q.options) ? q.options : []).slice(0, 6).map((o) => ({
            text: cleanText(o && o.text, 200),
            correct: !!(o && o.correct),
            misconception: cleanText(o && o.misconception, 120),
          }));
        } else {
          out.answer = Number(q && q.answer);
          out.tolerance = Math.abs(Number(q && q.tolerance) || 0);
          out.misconceptions = (Array.isArray(q.misconceptions) ? q.misconceptions : [])
            .slice(0, 6)
            .map((m) => ({ value: Number(m && m.value), label: cleanText(m && m.label, 120) }))
            .filter((m) => Number.isFinite(m.value) && m.label);
        }
        return out;
      }),
    };
  }

  // What students may see of a question (never the answer key).
  function publicQuestion(q, index, total) {
    if (!q) return null;
    return {
      index,
      total,
      type: q.type,
      text: q.text,
      seconds: q.seconds,
      options: q.type === "mcq" ? q.options.map((o) => o.text) : undefined,
    };
  }

  function isCorrect(q, ans) {
    if (q.type === "mcq") {
      const o = q.options[Number(ans)];
      return !!(o && o.correct);
    }
    const n = Number(ans);
    return Number.isFinite(n) && Math.abs(n - q.answer) <= q.tolerance + 1e-9;
  }

  function misconceptionFor(q, ans) {
    if (q.type === "mcq") {
      const o = q.options[Number(ans)];
      return o && !o.correct ? o.misconception || "" : "";
    }
    const n = Number(ans);
    const m = q.misconceptions.find((x) => Math.abs(x.value - n) < 1e-9);
    return m ? m.label : "";
  }

  function scoreboard(s) {
    return [...s.players.values()]
      .map((p) => ({ name: p.name, score: p.score }))
      .sort((a, b) => b.score - a.score);
  }

  function questionStats(s, qi) {
    const q = s.activity.questions[qi];
    if (!q) return null;
    const answers = [...s.players.values()].map((p) => p.answers[qi]).filter(Boolean);
    const counts = q.type === "mcq" ? q.options.map((_, i) => answers.filter((a) => Number(a.value) === i).length) : null;
    const correct = answers.filter((a) => a.correct).length;
    return { answered: answers.length, correct, counts };
  }

  function hostState(s) {
    const q = s.activity.questions[s.current];
    return {
      code: s.code,
      status: s.status,
      title: s.activity.title,
      current: s.current,
      total: s.activity.questions.length,
      question: q || null,
      revealed: s.revealed,
      players: [...s.players.values()].map((p) => ({ name: p.name, score: p.score, answered: !!p.answers[s.current] })),
      stats: questionStats(s, s.current),
      leaderboard: scoreboard(s).slice(0, 10),
      report: s.status === "ended" ? sessionReport(s) : null,
    };
  }

  function playerState(s, p) {
    const q = s.activity.questions[s.current];
    const mine = p.answers[s.current];
    const out = {
      code: s.code,
      status: s.status,
      title: s.activity.title,
      name: p.name,
      score: p.score,
      question: s.status === "question" ? publicQuestion(q, s.current, s.activity.questions.length) : null,
      answered: !!mine,
      revealed: s.revealed,
    };
    if (s.revealed && mine) out.correct = mine.correct;
    if (s.revealed || s.status === "ended") {
      const board = scoreboard(s);
      out.rank = board.findIndex((r) => r.name === p.name) + 1;
      out.players = board.length;
    }
    return out;
  }

  // Groups students by the misconception behind their wrong answers.
  function sessionReport(s) {
    const groups = new Map();
    const perQuestion = s.activity.questions.map((q, qi) => {
      const st = questionStats(s, qi);
      return { text: q.text, answered: st.answered, correct: st.correct };
    });
    for (const p of s.players.values()) {
      s.activity.questions.forEach((q, qi) => {
        const a = p.answers[qi];
        if (!a || a.correct) return;
        const label = a.misconception || "Unlabelled error";
        if (!groups.has(label)) groups.set(label, { label, students: new Set(), questions: new Set() });
        const g = groups.get(label);
        g.students.add(p.name);
        g.questions.add(qi + 1);
      });
    }
    return {
      players: s.players.size,
      perQuestion,
      groups: [...groups.values()]
        .map((g) => ({ label: g.label, students: [...g.students].sort(), questions: [...g.questions] }))
        .sort((a, b) => b.students.length - a.students.length),
      results: [...s.players.values()]
        .map((p) => ({
          name: p.name,
          score: p.score,
          correct: p.answers.filter((a) => a && a.correct).length,
          total: s.activity.questions.length,
        }))
        .sort((a, b) => b.score - a.score),
    };
  }

  // Points for one answer: 500 for a right answer plus up to 500 for speed.
  function pointsFor(q, correct, elapsedSeconds) {
    if (!correct) return 0;
    const speed = Math.max(0, 1 - Math.max(0, elapsedSeconds) / q.seconds);
    return Math.round(500 + 500 * speed);
  }

  const api = {
    cleanText,
    sanitizeActivity,
    publicQuestion,
    isCorrect,
    misconceptionFor,
    scoreboard,
    questionStats,
    hostState,
    playerState,
    sessionReport,
    pointsFor,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CPLiveCore = api;
})(typeof window !== "undefined" ? window : this);
