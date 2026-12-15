"use strict";
// ClassPulse School server: serves the web app and runs live sessions.
// No dependencies: plain Node http + Server-Sent Events.
// Live sessions are kept in memory and expire after a few hours, which is
// fine for a lesson. Saved school data lives in the browser (and optionally
// in Firebase), never on this server.

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT) || 8000;
const PUBLIC_DIR = path.join(__dirname, "public");
const SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const MAX_SESSIONS = 500;
const MAX_PLAYERS = 120;
const MAX_BODY = 200 * 1024;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
};

// ---------- live sessions ----------
/** code -> session */
const sessions = new Map();

function newCode() {
  for (let i = 0; i < 50; i++) {
    const code = String(crypto.randomInt(100000, 1000000));
    if (!sessions.has(code)) return code;
  }
  throw new Error("no free code");
}

const {
  cleanText,
  sanitizeActivity,
  hostState,
  playerState,
  isCorrect,
  misconceptionFor,
  pointsFor,
} = require("./public/js/live-core.js");

function send(stream, data) {
  try {
    stream.write("data: " + JSON.stringify(data) + "\n\n");
  } catch (_) {
    /* closed */
  }
}

function broadcast(s) {
  s.touched = Date.now();
  for (const h of s.hostStreams) send(h, hostState(s));
  for (const p of s.players.values()) for (const st of p.streams) send(st, playerState(s, p));
}

setInterval(() => {
  const now = Date.now();
  for (const [code, s] of sessions) {
    if (now - s.touched > SESSION_TTL_MS) {
      for (const h of s.hostStreams) h.end();
      for (const p of s.players.values()) for (const st of p.streams) st.end();
      sessions.delete(code);
    }
  }
}, 60 * 1000).unref();

// keep SSE connections alive through proxies
setInterval(() => {
  for (const s of sessions.values()) {
    for (const h of s.hostStreams) h.write(": ping\n\n");
    for (const p of s.players.values()) for (const st of p.streams) st.write(": ping\n\n");
  }
}, 25 * 1000).unref();

