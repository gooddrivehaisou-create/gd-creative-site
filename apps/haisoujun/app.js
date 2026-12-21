// 配達順ナビ：画面と地図。順番の計算そのものは opt.js
(function () {
  var O = window.HaisoOpt;
  var KEY = "gd-haisoujun";
  var $ = function (id) { return document.getElementById(id); };

  var state = load() || { start: null, stops: [], plan: null, seq: 1 };
  state.cfg = state.cfg || { base: null, home: null, returnAt: 1080, buffer: 10 };
  // plan: { ids:[配達先id], rows:{id:{arrive,start,wait,late}}, end, lateCount, at:{lat,lng} }

  // 今日の日付（端末の時刻）。日をまたいだかを見る
  function today() { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function touchDay() { state.day = today(); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function byId(id) { for (var i = 0; i < state.stops.length; i++) if (state.stops[i].id === id) return state.stops[i]; return null; }
  function nowMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; }
  function startMin() {
    var v = $("startTime").value;
    if (v) { var p = v.split(":"); return +p[0] * 60 + +p[1]; }
    return nowMin();
  }
  // 配達中の「今」。出発時刻を先の時間に入れている時（前日に組む等）はそちらを使う
  function liveMin() {
    var v = $("startTime").value;
    return v ? Math.max(nowMin(), startMin()) : nowMin();
  }
  function opts(extra) {
    var o = { speedKmh: +$("speed").value, serviceMin: +$("service").value, startMin: startMin(), bufferMin: state.cfg.buffer };
    for (var k in extra) o[k] = extra[k];
    return o;
  }
  // 時間指定ごとの色の名前（index.html の .s0〜.s6, .sc）
  function slotCls(s) {
    if (s.s == null) return "s0";
    for (var i = 1; i < O.PRESETS.length; i++) if (O.PRESETS[i].s === s.s && O.PRESETS[i].e === s.e) return "s" + i;
    return "sc";
  }
  function renderLegend() {
    var used = {};
    state.stops.forEach(function (s) { used[slotCls(s)] = O.windowLabel(s.s, s.e); });
    var html = O.PRESETS.map(function (p, i) { return '<span class="s' + i + '"><i></i>' + p.label + "</span>"; }).join("");
    if (used.sc) html += '<span class="sc"><i></i>その他の指定</span>';
    html += '<span style="--c:var(--warn)"><i></i>遅れそう</span>';
    $("legend").innerHTML = html;
  }
  function navUrl(s) { return "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" + s.lat.toFixed(6) + "," + s.lng.toFixed(6); }

  // ---------- 地図 ----------
  var map = L.map("map", { zoomControl: false }).setView(state.start ? [state.start.lat, state.start.lng] : [35.775, 139.805], 14);
  L.control.zoom({ position: "bottomleft" }).addTo(map);
  L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png", {
    maxZoom: 18, attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">国土地理院</a>',
  }).addTo(map);
  var layer = L.layerGroup().addTo(map);
  var tapMode = null; // "start" | "add" | null

  function icon(cls, text) {
    var big = /nx/.test(cls) ? 34 : /me/.test(cls) ? 18 : 26;
    return L.divIcon({ className: "", html: '<div class="pin ' + cls + '">' + (text || "") + "</div>", iconSize: [big, big], iconAnchor: [big / 2, big / 2] });
  }

  function drawMap(fit) {
    layer.clearLayers();
    var pts = [];
    [["base", "拠", "拠点"], ["home", "家", "帰る場所"]].forEach(function (k) {
      var p = state.cfg[k[0]];
      if (p) L.marker([p.lat, p.lng], { icon: icon(k[0], k[1]), title: k[2] }).addTo(layer).bindPopup(k[2]);
    });
    if (state.start) {
      L.marker([state.start.lat, state.start.lng], { icon: icon("me"), title: "出発地点", zIndexOffset: 1000 }).addTo(layer);
      pts.push([state.start.lat, state.start.lng]);
    }
    var planNo = {};
    var nextId = null;
    if (state.plan) {
      state.plan.ids.forEach(function (id, i) { planNo[id] = i + 1; });
      nextId = firstTodo();
      var line = [];
      if (state.plan.at) line.push([state.plan.at.lat, state.plan.at.lng]);
      state.plan.ids.forEach(function (id) { var s = byId(id); if (s && s.status === "todo") line.push([s.lat, s.lng]); });
      if (line.length > 1) L.polyline(line, { color: "#d9900f", weight: 4, opacity: .8 }).addTo(layer);
      var dest = state.plan.endKind && state.cfg[state.plan.endKind];
      if (dest && line.length) L.polyline([line[line.length - 1], [dest.lat, dest.lng]], { color: "#d9900f", weight: 3, opacity: .6, dashArray: "6 8" }).addTo(layer);
    }
    state.stops.forEach(function (s) {
      var r = state.plan && state.plan.rows[s.id];
      var cls = slotCls(s) + (s.status !== "todo" ? " done" : (s.id === nextId ? " nx" : "") + (r && r.late > 0 ? " late" : ""));
      if (s.memo) cls += " has-memo";
      var m = L.marker([s.lat, s.lng], {
        icon: icon(cls, planNo[s.id] || ""), title: (s.name || s.address) + (s.memo ? "（" + s.memo + "）" : ""), draggable: !state.plan, zIndexOffset: s.id === nextId ? 900 : 0,
      }).addTo(layer);
      m.bindPopup(function () { return slotPopup(s); }, { minWidth: 220, maxWidth: 260, maxHeight: Math.max(220, map.getSize().y - 70) });
      m.on("dragend", function () { var p = m.getLatLng(); s.lat = p.lat; s.lng = p.lng; save(); });
      pts.push([s.lat, s.lng]);
    });
    if (fit && pts.length) map.fitBounds(pts, { padding: [30, 30], maxZoom: 16 });
  }

  map.on("click", function (e) {
    if (tapMode === "base" || tapMode === "home") {
      setPlace(tapMode, e.latlng.lat, e.latlng.lng, "地図で決めた場所");
      setTap(null);
    } else if (tapMode === "start") {
      setStart(e.latlng.lat, e.latlng.lng, "地図で決めた場所");
      setTap(null);
    } else if (tapMode === "add") {
      var n = state.stops.length + 1;
      touchDay();
      state.stops.push({ id: state.seq++, address: "地図で置いた場所 " + n, lat: e.latlng.lat, lng: e.latlng.lng, s: null, e: null, status: "todo" });
      dropPlan(); save(); renderStops(); drawMap(false);
    }
  });
  function setTap(mode) {
    tapMode = mode;
    $("startTapBtn").classList.toggle("on", mode === "start");
    $("baseTapBtn").classList.toggle("on", mode === "base");
    $("homeTapBtn").classList.toggle("on", mode === "home");
    $("tapAddBtn").classList.toggle("on", mode === "add");
    $("tapAddBtn").textContent = mode === "add" ? "タップ追加をやめる" : "地図をタップして追加";
    map.getContainer().style.cursor = mode ? "crosshair" : "";
  }
  $("startTapBtn").onclick = function () { setTap(tapMode === "start" ? null : "start"); if (tapMode) $("startStatus").textContent = "地図の出発する場所をタップしてください"; };
  $("tapAddBtn").onclick = function () { setTap(tapMode === "add" ? null : "add"); };

  // ---------- 出発地点 ----------
  function setStart(lat, lng, label) {
    state.start = { lat: lat, lng: lng, label: label };
    $("startStatus").textContent = "✓ " + label + "から出発";
    $("startStatus").className = "status";
    save(); drawMap(false);
  }
  function getGps() {
    return new Promise(function (ok, ng) {
      if (!navigator.geolocation) return ng(new Error("この端末では現在地が使えません"));
      navigator.geolocation.getCurrentPosition(function (p) { ok({ lat: p.coords.latitude, lng: p.coords.longitude }); },
        function () { ng(new Error("現在地が取れませんでした。位置情報の許可を確認するか、地図をタップして決めてください。")); },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
    });
  }
  $("gpsBtn").onclick = function () {
    $("startStatus").textContent = "現在地を調べています…";
    getGps().then(function (p) { setStart(p.lat, p.lng, "今いる場所"); map.setView([p.lat, p.lng], 15); })
      .catch(function (e) { $("startStatus").textContent = e.message; $("startStatus").className = "status err"; });
  };

  // ---------- いつもの場所（拠点・帰る場所）と帰りの時間帯 ----------
  var PLACE = { base: "拠点", home: "帰る場所" };
  function setPlace(kind, lat, lng, label) {
    state.cfg[kind] = { lat: lat, lng: lng, label: label };
    dropPlan(); save(); renderPlaces(); drawMap(false);
  }
  function renderPlaces() {
    ["base", "home"].forEach(function (k) {
      var p = state.cfg[k], el = $(k + "Status");
      el.textContent = p ? "✓ 登録済み（" + p.label + "）" : "未設定";
      el.style.color = p ? "var(--ok)" : "var(--muted)";
    });
    $("returnAt").value = String(state.cfg.returnAt);
    $("buffer").value = String(state.cfg.buffer);
    $("ruleBuf").textContent = state.cfg.buffer ? "終わりの" + state.cfg.buffer + "分前" : "指定の終わり";
  }
  $("placeCard").addEventListener("click", function (e) {
    var b = e.target.closest("[data-place]"); if (!b) return;
    var kind = b.dataset.place;
    if (b.dataset.how === "tap") { setTap(tapMode === kind ? null : kind); return; }
    var el = $(kind + "Status"); el.textContent = "現在地を調べています…";
    getGps().then(function (p) { setPlace(kind, p.lat, p.lng, "その時いた場所"); })
      .catch(function (err) { el.textContent = err.message; el.style.color = "var(--warn)"; });
  });
  $("returnAt").onchange = function () { state.cfg.returnAt = +this.value; dropPlan(); save(); };
  $("buffer").onchange = function () { state.cfg.buffer = +this.value; dropPlan(); save(); renderPlaces(); };

  // 【ルール4】終わる方向：帰りの時間帯なら帰る場所、日中は拠点
  function destFor(kind) { return kind && state.cfg[kind] ? { lat: state.cfg[kind].lat, lng: state.cfg[kind].lng } : null; }

  // ---------- 誤配メモの共有（スプレッドシート「誤配メモ（配達順ナビ）」。sheet/Memo.gs） ----------
  // 会社コードはいらない。住所はそのまま送らず、そろえた住所を暗号化（SHA-256）したキーで同じ家を見分ける
  var MEMO_URL = (window.GD_MEMO && window.GD_MEMO.url) || "";
  state.shared = state.shared || { list: [], at: 0 };
  state.memoQueue = state.memoQueue || [];
  if (!state.cfg.me) {
    try { var pr = (JSON.parse(localStorage.getItem("gd-gyomukiroku")) || {}).profile || {}; if (pr.name) state.cfg.me = pr.name; } catch (e) {}
  }
  function shareable(s) { return !/^地図で置いた場所/.test(s.address); }
  function canShare() { return !!(MEMO_URL && window.crypto && crypto.subtle); }
  function hashKey(address) {
    var data = new TextEncoder().encode("gd-haisou-memo:" + O.addrKey(address));
    return crypto.subtle.digest("SHA-256", data).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (x) { return (x < 16 ? "0" : "") + x.toString(16); }).join("");
    });
  }
  // 住所が変わった家・キーのまだない家のキーを作る
  function ensureKeys() {
    if (!canShare()) return Promise.resolve();
    return Promise.all(state.stops.map(function (s) {
      if (!shareable(s) || (s.k && s.kFor === s.address)) return null;
      return hashKey(s.address).then(function (k) { s.k = k; s.kFor = s.address; });
    }));
  }
  function shareStatus(text, bad) {
    var el = $("shareStatus");
    el.textContent = text; el.style.color = bad ? "var(--warn)" : "var(--ok)";
  }
  var toastTimer;
  function toast(text) {
    var t = $("toast"); t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }
  // みんなのメモを配達先に当てはめる（同じキーの家）
  // このスマホで書いたメモ（住所キーごと）。日をまたいで配達先を片づけても残る
  state.localMemos = state.localMemos || {};
  state.stops.forEach(function (s) { if (shareable(s) && (s.memo || s.name) && !state.localMemos[O.addrKey(s.address)]) keepLocal(s); });
  function keepLocal(s) {
    var k = O.addrKey(s.address);
    if (s.memo || s.name) state.localMemos[k] = { name: s.name || "", memo: s.memo || "", by: s.memoBy || "" };
    else delete state.localMemos[k];
  }
  // メモを配達先に当てはめる：このスマホのメモ → みんなのメモ（同じキーの家）の順
  function applyShared() {
    var map = {};
    state.shared.list.forEach(function (m) { map[m.key] = m; });
    state.stops.forEach(function (s) {
      if (!shareable(s)) return;
      var l = state.localMemos[O.addrKey(s.address)];
      if (l) { if (l.memo) { s.memo = l.memo; s.memoBy = l.by; } if (l.name && !s.name) s.name = l.name; }
      var m = s.k && map[s.k];
      if (!m) return;
      s.memo = m.memo; s.memoBy = m.by;
      if (m.name) s.name = m.name;
    });
  }
  function refresh() { save(); renderStops(); renderPlan(); drawMap(false); }
  function fetchShared(force) {
    if (!MEMO_URL) { shareStatus("管理者の設定が済むと、みんなに共有されます", true); return Promise.resolve(); }
    if (!force && Date.now() - state.shared.at < 5 * 60000) {
      shareStatus("共有中（" + state.shared.list.length + "件）");
      return ensureKeys().then(function () { applyShared(); refresh(); });
    }
    return ensureKeys()
      .then(function () { return fetch(MEMO_URL); })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok || !j.memos) { shareStatus("今は共有できません", true); return; }
        state.shared = { list: j.memos, at: Date.now() };
        shareStatus("共有中（" + j.memos.length + "件）");
        applyShared(); refresh();
        return flushQueue();
      })
      .catch(function () { shareStatus("電波が戻ったら共有します", true); });
  }
  function flushQueue() {
    if (!canShare() || !state.memoQueue.length) return Promise.resolve();
    var rec = state.memoQueue[0];
    return fetch(MEMO_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ memo: rec }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.ok) { state.memoQueue.shift(); save(); toast("メモをみんなに共有しました"); return flushQueue(); }
        shareStatus("今は共有できません", true);
      })
      .catch(function () { toast("電波が戻ったら共有します"); });
  }
  function saveMemo(s, name, memo) {
    s.name = name; s.memo = memo; s.memoBy = memo ? state.cfg.me || "" : "";
    if (shareable(s)) keepLocal(s);
    if (!canShare() || !shareable(s)) { refresh(); toast("このスマホに保存しました"); return; }
    ensureKeys().then(function () {
      var rec = { key: s.k, address: s.address, name: name, memo: memo, lat: s.lat, lng: s.lng, by: state.cfg.me || "", at: new Date().toISOString() };
      state.shared.list = state.shared.list.filter(function (m) { return m.key !== rec.key; });
      if (name || memo) state.shared.list.push({ key: rec.key, name: name, memo: memo, by: rec.by, at: rec.at });
      state.memoQueue = state.memoQueue.filter(function (m) { return m.key !== rec.key; }).concat([rec]);
      applyShared(); refresh();
      return flushQueue();
    });
  }
  $("me").value = state.cfg.me || "";
  $("me").onchange = function () { state.cfg.me = this.value.trim(); save(); };

  // ---------- 配達先の追加（国土地理院の住所検索） ----------
  function geocode(address) {
    return fetch("https://msearch.gsi.go.jp/address-search/AddressSearch?q=" + encodeURIComponent(address))
      .then(function (r) { if (!r.ok) throw new Error("http"); return r.json(); })
      .then(function (list) {
        if (!list || !list.length) return null;
        // 近くに出発地点があれば、同じ名前の候補のうち近い方を選ぶ
        var best = list[0];
        if (state.start && list.length > 1) {
          var d0 = Infinity;
          list.slice(0, 10).forEach(function (c) {
            var d = O.haversineKm(state.start, { lat: c.geometry.coordinates[1], lng: c.geometry.coordinates[0] });
            if (d < d0) { d0 = d; best = c; }
          });
        }
        return { lat: best.geometry.coordinates[1], lng: best.geometry.coordinates[0] };
      });
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // 貼り付けた文から配達先を作って地図に置く。GODOORの「住所／建物名／指定なし」が別々の行でも1件にまとめる
  var adding = false;
  function addFromText(text, done) {
    var st = $("addStatus"); st.className = "status";
    var r = O.pasteStops(text);
    var lines = r.lines;
    // 番地の形が1つもなければ、1行1件として住所検索にかける（「足立区千住」だけ等）
    if (!lines.length) { lines = String(text || "").split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean); r.unused = []; }
    if (!lines.length) { st.textContent = "住所が入っていません"; if (done) done(); return; }
    // もう置いてある家は二重にしない（1件ずつ貼っていく時に同じのを2回貼っても大丈夫）
    var have = {};
    state.stops.forEach(function (x) { have[O.addrKey(x.address) + "|" + (x.name || "")] = true; });
    var dup = 0;
    lines = lines.filter(function (l) { var p = O.parseLine(l), k = O.addrKey(p.address) + "|" + (p.name || ""); if (have[k]) { dup++; return false; } have[k] = true; return true; });
    adding = true; $("addBtn").disabled = true; $("pasteBtn").disabled = true;
    var failed = [], added = [], i = 0;
    (function next() {
      if (i >= lines.length) {
        adding = false; $("addBtn").disabled = false; $("pasteBtn").disabled = false;
        $("paste").value = failed.join("\n");
        var msg = [];
        if (added.length === 1) msg.push("「" + added[0].address + (added[0].name ? " " + added[0].name : "") + "」を置きました");
        else if (added.length) msg.push(added.length + "件を地図に置きました");
        if (dup) msg.push(dup + "件はもう置いてあるので飛ばしました");
        if (failed.length) msg.push("見つからなかった" + failed.length + "件を上の欄に残しています（住所を直して「地図に置く」か、「地図をタップして追加」で置いてください）");
        if (!msg.length) msg.push("置ける住所がありませんでした");
        st.textContent = msg.join("。");
        st.className = failed.length || !added.length ? "status err" : "status";
        if (added.length) {
          applyShared(); dropPlan(); save(); renderStops(); drawMap(true);
          fetchShared(true);
        }
        if (done) done();
        return;
      }
      var line = lines[i++];
      var p = O.parseLine(line);
      st.textContent = "住所を探しています… " + i + " / " + lines.length;
      if (!p.address) return next();
      geocode(p.address).then(function (pos) {
        if (!pos) { failed.push(line); return; }
        touchDay();
        var stop = { id: state.seq++, address: p.address, name: p.name, memo: "", lat: pos.lat, lng: pos.lng, s: p.s, e: p.e, status: "todo" };
        state.stops.push(stop); added.push(stop);
      }).catch(function () { failed.push(line); })
        .then(function () { return wait(150); }).then(next);
    })();
  }

  $("addBtn").onclick = function () {
    if (adding) return;
    if (!$("paste").value.trim()) { $("addStatus").textContent = "住所を入れてください"; $("paste").focus(); return; }
    addFromText($("paste").value);
  };
  // 「貼る」ボタン：コピーした文をそのまま読んで、すぐ地図に置く
  $("pasteBtn").onclick = function () {
    if (adding) return;
    var st = $("addStatus");
    function manual() {
      st.className = "status";
      st.textContent = "下の欄を長押しして「ペースト」を押し、「地図に置く」を押してください";
      $("pasteMore").open = true; $("paste").focus();
    }
    if (!navigator.clipboard || !navigator.clipboard.readText) return manual();
    navigator.clipboard.readText().then(function (t) {
      if (!t || !t.trim()) { st.className = "status err"; st.textContent = "コピーされた文字がありません。GODOORで住所を長押ししてコピーしてから押してください"; return; }
      addFromText(t);
    }).catch(manual);
  };

  // ---------- スクショから住所を読み取る（スマホの中で文字を読む Tesseract.js。無料） ----------
  var OCR_JS = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
  var OCR_OPT = {
    workerPath: "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js",
    corePath: "https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1",
    langPath: "https://cdn.jsdelivr.net/npm/@tesseract.js-data/jpn@1.0.0/4.0.0_best_int",
  };
  var ocrWorker = null;
  function loadScript(src) {
    return new Promise(function (ok, ng) {
      if (window.Tesseract) return ok();
      var el = document.createElement("script"); el.src = src; el.onload = ok; el.onerror = ng;
      document.head.appendChild(el);
    });
  }
  function getOcr(st) {
    if (ocrWorker) return Promise.resolve(ocrWorker);
    st.textContent = "読み取りの準備をしています…（初回だけ1分ほどかかります）";
    return loadScript(OCR_JS).then(function () {
      var o = {}; for (var k in OCR_OPT) o[k] = OCR_OPT[k];
      o.logger = function (m) { if (m.status === "loading language traineddata" && m.progress) st.textContent = "読み取りの準備をしています… " + Math.round(m.progress * 100) + "%"; };
      return Tesseract.createWorker("jpn", 1, o);
    }).then(function (w) { ocrWorker = w; return w; });
  }
  $("ocrBtn").onclick = function () { $("pasteMore").open = true; $("ocrFile").click(); };
  $("ocrFile").onchange = function () {
    var files = Array.prototype.slice.call(this.files || []);
    this.value = "";
    if (!files.length) return;
    var st = $("addStatus"), btn = $("ocrBtn");
    st.className = "status"; btn.disabled = true;
    var lines = [];
    getOcr(st).then(function (w) {
      return files.reduce(function (p, f, i) {
        return p.then(function () {
          st.textContent = "読み取っています… " + (i + 1) + " / " + files.length + "枚";
          return w.recognize(f).then(function (r) { lines = lines.concat(O.ocrStops(r.data.text)); });
        });
      }, Promise.resolve());
    }).then(function () {
      btn.disabled = false;
      var have = $("paste").value.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
      var add = lines.filter(function (l) { return have.indexOf(l) < 0; });
      if (!add.length) {
        st.textContent = "住所が見つかりませんでした。住所の文字が大きく写るように撮って、もう一度選んでください。";
        st.className = "status err"; return;
      }
      $("paste").value = have.concat(add).join("\n");
      st.textContent = add.length + "件読み取りました。読み間違いがないか上の欄で確かめてから「地図に置く」を押してください。";
      $("paste").focus();
    }).catch(function () {
      btn.disabled = false;
      st.textContent = "読み取れませんでした。電波の良い所でもう一度試すか、住所を貼り付けてください。";
      st.className = "status err";
    });
  };

  // ---------- 配達先の一覧 ----------
  function slotSelect(s) {
    var html = '<select data-id="' + s.id + '" aria-label="時間指定">';
    var found = false;
    O.PRESETS.forEach(function (p, i) {
      var sel = p.s === s.s && p.e === s.e; if (sel) found = true;
      html += '<option value="' + i + '"' + (sel ? " selected" : "") + ">" + p.label + "</option>";
    });
    if (!found) html += '<option value="c" selected>' + esc(O.windowLabel(s.s, s.e)) + "</option>";
    return html + "</select>";
  }
  function renderStops() {
    var ul = $("stopList");
    ul.innerHTML = state.stops.map(function (s, i) {
      return '<li class="stop"><div class="pin ' + slotCls(s) + '">' + (i + 1) + '</div>' +
        '<div class="addr">' + label(s) + (s.status !== "todo" ? ' <span class="tag">' + (s.status === "done" ? "完了" : "不在") + "</span>" : "") +
        '<div>' + slotSelect(s) + '</div></div>' +
        '<button class="x" type="button" data-del="' + s.id + '" aria-label="消す">×</button></li>';
    }).join("");
    $("listTools").hidden = !state.stops.length;
    $("listBox").hidden = !state.stops.length;
    renderLegend();
    $("listSum").textContent = "入れた配達先（" + state.stops.length + "件・時間指定はここで直せます）";
  }
  $("stopList").addEventListener("change", function (e) {
    var sel = e.target.closest("select"); if (!sel) return;
    var s = byId(+sel.dataset.id); var v = sel.value;
    if (v !== "c") setSlot(s.id, +v);
  });
  $("stopList").addEventListener("click", function (e) {
    var b = e.target.closest("[data-del]"); if (!b) return;
    state.stops = state.stops.filter(function (s) { return s.id !== +b.dataset.del; });
    dropPlan(); save(); renderStops(); drawMap(false);
  });
  $("clearBtn").onclick = function () {
    if (!confirm("配達先を全部消しますか？")) return;
    state.stops = []; state.plan = null; save(); renderStops(); renderPlan(); drawMap(false);
  };
  function dropPlan() { if (state.plan) { state.plan = null; renderPlan(); } }

  // ピンを押した時の吹き出し：時間指定をあとから変える（再配達の時間が決まった時など）
  function slotPopup(s) {
    var el = document.createElement("div");
    el.className = "pop";
    var cur = slotCls(s);
    el.innerHTML = "<b>" + esc(s.address) + "</b>" +
      '<label class="small">建物名・名前<input type="text" data-f="name" placeholder="例：コーポ・アライ 101" value="' + esc(s.name || "") + '"></label>' +
      '<label class="small">メモ（誤配しやすい・入口など）<textarea data-f="memo" rows="2" placeholder="例：手前の新井さん宅と間違えやすい">' + esc(s.memo || "") + "</textarea></label>" +
      '<button type="button" class="btn sm" data-save>メモを保存</button>' +
      '<p class="small muted">' + (!shareable(s) ? "地図で置いた場所のメモは、このスマホだけに残ります" : canShare() ? "保存すると、ドライバーみんなに共有されます" + (s.memoBy ? "（今のメモ：" + esc(s.memoBy) + "さん）" : "") : "今はこのスマホだけに残ります（管理者の設定が済むと共有されます）") + "</p>" +
      (s.status === "absent" ? '<p class="small" style="color:var(--warn)">不在。時間を選ぶと、もう一度回る順番に入れます。</p>' : "") +
      '<p class="small">時間指定：</p><div class="slots">' +
      O.PRESETS.map(function (p, i) {
        return '<button type="button" class="slot s' + i + (cur === "s" + i ? " on" : "") + '" data-slot="' + i + '">' + p.label + "</button>";
      }).join("") + "</div>" +
      (state.plan ? "" : '<p class="small muted">位置がずれていたら、ピンを長押しで動かせます</p>');
    el.addEventListener("click", function (e) {
      if (e.target.closest("[data-save]")) {
        map.closePopup();
        saveMemo(s, el.querySelector('[data-f="name"]').value.trim(), el.querySelector('[data-f="memo"]').value.trim());
        return;
      }
      var b = e.target.closest("[data-slot]"); if (!b) return;
      map.closePopup();
      setSlot(s.id, +b.dataset.slot);
    });
    return el;
  }
  // 住所＋建物名＋メモの表示（一覧・順番で共通）
  function label(s) {
    return esc(s.address) + (s.name ? '<span class="bname">' + esc(s.name) + "</span>" : "") +
      (s.memo ? '<span class="memo">⚠ ' + esc(s.memo) + (s.memoBy ? "（" + esc(s.memoBy) + "）" : "") + "</span>" : "");
  }
  // 時間指定を変える。順番がもう決まっていれば、今いる所から組み直す
  function setSlot(id, i) {
    var s = byId(id);
    s.s = O.PRESETS[i].s; s.e = O.PRESETS[i].e;
    if (s.status === "absent") s.status = "todo";
    if (state.plan) { makePlan(state.plan.at, { startMin: liveMin() }); return; }
    save(); renderStops(); drawMap(false);
  }

  // ---------- 順番を決める ----------
  function firstTodo() {
    if (!state.plan) return null;
    for (var i = 0; i < state.plan.ids.length; i++) { var s = byId(state.plan.ids[i]); if (s && s.status === "todo") return s.id; }
    return null;
  }
  function makePlan(from, extra) {
    var todo = state.stops.filter(function (s) { return s.status === "todo"; });
    var o = opts(extra), kind = null;
    var home = state.cfg.home ? "home" : null, base = state.cfg.base ? "base" : null;
    // 今が帰りの時間帯なら帰り道。日中なら拠点に向かう。ただし拠点向きで組んで帰りの時間帯までかかるなら帰り道で組み直す
    kind = o.startMin >= state.cfg.returnAt ? (home || base) : (base || home);
    o.end = destFor(kind);
    var res = O.optimize(from, todo, o);
    if (kind === "base" && home && res.end >= state.cfg.returnAt) {
      o.end = destFor("home"); kind = "home";
      res = O.optimize(from, todo, o);
    }
    var keepDone = state.plan ? state.plan.ids.filter(function (id) { var s = byId(id); return s && s.status !== "todo"; }) : [];
    var rows = state.plan ? state.plan.rows : {};
    res.rows.forEach(function (r) { rows[todo[r.index].id] = r; });
    touchDay();
    state.plan = { ids: keepDone.concat(res.order.map(function (i) { return todo[i].id; })), rows: rows, end: res.end, endArrive: res.endArrive, endKind: kind, lateCount: res.lateCount, at: { lat: from.lat, lng: from.lng } };
    save(); renderPlan(); drawMap(true); renderStops();
  }
  // 1件終わったら、順番はそのままで到着予定だけ計算し直す
  function retime(from) {
    var ids = state.plan.ids.filter(function (id) { var s = byId(id); return s && s.status === "todo"; });
    var todo = ids.map(byId);
    var res = O.schedule(from, todo, opts({ startMin: liveMin(), end: destFor(state.plan.endKind) }));
    res.rows.forEach(function (r) { state.plan.rows[todo[r.index].id] = r; });
    state.plan.end = res.end; state.plan.endArrive = res.endArrive; state.plan.lateCount = res.lateCount; state.plan.at = { lat: from.lat, lng: from.lng };
  }

  $("optBtn").onclick = function () {
    if (!state.start) { $("startStatus").textContent = "先に出発地点を決めてください"; $("startStatus").className = "status err"; $("startCard").scrollIntoView({ behavior: "smooth" }); return; }
    if (!state.stops.some(function (s) { return s.status === "todo"; })) { $("addStatus").textContent = "配達先を入れてください"; $("addStatus").className = "status err"; return; }
    setTap(null);
    var b = $("optBtn"); b.disabled = true; b.textContent = "考えています…";
    setTimeout(function () {
      state.plan = null;
      makePlan(state.start, {});
      b.disabled = false; b.textContent = "順番を決め直す";
      $("resultCard").scrollIntoView({ behavior: "smooth" });
    }, 30);
  };
  $("reoptBtn").onclick = function () {
    var b = $("reoptBtn"); b.disabled = true; b.textContent = "現在地を調べています…";
    getGps().catch(function () { return state.plan.at; }).then(function (p) {
      b.textContent = "考えています…";
      setTimeout(function () {
        makePlan(p, { startMin: liveMin() });
        b.disabled = false; b.textContent = "🔄 今いる場所から順番を組み直す";
      }, 30);
    });
  };

  function mark(id, status) {
    var s = byId(id); s.status = status;
    if (status === "todo") { makePlan(state.plan.at, { startMin: liveMin() }); return; }
    retime({ lat: s.lat, lng: s.lng });
    save(); renderPlan(); drawMap(false); renderStops();
  }

  // ---------- 結果の表示 ----------
  function tags(s, r) {
    var h = "";
    h += '<span class="tag ' + slotCls(s) + '">' + esc(O.windowLabel(s.s, s.e)) + "</span>";
    if (s.status === "done") return h + '<span class="tag ok">完了</span>';
    if (s.status === "absent") return h + '<span class="tag absent">不在</span>';
    if (!r) return h;
    h += '<span class="num">' + O.hm(r.arrive) + "着</span>";
    if (r.late > 0) h += '<span class="tag late">締切' + O.hm(r.deadline) + "に" + Math.ceil(r.late) + "分遅れそう</span>";
    else if (r.tight) h += '<span class="tag wait">締切' + O.hm(r.deadline) + "ギリギリ</span>";
    else if (r.am) h += '<span class="tag s1">午前指定の方向</span>';
    else if (r.wait >= 30) h += '<span class="tag wait">' + O.hm(r.start) + "まで空き時間" + Math.round(r.wait) + "分（休憩・昼食）</span>";
    else if (r.wait >= 1) h += '<span class="tag wait">' + Math.round(r.wait) + "分早い→" + O.hm(r.start) + "まで待つ</span>";
    return h;
  }
  function reason(s, r) {
    if (r.late > 0) return "⚠ 締切（" + O.hm(r.deadline) + "）に" + Math.ceil(r.late) + "分遅れます。着く前にお客様か営業所へ連絡しましょう。";
    if (r.tight) return "締切（" + O.hm(r.deadline) + "）が近いので最優先です。寄り道せずに向かってください。";
    if (r.wait >= 1) return "指定時間より早く着きます。" + O.hm(r.start) + "より前に渡してはいけないので、待つか、近くの指定なしの荷物を先に回って時間を合わせます。";
    if (s.s != null) return "時間指定（" + O.windowLabel(s.s, s.e) + "）。締切の" + O.hm(r.deadline) + "まで余裕を持って届けます。";
    if (r.am) return "午前指定の家の方向にあるので、昼までに配ってしまいます。";
    var p = state.plan;
    if (p && p.endKind) return "近くにあり、" + PLACE[p.endKind] + "に向かう流れの途中なので、ここを回ります。";
    return "近くにあり、時間指定にも影響しないので、ここから回ります。";
  }
  function renderPlan() {
    var card = $("resultCard");
    $("listBox").open = !state.plan;
    if (!state.plan) { card.hidden = true; $("optBtn").textContent = "順番を決める"; return; }
    card.hidden = false;
    var p = state.plan, todo = p.ids.filter(function (id) { var s = byId(id); return s && s.status === "todo"; });
    $("sumCount").textContent = todo.length;
    $("sumEnd").textContent = todo.length ? O.hm(p.end) : "完了";
    $("sumLate").textContent = p.lateCount;
    $("sumLate").style.color = p.lateCount ? "var(--warn)" : "var(--ok)";
    $("lateAlert").hidden = !p.lateCount;
    $("lateAlert").textContent = p.lateCount + "件が時間指定に間に合わない見込みです。早めにお客様か営業所へ連絡しましょう（赤いピン）。";

    var nid = firstTodo(), nb = $("nextBox");
    if (nid && !p.rows[nid]) nid = null;
    if (nid) {
      var s = byId(nid), r = p.rows[nid];
      nb.innerHTML = '<p class="eyebrow">次はここ（' + (p.ids.indexOf(nid) + 1) + "番）</p>" +
        (s.name ? '<p class="addr">' + esc(s.name) + '</p><p class="small">' + esc(s.address) + "</p>" : '<p class="addr">' + esc(s.address) + "</p>") +
        (s.memo ? '<p class="memo big">⚠ ' + esc(s.memo) + (s.memoBy ? '<span class="small">（' + esc(s.memoBy) + "さんのメモ）</span>" : "") + "</p>" : "") +
        "<div class=\"meta\">" + tags(s, r) + "</div>" +
        '<p class="small">' + esc(reason(s, r)) + "</p>" +
        '<p class="small check">着いたら：配達先の目の前に停める → 表札・部屋番号を指差して「' + esc(s.name || s.address) + '、ヨシ」→ 渡す</p>' +
        '<div class="btns"><a class="btn" target="_blank" rel="noopener" href="' + navUrl(s) + '">🧭 ナビ</a>' +
        '<button class="btn ghost" type="button" data-mark="done" data-id="' + nid + '">✓ 完了</button>' +
        '<button class="btn ghost" type="button" data-mark="absent" data-id="' + nid + '">不在</button></div>';
      nb.hidden = false;
    } else {
      nb.innerHTML = '<p class="addr">🎉 全部まわりました。おつかれさまでした！</p>';
    }
    var absent = state.stops.filter(function (s) { return s.status === "absent"; }).length;
    $("tip").innerHTML = absent
      ? "不在が" + absent + "件あります。再配達の時間が決まったら、一覧の「もう一度回る」を押すと順番に入れ直します。"
      : "道がふさがっていた・寄り道したなど、予定とずれたら「今いる場所から順番を組み直す」を押してください。";
    if (p.endKind && todo.length) $("tip").innerHTML += "<br>最後は" + PLACE[p.endKind] + "に向かって終わる順番です（" + PLACE[p.endKind] + "に" + O.hm(p.endArrive) + "ごろ着）。";
    else if (!state.cfg.base && !state.cfg.home) $("tip").innerHTML += "<br>「いつもの場所」に拠点と帰る場所を登録すると、終わる方向も考えて組みます。";

    $("route").innerHTML = p.ids.map(function (id, i) {
      var s = byId(id); if (!s) return "";
      var r = s.status === "todo" ? p.rows[id] : null;
      var act = s.status === "todo"
        ? '<a class="btn ghost sm" target="_blank" rel="noopener" href="' + navUrl(s) + '">ナビ</a>' +
          '<button class="btn ghost sm" type="button" data-mark="done" data-id="' + id + '">完了</button>' +
          '<button class="btn ghost sm" type="button" data-mark="absent" data-id="' + id + '">不在</button>'
        : '<button class="btn ghost sm" type="button" data-mark="todo" data-id="' + id + '">' + (s.status === "absent" ? "もう一度回る" : "完了を取り消す") + "</button>";
      return '<li class="row' + (s.status !== "todo" ? " done" : "") + '"><div class="no">' + (i + 1) + "</div><div>" +
        '<div class="addr">' + label(s) + '</div><div class="meta">' + tags(s, r) + '</div><div class="btns" style="margin-top:6px">' + act + "</div></div></li>";
    }).join("");
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-mark]"); if (!b) return;
    mark(+b.dataset.id, b.dataset.mark);
  });

  // ---------- 日をまたいだ時の片づけ ----------
  function checkNewDay() {
    if (!state.stops.length) { state.day = today(); return; }
    if (!state.day) { state.day = today(); save(); return; } // 前の版から使っている人：今日の分とみなす
    if (state.day === today()) { $("dayBox").hidden = true; return; }
    var c = { done: 0, absent: 0, todo: 0 };
    state.stops.forEach(function (s) { c[s.status] = (c[s.status] || 0) + 1; });
    var p = state.day.split("-");
    $("dayText").textContent = p[1] + "/" + p[2] + " の配達先が " + state.stops.length + "件 残っています（完了 " + c.done + "件・不在 " + c.absent + "件・まだ " + c.todo + "件）。";
    $("dayKeep").hidden = !(c.absent + c.todo);
    $("dayBox").hidden = false;
  }
  function startNewDay(keepUnfinished) {
    state.stops = keepUnfinished
      ? state.stops.filter(function (s) { return s.status !== "done"; }).map(function (s) { s.status = "todo"; return s; })
      : [];
    state.plan = null;
    // 出発地点は拠点から（登録がなければ、今いる場所を押してもらう）
    state.start = state.cfg.base ? { lat: state.cfg.base.lat, lng: state.cfg.base.lng, label: "拠点" } : null;
    $("startTime").value = "";
    state.day = today();
    $("dayBox").hidden = true;
    save(); renderStart(); renderStops(); renderPlan(); drawMap(true);
    toast(keepUnfinished ? "終わっていない" + state.stops.length + "件を残しました" : "片づけました。今日もよろしくお願いします");
  }
  $("dayClear").onclick = function () { startNewDay(false); };
  $("dayKeep").onclick = function () { startNewDay(true); };
  $("dayLater").onclick = function () { state.day = today(); save(); $("dayBox").hidden = true; };
  // 開いたままで日をまたいだ時も、画面に戻った時に聞く
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") checkNewDay(); });

  function renderStart() {
    var el = $("startStatus"); el.className = "status";
    el.textContent = state.start ? "✓ " + (state.start.label || "前回の場所") + "から出発（変える時は上のボタン）" : "まだ決まっていません";
  }

  // ---------- 起動 ----------
  checkNewDay();
  renderStart();
  applyShared(); renderPlaces(); renderStops(); renderPlan(); drawMap(true);
  fetchShared(false);
  window.addEventListener("online", function () { flushQueue(); });
  if (state.plan) $("optBtn").textContent = "順番を決め直す";
})();
