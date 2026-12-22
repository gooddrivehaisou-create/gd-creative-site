// 配達順ナビ：ドライバーのスマホで起きた不具合を自動で知らせる
// ・画面のエラー、地図や部品の読み込み失敗を拾って、管理者のスプレッドシート（「不具合」シート）に送る
// ・住所・名前・メモは送らない。送るのは「エラーの文・どこで・機種」だけ
// ・同じエラーは1日1回まで、1回開くごとに最大5件まで
(function () {
  var VER = "2026-12-22";
  var LOG = "gd-haisoujun-errors";
  var sent = 0, seen = {};
  function url() { return (window.GD_MEMO && window.GD_MEMO.url) || ""; }
  function today() { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  // 住所や電話番号らしいものは消してから送る
  function scrub(t) {
    return String(t || "").slice(0, 300)
      .replace(/[^\s"'「」]*\d+(?:丁目|番地?|号|-)\d*[^\s"'「」]*/g, "＊")
      .replace(/\d{2,4}-?\d{2,4}-?\d{3,4}/g, "＊");
  }
  function report(kind, msg, where) {
    try {
      var key = kind + "|" + msg + "|" + where;
      if (seen[key] || sent >= 5) return;
      seen[key] = true;
      var log = {}; try { log = JSON.parse(localStorage.getItem(LOG)) || {}; } catch (e) {}
      if (log.day !== today()) log = { day: today(), keys: {}, list: [] };
      if (log.keys[key]) return;
      log.keys[key] = 1;
      var rec = { kind: kind, msg: scrub(msg), where: scrub(where), page: location.pathname, ver: VER, ua: navigator.userAgent.slice(0, 160), at: new Date().toISOString() };
      log.list = (log.list || []).concat([rec]).slice(-20);
      try { localStorage.setItem(LOG, JSON.stringify(log)); } catch (e) {}
      sent++;
      if (!url() || !window.fetch) return;
      fetch(url(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ error: rec }), keepalive: true }).catch(function () {});
    } catch (e) {}
  }
  window.GD_REPORT = report;
  window.addEventListener("error", function (ev) {
    var t = ev.target;
    // 地図・文字読み取りの部品が読み込めなかった
    if (t && t !== window && (t.src || t.href)) {
      var u = String(t.src || t.href);
      if (/cyberjapandata/.test(u)) return; // 地図の画像1枚の失敗は電波のせいが多いので数えない
      return report("load", "読み込み失敗", u.split("?")[0]);
    }
    report("error", ev.message || "error", (ev.filename || "").split("/").pop() + ":" + (ev.lineno || 0) + ":" + (ev.colno || 0));
  }, true);
  window.addEventListener("unhandledrejection", function (ev) {
    var r = ev.reason;
    if (r && /Failed to fetch|NetworkError|Load failed|network/i.test(String(r.message || r))) return; // 電波切れは不具合ではない
    report("promise", (r && (r.message || String(r))) || "rejection", (r && r.stack ? String(r.stack).split("\n")[1] || "" : "").trim());
  });
  // 地図の部品が来なかった時（画面が真っ白になる一番多い原因）
  window.addEventListener("load", function () {
    if (!window.L) report("load", "地図の部品（Leaflet）がありません", "leaflet");
    if (!window.HaisoOpt) report("load", "順番計算（opt.js）がありません", "opt.js");
  });
})();