// ---------- http helpers ----------
function json(res, code, obj) {
  res.writeHead(code, { "Content-Type": TYPES[".json"], "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error("too large"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function sse(res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-store",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write("retry: 3000\n\n");
}

function securityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
}

function configJs() {
  // Public values only: the Firebase web config is meant to be visible in the
  // browser. firestore.rules protects the data.
  let firebase = {};
  try {
    firebase = JSON.parse(process.env.FIREBASE_CONFIG || "{}");
  } catch (_) {
    console.error("FIREBASE_CONFIG is not valid JSON; cloud sync is off");
  }
  const pick = (k) => (typeof firebase[k] === "string" ? firebase[k] : "");
  const cfg = {
    firebase: { apiKey: pick("apiKey"), authDomain: pick("authDomain"), projectId: pick("projectId"), appId: pick("appId") },
    microsoftLogin: process.env.ENABLE_MICROSOFT_LOGIN === "true",
  };
  return "window.CLASSPULSE_CONFIG=" + JSON.stringify(cfg) + ";\n";
}

// ---------- routes ----------
async function api(req, res, url) {
  const parts = url.pathname.split("/").filter(Boolean); // api, live, code?, action?
  if (parts[1] !== "live") return json(res, 404, { error: "not found" });

  // POST /api/live  -> create a session
  if (parts.length === 2 && req.method === "POST") {
    if (sessions.size >= MAX_SESSIONS) return json(res, 503, { error: "busy" });
    const body = await readBody(req);
    const activity = sanitizeActivity(body.activity);
    if (!activity.questions.length) return json(res, 400, { error: "activity has no questions" });
    const code = newCode();
    const hostToken = crypto.randomBytes(18).toString("hex");
    sessions.set(code, {
      code,
      hostToken,
      activity,
      status: "lobby", // lobby | question | ended
      current: -1,
      revealed: false,
      startedAt: 0,
      players: new Map(),
      hostStreams: new Set(),
      touched: Date.now(),
    });
    return json(res, 201, { code, hostToken });
  }

  const code = cleanText(parts[2], 10);
  const s = sessions.get(code);
  if (!s) return json(res, 404, { error: "session not found" });
  const action = parts[3];

  // GET /api/live/:code -> does it exist (for the join screen)
  if (!action && req.method === "GET") return json(res, 200, { code, title: s.activity.title, status: s.status });

  // GET /api/live/:code/host?token=  (SSE)
  if (action === "host" && req.method === "GET") {
    if (url.searchParams.get("token") !== s.hostToken) return json(res, 403, { error: "forbidden" });
    sse(res);
    s.hostStreams.add(res);
    send(res, hostState(s));
    req.on("close", () => s.hostStreams.delete(res));
    return;
  }

  // POST /api/live/:code/control {token, op}
  if (action === "control" && req.method === "POST") {
    const body = await readBody(req);
    if (body.token !== s.hostToken) return json(res, 403, { error: "forbidden" });
    const op = body.op;
    if (op === "next") {
      if (s.current + 1 >= s.activity.questions.length) s.status = "ended";
      else {
        s.current += 1;
        s.status = "question";
        s.revealed = false;
        s.startedAt = Date.now();
      }
    } else if (op === "reveal") {
      if (s.status === "question") s.revealed = true;
    } else if (op === "end") {
      s.status = "ended";
    } else if (op === "kick") {
      const name = cleanText(body.name, 40);
      const p = [...s.players.values()].find((x) => x.name === name);
      if (p) {
        for (const st of p.streams) st.end();
        s.players.delete(p.id);
      }
    } else return json(res, 400, { error: "bad op" });
    broadcast(s);
    return json(res, 200, { ok: true });
  }

  // POST /api/live/:code/join {name} -> {playerId}
  if (action === "join" && req.method === "POST") {
    const body = await readBody(req);
    const name = cleanText(body.name, 40);
    if (!name) return json(res, 400, { error: "name required" });
    if (s.status === "ended") return json(res, 409, { error: "session ended" });
    const taken = [...s.players.values()].some((p) => p.name.toLowerCase() === name.toLowerCase());
    if (taken) return json(res, 409, { error: "name taken" });
    if (s.players.size >= MAX_PLAYERS) return json(res, 409, { error: "session full" });
    const id = crypto.randomBytes(12).toString("hex");
    s.players.set(id, { id, name, score: 0, answers: [], streams: new Set() });
    broadcast(s);
    return json(res, 201, { playerId: id, name });
  }

  // GET /api/live/:code/play?player=  (SSE)
  if (action === "play" && req.method === "GET") {
    const p = s.players.get(url.searchParams.get("player") || "");
    if (!p) return json(res, 403, { error: "unknown player" });
    sse(res);
    p.streams.add(res);
    send(res, playerState(s, p));
    req.on("close", () => p.streams.delete(res));
    return;
  }

  // POST /api/live/:code/answer {player, value}
  if (action === "answer" && req.method === "POST") {
    const body = await readBody(req);
    const p = s.players.get(String(body.player || ""));
    if (!p) return json(res, 403, { error: "unknown player" });
    if (s.status !== "question" || s.revealed) return json(res, 409, { error: "not accepting answers" });
    if (p.answers[s.current]) return json(res, 409, { error: "already answered" });
    const q = s.activity.questions[s.current];
    const value = q.type === "mcq" ? Number(body.value) : Number(String(body.value).replace(",", "."));
    if (q.type === "mcq" && !(value >= 0 && value < q.options.length)) return json(res, 400, { error: "bad option" });
    if (q.type === "numeric" && !Number.isFinite(value)) return json(res, 400, { error: "not a number" });
    const correct = isCorrect(q, value);
    const points = pointsFor(q, correct, (Date.now() - s.startedAt) / 1000);
    p.score += points;
    p.answers[s.current] = { value, correct, misconception: correct ? "" : misconceptionFor(q, value) };
    broadcast(s);
    return json(res, 200, { ok: true });
  }

  return json(res, 404, { error: "not found" });
}

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === "/") rel = "/index.html";
  if (rel === "/app") rel = "/app.html";
  if (rel === "/join") rel = "/join.html";
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403);
    return res.end();
  }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { "Content-Type": TYPES[".html"] });
      return res.end("<!doctype html><title>Not found</title><p>Not found. <a href='/'>ClassPulse School</a></p>");
    }
    const type = TYPES[path.extname(file)] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type, "Cache-Control": type.startsWith("text/html") ? "no-cache" : "public, max-age=300" });
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  securityHeaders(res);
  let url;
  try {
    url = new URL(req.url, "http://localhost");
  } catch (_) {
    res.writeHead(400);
    return res.end();
  }
  try {
    if (url.pathname === "/healthz") return json(res, 200, { ok: true });
    if (url.pathname === "/config.js") {
      res.writeHead(200, { "Content-Type": TYPES[".js"], "Cache-Control": "no-store" });
      return res.end(configJs());
    }
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405);
      return res.end();
    }
    return serveStatic(req, res, url);
  } catch (e) {
    if (!res.headersSent) json(res, 400, { error: "bad request" });
    else res.end();
  }
});

if (require.main === module) {
  server.listen(PORT, () => console.log("ClassPulse School on http://localhost:" + PORT));
}
module.exports = { server, sessions };
