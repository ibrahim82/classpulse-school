"use strict";
// End-to-end test of a live session against the real server (no deps).
const assert = require("assert");
const http = require("http");
const { server } = require("../server.js");

function sse(url, onData) {
  const req = http.get(url, (res) => {
    let buf = "";
    res.on("data", (c) => {
      buf += c;
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const chunk = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const line = chunk.split("\n").find((l) => l.startsWith("data: "));
        if (line) onData(JSON.parse(line.slice(6)));
      }
    });
  });
  return req;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = "http://127.0.0.1:" + server.address().port;
  const post = (p, b) => fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });

  // static + config
  assert.strictEqual((await fetch(base + "/")).status, 200);
  assert.strictEqual((await fetch(base + "/app")).status, 200);
  assert.strictEqual((await fetch(base + "/join")).status, 200);
  assert.strictEqual((await fetch(base + "/js/app.js")).status, 200);
  assert.strictEqual((await fetch(base + "/../server.js")).status, 404);
  assert.notStrictEqual((await fetch(base + "/%2e%2e/server.js")).status, 200);
  assert.notStrictEqual((await fetch(base + "/..%2fserver.js")).status, 200);
  assert.match(await (await fetch(base + "/config.js")).text(), /CLASSPULSE_CONFIG/);

  const activity = {
    title: "Equations",
    questions: [
      { type: "mcq", text: "3x+5=20", seconds: 30, options: [{ text: "5", correct: true }, { text: "15", misconception: "Forgot to divide" }, { text: "3", misconception: "Guessed" }] },
      { type: "numeric", text: "5x+4=29", seconds: 30, answer: 5, tolerance: 0, misconceptions: [{ value: 25, label: "Forgot to divide" }] },
    ],
  };
  assert.strictEqual((await post("/api/live", { activity: { questions: [] } })).status, 400);
  const created = await (await post("/api/live", { activity })).json();
  assert.match(created.code, /^\d{6}$/);
  const C = created.code;

  let host = null;
  const hreq = sse(base + "/api/live/" + C + "/host?token=" + created.hostToken, (d) => (host = d));
  assert.strictEqual((await fetch(base + "/api/live/" + C + "/host?token=bad")).status, 403);

  const names = ["Ahmed", "Omar", "Saif"];
  const players = [];
  for (const n of names) players.push(await (await post("/api/live/" + C + "/join", { name: n })).json());
  assert.strictEqual((await post("/api/live/" + C + "/join", { name: "ahmed" })).status, 409);
  const pstate = {};
  const preqs = players.map((p) => sse(base + "/api/live/" + C + "/play?player=" + p.playerId, (d) => (pstate[p.name] = d)));
  await wait(150);
  assert.strictEqual(host.players.length, 3);
  assert.strictEqual(pstate.Omar.status, "lobby");

  // no answers in lobby; control needs token
  assert.strictEqual((await post("/api/live/" + C + "/answer", { player: players[0].playerId, value: 0 })).status, 409);
  assert.strictEqual((await post("/api/live/" + C + "/control", { token: "x", op: "next" })).status, 403);

  // Q1
  await post("/api/live/" + C + "/control", { token: created.hostToken, op: "next" });
  await wait(100);
  assert.strictEqual(pstate.Ahmed.question.text, "3x+5=20");
  assert.strictEqual(pstate.Ahmed.question.options.length, 3);
  assert.ok(!JSON.stringify(pstate.Ahmed).includes("correct\":true"), "answer key must not reach students");
  await post("/api/live/" + C + "/answer", { player: players[0].playerId, value: 0 });
  await post("/api/live/" + C + "/answer", { player: players[1].playerId, value: 1 });
  await post("/api/live/" + C + "/answer", { player: players[2].playerId, value: 1 });
  assert.strictEqual((await post("/api/live/" + C + "/answer", { player: players[2].playerId, value: 0 })).status, 409);
  await wait(100);
  assert.deepStrictEqual(host.stats.counts, [1, 2, 0]);
  await post("/api/live/" + C + "/control", { token: created.hostToken, op: "reveal" });
  await wait(100);
  assert.strictEqual(pstate.Ahmed.correct, true);
  assert.strictEqual(pstate.Omar.correct, false);
  assert.ok(pstate.Ahmed.score > 500);

  // Q2 numeric
  await post("/api/live/" + C + "/control", { token: created.hostToken, op: "next" });
  await post("/api/live/" + C + "/answer", { player: players[0].playerId, value: "25" });
  await post("/api/live/" + C + "/answer", { player: players[1].playerId, value: "5" });
  assert.strictEqual((await post("/api/live/" + C + "/answer", { player: players[2].playerId, value: "abc" })).status, 400);
  await post("/api/live/" + C + "/control", { token: created.hostToken, op: "reveal" });
  await post("/api/live/" + C + "/control", { token: created.hostToken, op: "next" }); // past last -> ended
  await wait(150);
  assert.strictEqual(host.status, "ended");
  const rep = host.report;
  const fd = rep.groups.find((g) => g.label === "Forgot to divide");
  assert.deepStrictEqual(fd.students, ["Ahmed", "Omar", "Saif"]);
  assert.deepStrictEqual(fd.questions.sort(), [1, 2]);
  assert.strictEqual(rep.results.find((r) => r.name === "Omar").correct, 1);
  assert.strictEqual(pstate.Saif.status, "ended");
  assert.strictEqual((await post("/api/live/" + C + "/join", { name: "Late" })).status, 409);

  hreq.destroy();
  preqs.forEach((r) => r.destroy());
  server.close();
  console.log("live session test passed");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
