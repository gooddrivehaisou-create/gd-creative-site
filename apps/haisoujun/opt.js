// 配達順の計算（地図・画面に関係しない部分）。ブラウザでも node でも動く。
// 考え方：「全部配り終わる時刻」をできるだけ早く。ただし時間指定に遅れるのは大きな減点、
// 指定時間より早く着いたら、その時間まで待つ（＝待つより先に別の家を回る順が選ばれる）。
// GOOD DRIVE のベテランの決め方（ルール1〜4）を入れている。各ルールは【ルールN】の所。
(function (root) {
  var LATE_PER_MIN = 60;   // 締切（指定終了の10分前）に1分遅れ = 60分ぶん遠回りしたのと同じくらい悪い
  var LATE_EACH = 600;     // 遅れる家が1件増えるごとの減点

  // 時間指定の読み取り。「午前中」「14-16」「14時〜16時」「19:00-21:00」「夜間」など
  var PRESETS = [
    { label: "指定なし", s: null, e: null },
    { label: "午前中", s: 480, e: 720 },
    { label: "12-14", s: 720, e: 840 },
    { label: "14-16", s: 840, e: 960 },
    { label: "16-18", s: 960, e: 1080 },
    { label: "18-20", s: 1080, e: 1200 },
    { label: "19-21", s: 1140, e: 1260 },
  ];
  function hm(min) {
    var h = Math.floor(min / 60), m = Math.round(min % 60);
    if (m === 60) { h++; m = 0; }
    return h + ":" + (m < 10 ? "0" : "") + m;
  }
  function windowLabel(s, e) {
    if (s == null) return "指定なし";
    for (var i = 1; i < PRESETS.length; i++) if (PRESETS[i].s === s && PRESETS[i].e === e) return PRESETS[i].label;
    return hm(s) + "-" + hm(e);
  }
  // 1行から「住所」と「時間指定」を分ける。時間指定は行の最後に空白を空けて書かれたものだけ読む
  // （住所の「1-2-3」を時間と間違えないため）
  var SLOT_RE = /[\s　]+(午前中?|AM|夜間?|(\d{1,2})(?:[:：](\d{2}))?\s*時?\s*[-~〜～ー－−]\s*(\d{1,2})(?:[:：](\d{2}))?\s*時?)\s*$/i;
  var ADDR_RE = /^(.*?[0-9]+(?:\s*(?:[-‐－ー−の]|丁目|番地?|号)\s*[0-9]+)*(?:\s*(?:丁目|番地|番|号))?)(?:(?:[\s\u3000]+|(?=[^0-9\s\-‐－ー−]))(.+))?$/;
  function z2h(t) { return t.replace(/[０-９：]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); }); }
  function parseLine(line) {
    var text = z2h(String(line || "")).trim();
    var m = text.match(SLOT_RE);
    var s = null, e = null;
    if (m) {
      if (/^(午前|AM)/i.test(m[1])) { s = 480; e = 720; }
      else if (/^夜/.test(m[1])) { s = 1140; e = 1260; }
      else {
        var sh = +m[2], eh = +m[4];
        var a = sh * 60 + (+m[3] || 0), b = eh * 60 + (+m[5] || 0);
        if (sh >= 6 && eh <= 24 && b > a) { s = a; e = b; } else m = null;
      }
    }
    var address = (m ? text.slice(0, m.index) : text).replace(/^[\d]+[.)．、]\s*/, "").trim();
    // 番地のあとに続く文字は建物名（例「東金町2丁目5-2 コーポ・アライ101」）。住所検索には番地までを使う
    var name = "";
    var am = address.match(ADDR_RE);
    if (am && am[2] && am[2].trim()) { name = am[2].trim(); address = am[1].trim(); }
    return { address: address, name: name, s: s, e: e };
  }

  // 同じ家かどうかを見るための住所キー。全角半角・空白・「丁目/番地/号」の書き方の違いをそろえる
  function addrKey(address) {
    return z2h(String(address || ""))
      .replace(/[\s\u3000]/g, "").replace(/^東京都/, "")
      .replace(/[‐－ー−―の]/g, "-").replace(/丁目|番地|番|号/g, "-")
      .replace(/-+/g, "-").replace(/-$/, "");
  }

  // スクショの文字読み取り（OCR）の結果から、配達先を「住所 建物名 時間指定」の行にして取り出す。
  // 地図の部分などのゴミは「住所の形をしていない」ので捨てる
  var CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";
  function ocrClean(line) {
    var t = String(line || "").replace(/[①-⑳]/g, function (c) { return String(CIRCLED.indexOf(c) + 1); });
    t = z2h(t).replace(/[Ａ-Ｚａ-ｚ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); });
    // 日本語の文字のあいだに入った空白を消す（OCRは1文字ずつ空白を入れることがある）
    t = t.replace(/([^\x00-\x7f])\s+(?=[^\x00-\x7f])/g, "$1").replace(/([^\x00-\x7f])\s+(?=\d)/g, "$1").replace(/(\d)\s+(?=[^\x00-\x7f])/g, "$1");
    t = t.replace(/(\d)\s*[ー－−‐―~〜～]\s*(?=\d)/g, "$1-").replace(/(\d)\s*-\s*(?=\d)/g, "$1-");
    return t.replace(/^[|｜\/\\\s.,、。]+|[|｜\/\\\s>＞›»+]+$/g, "").trim();
  }
  var OCR_ADDR = /((?:東京都|北海道|(?:京都|大阪)府|.{2,3}県)?[^\s\d]{1,8}?[区市郡][^\s]{0,12}?\d+(?:丁目|番地?|号|-)\d*(?:[-の番号]\d+)*(?:号)?)/;
  var OCR_SLOT = /(指定なし|午前中?|(\d{1,2})(?::\d{2})?時?\s*-\s*(\d{1,2})(?::\d{2})?時?)/;
  // 貼り付けた文・スクショの文字から配達先をまとめる。
  // 住所の行で1件が始まり、その下の行は建物名、「指定なし／午前中／14:00-16:00」は時間指定。
  // 1行に「住所 建物名 14-16」と書いた形もそのまま読める。
  // loose=true（貼り付け）：区・市がなくても「千住1-2-3」のような番地があれば住所とみなす
  function slotFrom(sm) {
    if (sm[1] === "指定なし") return "-";
    if (/^午前/.test(sm[1])) return "午前中";
    if (+sm[2] >= 6 && +sm[3] <= 24 && +sm[3] > +sm[2]) return sm[2] + "-" + sm[3];
    return "";
  }
  function pasteClean(line) {
    var t = String(line || "").replace(/[①-⑳]/g, function (c) { return String(CIRCLED.indexOf(c) + 1); });
    return z2h(t).replace(/[Ａ-Ｚａ-ｚ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); })
      .replace(/[\u3000\t]/g, " ").replace(/\s+/g, " ")
      .replace(/(\d時?)\s*[~〜～ー－−‐―]\s*(?=\d)/g, "$1-").trim();
  }
  var LOOSE_ADDR = /[^\d\s][\s]*\d+\s*(?:丁目|番地?|[-－ー−‐])\s*\d/;
  var SLOT_ONLY = /^(指定なし|午前中?|\d{1,2}(?::\d{2})?\s*時?\s*-)/;
  function blockStops(text, loose) {
    var out = [], unused = [], cur = null;
    String(text || "").split(/\r?\n/).forEach(function (raw) {
      var line = loose ? pasteClean(raw) : ocrClean(raw);
      if (!line) return;
      var m = line.match(OCR_ADDR);
      var isAddr = m || (loose && LOOSE_ADDR.test(line) && !SLOT_ONLY.test(line));
      if (isAddr) {
        if (cur) out.push(cur);
        var rest = m ? line.slice(m.index) : line;
        // 住所の行の時間指定は行の終わりだけ見る（番地の「6-7」を時間とまちがえないため）
        var slot = "";
        if (/\s指定なし$/.test(rest)) { slot = "-"; rest = rest.replace(/\s指定なし$/, ""); }
        var p = parseLine(rest);
        if (!slot && p.s != null) slot = windowLabel(p.s, p.e);
        cur = { address: p.address, name: p.name, slot: slot };
        return;
      }
      if (!cur) { unused.push(raw.trim()); return; }
      var sm = line.match(OCR_SLOT);
      if (sm) { if (!cur.slot) cur.slot = slotFrom(sm); return; }
      // 住所のすぐ下の、それらしい短い行は建物名（記号だらけの行はゴミとして捨てる）
      var jp = (line.match(/[ぁ-んァ-ヶ一-龠々・ー]/g) || []).length;
      var looks = line.length >= 2 && line.length <= 30 && jp >= line.replace(/[\s\d\-]/g, "").length * 0.7;
      if (!cur.name && !cur.slot && looks) cur.name = line;
      else if (loose) unused.push(raw.trim());
    });
    if (cur) out.push(cur);
    // 同じ家が何度も出たら1つにまとめる（同じ画面を2回撮った・2回貼った時など）
    var seen = {};
    var lines = out.filter(function (o) { var k = addrKey(o.address) + "|" + o.name; if (seen[k]) return false; seen[k] = true; return true; })
      .map(function (o) { return o.address + (o.name ? " " + o.name : "") + (o.slot && o.slot !== "-" ? " " + o.slot : ""); });
    return { lines: lines, unused: unused };
  }
  function ocrStops(text) { return blockStops(text, false).lines; }
  function pasteStops(text) { return blockStops(text, true); }

  function haversineKm(a, b) {
    var R = 6371, toR = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
  }
  // 道は直線より遠回りなので 1.35 倍。信号や右左折込みの平均時速で割る。
  // 【ルール3】まとめて持って歩かず、毎回配達先の目の前に停め直す → 隣どうしでも最低 hopMin 分かかる
  function travelMatrix(points, opt) {
    var n = points.length, T = [], hop = opt.hopMin == null ? 1.5 : opt.hopMin;
    for (var i = 0; i < n; i++) {
      T.push(new Float64Array(n));
      for (var j = 0; j < n; j++) {
        if (i === j) continue;
        var km = haversineKm(points[i], points[j]) * (opt.roadFactor || 1.35);
        T[i][j] = Math.max(hop, km / (opt.speedKmh || 20) * 60);
      }
    }
    return T;
  }

  // 点 p と線分 a-b の距離（km）。短い距離なので平面で近似
  function segDistKm(p, a, b) {
    var k = Math.cos(a.lat * Math.PI / 180) * 111.32, m = 110.57;
    var ax = a.lng * k, ay = a.lat * m, bx = b.lng * k - ax, by = b.lat * m - ay, px = p.lng * k - ax, py = p.lat * m - ay;
    var L2 = bx * bx + by * by, t = L2 ? Math.max(0, Math.min(1, (px * bx + py * by) / L2)) : 0;
    var dx = px - t * bx, dy = py - t * by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  var NOON = 720;
  // 計算の準備。ルールごとの数字はここで決める
  function prepare(start, stops, opt) {
    var buffer = opt.bufferMin == null ? 10 : opt.bufferMin;   // 【ルール2】最悪でも指定終了の10分前まで
    var margin = opt.marginMin == null ? 30 : opt.marginMin;   // 【ルール2】ふだんは30分前までに着きたい
    var pts = [start].concat(stops);
    if (opt.end) pts.push(opt.end);
    var am = stops.filter(function (s) { return s.e != null && s.e <= NOON; });
    var st = stops.map(function (s) {
      var x = { s: s.s, dl: s.e != null ? s.e - buffer : null, soft: s.e != null ? s.e - margin : null, am: false };
      // 【ルール1】午前指定の家の近く・そこへ向かう道沿いにある指定なしの荷物は、昼までに配りたい
      if (s.e == null && am.length && opt.amPull !== false) {
        x.am = am.some(function (a) { return haversineKm(s, a) <= 0.6 || segDistKm(s, start, a) <= 0.4; });
      }
      return x;
    });
    return { T: travelMatrix(pts, opt), st: st, startMin: opt.startMin, service: opt.serviceMin == null ? 2 : opt.serviceMin, endIdx: opt.end ? stops.length + 1 : 0 };
  }

  // order: 配達先の番号（1..n）の並び。0 は出発地点
  function evaluate(order, c) {
    var T = c.T, t = c.startMin, prev = 0, late = 0, lateCount = 0, wait = 0, soft = 0, amPen = 0;
    for (var k = 0; k < order.length; k++) {
      var i = order[k], st = c.st[i - 1];
      t += T[prev][i];
      if (st.s != null && t < st.s) { wait += st.s - t; t = st.s; }
      if (st.dl != null) {
        if (t > st.dl) { late += t - st.dl; lateCount++; }
        else if (t > st.soft) soft += t - st.soft;
      }
      if (st.am && t > NOON) amPen += t - NOON;
      t += c.service;
      prev = i;
    }
    // 【ルール4】最後は拠点（日中）か帰り道（帰りの時間帯）に向かって終わる
    var tail = c.endIdx ? T[prev][c.endIdx] : 0;
    return {
      cost: (t - c.startMin) + tail + late * LATE_PER_MIN + lateCount * LATE_EACH + soft * 2 + amPen * 0.3,
      end: t, endArrive: t + tail, late: late, lateCount: lateCount, wait: wait,
    };
  }

  function timeline(order, c) {
    var T = c.T, t = c.startMin, prev = 0, out = [];
    for (var k = 0; k < order.length; k++) {
      var i = order[k], st = c.st[i - 1];
      var drive = T[prev][i];
      t += drive;
      var arrive = t, waitMin = 0;
      if (st.s != null && t < st.s) { waitMin = st.s - t; t = st.s; }
      var lateMin = st.dl != null && t > st.dl ? t - st.dl : 0;
      out.push({ index: i - 1, drive: drive, arrive: arrive, start: t, wait: waitMin, late: lateMin, deadline: st.dl, tight: st.dl != null && !lateMin && t > st.soft, am: st.am });
      t += c.service;
      prev = i;
    }
    return { rows: out, end: t };
  }

  // 最初のたたき台：①近い順 ②締切が早い順＋近い順 の良い方
  function greedy(n, c, mode) {
    var T = c.T, left = [], order = [], t = c.startMin, prev = 0;
    for (var i = 1; i <= n; i++) left.push(i);
    while (left.length) {
      var best = -1, bestScore = Infinity;
      for (var k = 0; k < left.length; k++) {
        var j = left[k], st = c.st[j - 1];
        var arr = t + T[prev][j];
        var begin = st.s != null && arr < st.s ? st.s : arr;
        var score = begin - t;
        if (st.dl != null) {
          if (begin > st.dl) score += 10000;
          if (mode === "deadline") score += (st.dl - t) * 0.5;
        } else if (mode === "deadline") score += st.am ? 30 : 120;
        if (score < bestScore) { bestScore = score; best = k; }
      }
      var nx = left.splice(best, 1)[0];
      var st2 = c.st[nx - 1];
      t += T[prev][nx];
      if (st2.s != null && t < st2.s) t = st2.s;
      t += c.service;
      order.push(nx); prev = nx;
    }
    return order;
  }

  function rng(seed) {
    var x = seed >>> 0 || 1;
    return function () { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  }

  function result(order, c) {
    var ev = evaluate(order, c), tl = timeline(order, c);
    return { order: order.map(function (i) { return i - 1; }), rows: tl.rows, end: tl.end, endArrive: ev.endArrive, late: ev.late, lateCount: ev.lateCount, wait: ev.wait };
  }

  // 焼きなまし法：1件動かす／区間を逆にする／2件入れ替える を何万回も試して良くなる順を探す
  // opt: startMin, speedKmh, serviceMin, bufferMin, marginMin, hopMin, end:{lat,lng}（最後に向かう場所）, amPull
  function optimize(start, stops, opt) {
    opt = opt || {};
    var n = stops.length;
    if (!n) return { order: [], rows: [], end: opt.startMin || 0, endArrive: opt.startMin || 0, late: 0, lateCount: 0 };
    var c = prepare(start, stops, opt);
    var budget = opt.timeMs || 1200;
    var now = typeof performance !== "undefined" ? function () { return performance.now(); } : Date.now;
    var rand = rng(opt.seed || 12345);

    var bestOrder = null, bestCost = Infinity;
    [greedy(n, c, "near"), greedy(n, c, "deadline")].forEach(function (o) {
      var v = evaluate(o, c).cost; if (v < bestCost) { bestCost = v; bestOrder = o; }
    });

    if (n >= 3) {
      var cur = bestOrder.slice(), curCost = bestCost;
      var t0 = now(), temp0 = 30, iter = 0, maxIter = opt.maxIter || 400000, frac = 0;
      var cand = new Array(n);
      while (iter < maxIter) {
        if ((iter & 1023) === 0) { var el = now() - t0; if (el > budget) break; frac = Math.max(el / budget, iter / maxIter); }
        var temp = temp0 * Math.pow(0.002, frac);
        for (var q = 0; q < n; q++) cand[q] = cur[q];
        var a = Math.floor(rand() * n), b = Math.floor(rand() * n);
        if (a === b) { iter++; continue; }
        var r = rand();
        if (r < 0.45) { var v = cand.splice(a, 1)[0]; cand.splice(b, 0, v); }
        else if (r < 0.8) { if (a > b) { var tmp = a; a = b; b = tmp; } while (a < b) { var x = cand[a]; cand[a] = cand[b]; cand[b] = x; a++; b--; } }
        else { var y = cand[a]; cand[a] = cand[b]; cand[b] = y; }
        var cc = evaluate(cand, c).cost;
        if (cc <= curCost || rand() < Math.exp((curCost - cc) / temp)) {
          cur = cand.slice(); curCost = cc;
          if (cc < bestCost - 1e-9) { bestCost = cc; bestOrder = cur.slice(); }
        }
        iter++;
      }
    }
    return result(bestOrder, c);
  }

  // 決まった順番のまま、到着予定だけ計算し直す（1件終わるごと）
  function schedule(start, stops, opt) {
    var c = prepare(start, stops, opt);
    return result(stops.map(function (_, i) { return i + 1; }), c);
  }

  root.HaisoOpt = { pasteStops: pasteStops, ocrStops: ocrStops, addrKey: addrKey, NOON: NOON, optimize: optimize, schedule: schedule, parseLine: parseLine, PRESETS: PRESETS, windowLabel: windowLabel, hm: hm, haversineKm: haversineKm };
  if (typeof module !== "undefined") module.exports = root.HaisoOpt;
})(typeof window !== "undefined" ? window : globalThis);
