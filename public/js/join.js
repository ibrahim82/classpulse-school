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
  let picked = null; // { index, value } of the answer this device sent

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
    const sc = $("#score");
    sc.textContent = st ? t("yourScore") + ": " + st.score : "";
    sc.classList.toggle("hidden", !st);
  }

  const LETTERS = "ABCDEF";
  const panel = (inner) => '<section class="qpanel">' + inner + "</section>";

  function render() {
    shell();
    const v = $("#view");
    if (!me) {
      v.innerHTML = panel(
        '<div class="qtop"><span>' + t("joinTitle") + '</span></div><div class="qbody"><label for="code">' + t("code") + '</label><input id="code" class="codein" inputmode="numeric" autocomplete="off" maxlength="7" dir="ltr" value="' + esc(params.get("code") || "") + '"><label for="name">' + t("yourName") + '</label><input id="name" maxlength="40" autocomplete="off" value="' + esc(localStorage.getItem("cp.join.name") || "") + '"><button id="joinBtn" class="wide">' + t("joinBtn") + "</button></div>"
      );
      $("#joinBtn").onclick = join;
      return;
    }
    if (!st) {
      v.innerHTML = panel('<div class="qbody center muted">…</div>');
      return;
    }
    const top = (left) => '<div class="qtop"><span>' + left + '</span><span dir="auto">' + esc(st.name || "") + "</span></div>";
    if (st.status === "ended") {
      v.innerHTML = panel(top(esc(st.title || "")) + '<div class="qbody center"><p class="big">' + t("ended") + '</p><p style="margin-top:.6rem">' + t("yourScore") + ": <b>" + st.score + "</b></p>" + (st.rank ? "<p>" + t("rank", { r: st.rank, n: st.players }) + "</p>" : "") + "</div>");
      return;
    }
    if (st.status === "lobby" || !st.question) {
      v.innerHTML = panel(top(esc(st.title || "")) + '<div class="qbody center"><p class="big">' + t("youreIn") + '</p><p class="muted" style="margin-top:.4rem">' + t("waitStart") + "</p></div>");
      return;
    }
    const q = st.question;
    if (!picked || picked.index !== q.index) picked = st.answered ? picked : null;
    const pct = Math.round(((q.index + 1) / Math.max(1, q.total)) * 100);
    let body = "<h2>" + esc(q.text) + "</h2>";
    if (q.type === "mcq") {
      const locked = st.answered || st.revealed;
      body +=
        '<div class="opts">' +
        q.options
          .map((o, i) => {
            const mine = picked && picked.index === q.index && picked.value === i;
            return '<button data-i="' + i + '"' + (locked ? " disabled" : "") + ' class="' + (mine ? "picked" : "") + '"><span class="let">' + LETTERS[i] + "</span><span>" + esc(o) + "</span></button>";
          })
          .join("") +
        "</div>";
    } else if (!st.answered && !st.revealed) {
      body += '<div class="row" style="margin-top:1rem"><div><input id="num" inputmode="decimal" dir="ltr" placeholder="' + esc(t("typeAnswer")) + '" style="font-size:1.3rem"></div><div class="fit"><button id="sendNum">' + t("send") + "</button></div></div>";
    } else if (picked && picked.index === q.index) {
      body += '<p class="muted" style="margin-top:1rem">' + t("yourAnswer") + ': <b dir="ltr">' + esc(picked.value) + "</b></p>";
    }
    if (st.revealed) {
      body += st.answered
        ? '<div class="result ' + (st.correct ? "ok" : "bad") + '"><span class="big">' + (st.correct ? t("rightAns") : t("wrongAns")) + "</span></div>"
        : '<div class="result wait">' + t("tooLate") + "</div>";
      if (st.rank) body += '<p class="center muted">' + t("rank", { r: st.rank, n: st.players }) + "</p>";
    } else if (st.answered) {
      body += '<div class="result wait">' + t("waitNext") + "</div>";
    }
    v.innerHTML = panel(top(t("questionOf", { i: q.index + 1, n: q.total })) + '<div class="progress"><i style="width:' + pct + '%"></i></div><div class="qbody">' + body + "</div>");
    v.querySelectorAll(".opts button:not([disabled])").forEach((b) =>
      b.addEventListener("click", () => {
        v.querySelectorAll(".opts button").forEach((x) => x.classList.remove("picked"));
        b.classList.add("picked");
        picked = { index: q.index, value: Number(b.dataset.i) };
        answer(Number(b.dataset.i));
      })
    );
    const sn = $("#sendNum");
    if (sn) {
      sn.onclick = () => {
        const val = $("#num").value.trim();
        if (!val) return;
        picked = { index: q.index, value: val };
        answer(val);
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
