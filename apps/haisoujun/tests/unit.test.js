// 配達順ナビ：計算と読み取りのテスト（node だけで動く）  node --test apps/haisoujun/tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const O = require("../opt.js");

test("1行の住所・建物名・時間指定を分ける", () => {
  assert.deepEqual(O.parseLine("足立区千住1-2-3"), { address: "足立区千住1-2-3", name: "", s: null, e: null });
  assert.deepEqual(O.parseLine("葛飾区東金町2-5-2 コーポ・アライ101 14-16"), { address: "葛飾区東金町2-5-2", name: "コーポ・アライ101", s: 840, e: 960 });
  assert.equal(O.parseLine("葛飾区東金町2丁目5-2").address, "葛飾区東金町2丁目5-2");
  assert.equal(O.parseLine("葛飾区東金町2丁目5-2").name, "");
  assert.equal(O.addrKey(O.parseLine("東金町2丁目5－2").address), O.addrKey("東金町2-5-2"));
  assert.deepEqual([O.parseLine("足立区梅田5-6-7 午前中").s, O.parseLine("足立区梅田5-6-7 午前中").e], [480, 720]);
  assert.deepEqual([O.parseLine("足立区綾瀬1-2-3 13:30-15:00").s, O.parseLine("足立区綾瀬1-2-3 13:30-15:00").e], [810, 900]);
});

test("同じ家は書き方がちがっても同じキー", () => {
  assert.equal(O.addrKey("東京都葛飾区東金町２丁目５－２"), O.addrKey("葛飾区東金町2-5-2"));
  assert.equal(O.addrKey("葛飾区東金町2丁目5番2号"), O.addrKey("葛飾区東金町2-5-2"));
});

test("貼り付け：住所／建物名／指定なし が別の行でも1件にまとめる", () => {
  const r = O.pasteStops("葛飾区東金町２丁目５-２\nコーポ・アライ\n指定なし\n葛飾区東金町１丁目３-３\nハイツ亀ケ岡 202\n14:00-16:00\n足立区千住２丁目５-10\n19時～21時");
  assert.deepEqual(r.lines, ["葛飾区東金町2丁目5-2 コーポ・アライ", "葛飾区東金町1丁目3-3 ハイツ亀ケ岡 202 14-16", "足立区千住2丁目5-10 19-21"]);
});

test("貼り付け：1行1件の書き方もそのまま", () => {
  const t = "足立区千住1-2-3\n足立区西新井3-4-5 14-16\n足立区梅田5-6-7 午前中\n葛飾区東金町2-5-2 コーポ・アライ101 14-16";
  assert.deepEqual(O.pasteStops(t).lines, t.split("\n"));
});

test("貼り付け：番地の「6-7」を時間指定とまちがえない・区がなくても読む", () => {
  assert.deepEqual(O.pasteStops("千住1-2-3\n梅田5丁目6-7 ハイツ梅田 202 19-21").lines, ["千住1-2-3", "梅田5丁目6-7 ハイツ梅田 202 19-21"]);
});

test("貼り付け：住所でない行は飛ばし、同じ家は1つにまとめる", () => {
  const r = O.pasteStops("本日の配達\n葛飾区東金町2丁目5-2\nコーポ・アライ\n指定なし\n※置き配不可\n葛飾区金町6丁目2-1 メゾン金町105 18:00-20:00\n葛飾区金町6丁目2-1 メゾン金町105 18:00-20:00");
  assert.deepEqual(r.lines, ["葛飾区東金町2丁目5-2 コーポ・アライ", "葛飾区金町6丁目2-1 メゾン金町105 18-20"]);
  assert.deepEqual(r.unused, ["本日の配達", "※置き配不可"]);
});

test("スクショの文字（空白だらけ・ゴミ記号つき）を読む", () => {
  const out = O.ocrStops("葛飾 区 東金 町 2 丁目 5-2\n\nコー ポ ・ ア ライ\n\n| 指定 な し 骨 中 >\n葛飾 区 東金 町 3 丁目 10-1\n\n| 午前 中 思 中 >\n足立 区 千住 2 丁目 5-10\n\nルポ ゼ F 301\n\n| 19:00-21:00 崩 中 >");
  assert.deepEqual(out, ["葛飾区東金町2丁目5-2 コーポ・アライ", "葛飾区東金町3丁目10-1 午前中", "足立区千住2丁目5-10 ルポゼ F 301 19-21"]);
});

// ---- 順番の計算 ----
function rnd(seed) { return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; }
const START = { lat: 35.775, lng: 139.805 };
function makeStops(n, seed) {
  const r = rnd(seed), wins = [[null, null], [null, null], [480, 720], [840, 960], [960, 1080], [1140, 1260]];
  return Array.from({ length: n }, (_, i) => { const w = wins[Math.floor(r() * wins.length)]; return { lat: 35.75 + r() * 0.05, lng: 139.78 + r() * 0.06, s: w[0], e: w[1] }; });
}

test("全部の家を1回ずつ回る", () => {
  const stops = makeStops(40, 1);
  const res = O.optimize(START, stops, { startMin: 540, timeMs: 400 });
  assert.equal(res.order.length, 40);
  assert.deepEqual([...res.order].sort((a, b) => a - b), stops.map((_, i) => i));
});

test("ルール2：時間指定に遅れない（締切は終わる10分前）", () => {
  for (const seed of [2, 3, 4]) {
    const stops = makeStops(60, seed);
    const res = O.optimize(START, stops, { startMin: 540, timeMs: 600, bufferMin: 10 });
    assert.equal(res.lateCount, 0, "seed " + seed + " で遅れが出た");
    res.rows.forEach(t => { const s = stops[t.index]; if (s.e != null) assert.ok(t.start <= s.e - 10, "締切オーバー"); });
  }
});

test("ルール3：隣の家でも1回ずつ停める時間を数える", () => {
  const a = { lat: 35.775, lng: 139.805, s: null, e: null };
  const res = O.schedule(START, [a, { ...a }], { startMin: 540, hopMin: 1.5 });
  assert.ok(res.rows[1].drive >= 1.5);
});

test("ルール1：午前指定の近くの荷物は午前中に配る", () => {
  const am = { lat: 35.79, lng: 139.83, s: 480, e: 720 };
  const near = { lat: 35.7905, lng: 139.8305, s: null, e: null };
  const far = makeStops(25, 9).map(s => ({ ...s, s: null, e: null, lat: s.lat - 0.02 }));
  const stops = [am, near, ...far];
  const res = O.optimize(START, stops, { startMin: 540, timeMs: 500 });
  const t = res.rows.find(x => x.index === 1);
  assert.ok(t.start <= 720, "午前指定のそばの荷物が昼を過ぎた: " + O.hm(t.start));
});

test("ルール4：帰る場所を決めると最後はその近くで終わる", () => {
  const stops = makeStops(40, 5).map(s => ({ ...s, s: null, e: null }));
  const home = { lat: 35.80, lng: 139.84 };
  const res = O.optimize(START, stops, { startMin: 1080, timeMs: 600, end: home });
  const last = stops[res.order[res.order.length - 1]];
  const avg = stops.reduce((a, s) => a + O.haversineKm(s, home), 0) / stops.length;
  assert.ok(O.haversineKm(last, home) < avg, "最後の家が帰る場所から遠い");
});

test("120件でも2秒以内に終わる", () => {
  const t0 = Date.now();
  O.optimize(START, makeStops(120, 7), { startMin: 540, timeMs: 1200 });
  assert.ok(Date.now() - t0 < 2000);
});
