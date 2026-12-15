"use strict";
// Student side of a live session: join with a code, answer on any device.
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = window.cpEsc;
  let lang = localStorage.getItem("cp.join.lang") || ((navigator.language || "").startsWith("ar") ? "ar" : "en");
  const t = (k, v) => window.cpT(lang, k, v);
  const params = new URLSearchParams(location.search);
  let me = null; // { code, playerId, name }
  let st = null;
  let stop = null;
  let sending = false;

  function toast(m) {
    const el = $("#toast");
    el.textContent = m;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2400);
  }

  function shell() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    $("#langBtn").textContent = t("langBtn");
    $("#score").textContent = st ? t("yourScore") + ": " + st.score : "";
  }

  function render() {
    shell();
    const v = $("#view");
    if (!me) {
      v.innerHTML =
        '<div class="card" style="margin-top:1.5rem"><h2>' + t("joinTitle") + "</h2><label>" + t("code") + '</label><input id="code" inputmode="numeric" autocomplete="off" maxlength="7" dir="ltr" style="font-size:1.6rem;letter-spacing:.2em;text-align:center" value="' + esc(params.get("code") || "") + '"><label>' + t("yourName") + '</label><input id="name" maxlength="40" autocomplete="off" value="' + esc(localStorage.getItem("cp.join.name") || "") + '"><p style="margin-top:1rem"><button id="joinBtn" style="width:100%;padding:.9rem;font-size:1.1rem">' + t("joinBtn") + "</button></p></div>";
      $("#joinBtn").onclick = join;
      return;
    }
    if (!st) {
      v.innerHTML = '<div class="card center" style="margin-top:1.5rem">…</div>';
      return;
    }
    if (st.status === "ended") {
      v.innerHTML = '<div class="card center" style="margin-top:1.5rem"><p class="big">' + t("ended") + "</p><p style=\"margin-top:.6rem\">" + t("yourScore") + ": <b>" + st.score + "</b></p>" + (st.rank ? "<p>" + t("rank", { r: st.rank, n: st.players }) + "</p>" : "") + "</div>";
      return;
    }
    if (st.status === "lobby" || !st.question) {
      v.innerHTML = '<div class="card center" style="margin-top:1.5rem"><p class="big">' + t("youreIn") + '</p><p class="muted" style="margin-top:.4rem">' + esc(st.name) + " · " + esc(st.title) + "</p></div>";
      return;
    }
    const q = st.question;
    let body = '<p class="muted small">' + t("questionOf", { i: q.index + 1, n: q.total }) + '</p><h2 style="font-size:1.35rem">' + esc(q.text) + "</h2>";
    if (st.revealed) {
      body += st.answered
        ? '<p class="big center" style="margin:1.2rem 0;color:' + (st.correct ? "var(--ok)" : "var(--hot)") + '">' + (st.correct ? t("rightAns") : t("wrongAns")) + "</p>"
        : '<p class="center muted" style="margin:1.2rem 0">' + t("tooLate") + "</p>";
      if (st.rank) body += '<p class="center">' + t("rank", { r: st.rank, n: st.players }) + "</p>";
    } else if (st.answered) {
      body += '<p class="center muted" style="margin:1.2rem 0">' + t("waitNext") + "</p>";
    } else if (q.type === "mcq") {
      body += '<div class="opts">' + q.options.map((o, i) => '<button data-i="' + i + '">' + esc(o) + "</button>").join("") + "</div>";
    } else {
      body += '<div class="row" style="margin-top:1rem"><div><input id="num" inputmode="decimal" dir="ltr" placeholder="' + esc(t("typeAnswer")) + '" style="font-size:1.3rem"></div><div class="fit"><button id="sendNum">' + t("send") + "</button></div></div>";
    }
    v.innerHTML = '<div class="card" style="margin-top:1rem">' + body + "</div>";
    v.querySelectorAll(".opts button").forEach((b) =>
      b.addEventListener("click", () => {
        b.classList.add("picked");
        answer(Number(b.dataset.i));
      })
    );
    const sn = $("#sendNum");
    if (sn) {
      sn.onclick = () => {
        const val = $("#num").value.trim();
        if (val) answer(val);
      };
      $("#num").addEventListener("keydown", (e) => {
        if (e.key === "Enter") sn.click();
      });
    }
  }

  const live = () => window.CPLive.api;

  async function join() {
    const code = $("#code").value.replace(/\D/g, "");
    const name = $("#name").value.trim();
    if (code.length !== 6 || !name) return;
    try {
      me = await live().join(code, name);
      me.mode = window.CPLive.mode;
      localStorage.setItem("cp.join.name", name);
      sessionStorage.setItem("cp.player", JSON.stringify(me));
      connect();
      render();
    } catch (e) {
      me = null;
      const known = { notFound: "notFound", nameTaken: "nameTaken", ended: "ended" };
      toast(known[e.code] ? t(known[e.code]) : e.code === "failed" ? e.message : t("notFound"));
    }
  }

  function connect() {
    if (stop) stop();
    const mine = me;
    stop = live().watchPlayer(
      mine,
      (state) => {
        if (me !== mine) return;
        st = state;
        render();
        if (st.status === "ended") {
          if (stop) stop();
          sessionStorage.removeItem("cp.player");
        }
      },
      () => {
        if (me !== mine) return;
        if (stop) stop();
        sessionStorage.removeItem("cp.player");
        me = null;
        st = null;
        toast(t("notFound"));
        render();
      }
    );
  }

  async function answer(value) {
    if (sending) return;
    sending = true;
    try {
      await live().answer(me, value);
    } catch (e) {
      if (e.code === "tooLate") toast(t("tooLate"));
      else toast(e.message || "Error");
    } finally {
      sending = false;
    }
  }

  $("#langBtn").addEventListener("click", () => {
    lang = lang === "en" ? "ar" : "en";
    localStorage.setItem("cp.join.lang", lang);
    render();
  });

  try {
    const saved = JSON.parse(sessionStorage.getItem("cp.player") || "null");
    if (saved && (saved.mode || "server") === window.CPLive.mode && (!params.get("code") || params.get("code") === saved.code)) {
      me = saved;
      connect();
    }
  } catch (_) {
    /* ignore */
  }
  render();
})();
