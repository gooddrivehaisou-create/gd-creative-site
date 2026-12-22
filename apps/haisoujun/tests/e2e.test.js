// 配達順ナビ：スマホの画面で一通り操作するテスト（Playwright）
//   node --test apps/haisoujun/tests/e2e.test.js
// 住所検索（国土地理院）と地図の画像はテスト用の答えに差しかえる。LEAFLET_DIR を決めると地図の部品も手元のを使う
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "../../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".gs": "text/plain" };
let server, base, browser;

test.before(async () => {
  server = http.createServer((req, res) => {
    let f = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": (TYPES[path.extname(f)] || "application/octet-stream") + "; charset=utf-8" });
    fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  base = "http://127.0.0.1:" + server.address().port + "/apps/haisoujun/";
  browser = await chromium.launch();
});
test.after(async () => { await browser.close(); server.close(); });

async function open(opts = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, locale: "ja-JP",
    geolocation: { latitude: 35.775, longitude: 139.805 }, permissions: ["geolocation", "clipboard-read", "clipboard-write"],
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  p.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  if (process.env.LEAFLET_DIR) await p.route("https://cdnjs.cloudflare.com/**", r => r.fulfill({ path: path.join(process.env.LEAFLET_DIR, r.request().url().endsWith(".css") ? "leaflet.css" : "leaflet.js") }));
  await p.route(/fonts\.googleapis|fonts\.gstatic|cyberjapandata/, r => r.fulfill({ status: 404 }));
  // 住所検索：住所の文字から決まった場所を返す（同じ住所なら同じ場所）
  await p.route(/msearch\.gsi\.go\.jp/, r => {
    const q = new URL(r.request().url()).searchParams.get("q") || "";
    if (/みつからない/.test(q)) return r.fulfill({ json: [] });
    let h = 0; for (const c of q) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    r.fulfill({ json: [{ geometry: { coordinates: [139.78 + (h % 1000) / 1000 * 0.05, 35.76 + ((h >> 10) % 1000) / 1000 * 0.035] }, properties: { title: q } }] });
  });
  if (opts.seed) { await p.goto(base); await p.evaluate(s => localStorage.setItem("gd-haisoujun", JSON.stringify(s)), opts.seed); }
  await p.goto(base);
  await p.waitForFunction(() => window.L && window.HaisoOpt);
  return { p, ctx, errors };
}
const state = p => p.evaluate(() => JSON.parse(localStorage.getItem("gd-haisoujun") || "null"));
async function paste(p, text) {
  await p.evaluate(t => navigator.clipboard.writeText(t), text);
  await p.evaluate(() => { document.getElementById("addStatus").textContent = ""; });
  await p.click("#pasteBtn");
  await p.waitForFunction(() => !document.getElementById("pasteBtn").disabled && document.getElementById("addStatus").textContent && !/探しています/.test(document.getElementById("addStatus").textContent), null, { timeout: 20000 });
  return p.textContent("#addStatus");
}

test("コピペで置く → 順番 → 完了・不在 → 読み込み直しても残る", async () => {
  const { p, ctx, errors } = await open();
  await p.click("#gpsBtn");
  let msg = await paste(p, "葛飾区東金町２丁目５-２\nコーポ・アライ\n指定なし");
  assert.match(msg, /コーポ・アライ」を置きました/);
  msg = await paste(p, "葛飾区東金町２丁目５-２\nコーポ・アライ\n指定なし");
  assert.match(msg, /もう置いてある/);
  const lines = [];
  for (let i = 0; i < 12; i++) lines.push(`葛飾区東金町${i % 5 + 1}丁目${i + 3}-${i + 1}` + ["", " 午前中", " 14-16", "", " 19-21"][i % 5]);
  lines.push("葛飾区みつからない町1-1-1");
  msg = await paste(p, "本日の配達\n" + lines.join("\n"));
  assert.match(msg, /12件を地図に置きました/);
  assert.match(msg, /見つからなかった1件/);
  assert.equal(await p.inputValue("#paste"), "葛飾区みつからない町1-1-1");
  let s = await state(p);
  assert.equal(s.stops.length, 13);
  assert.deepEqual([s.stops[2].s, s.stops[2].e], [480, 720]);

  await p.evaluate(() => { document.getElementById("startTime").value = "09:00"; });
  await p.click("#optBtn");
  await p.waitForSelector("#resultCard:not([hidden])");
  await p.waitForFunction(() => document.querySelectorAll("#route li").length === 13, null, { timeout: 10000 });
  assert.match(await p.textContent("#nextBox"), /ヨシ/);
  s = await state(p);
  assert.equal(s.plan.ids.length, 13);
  assert.equal(new Set(s.plan.ids).size, 13);

  const first = s.plan.ids[0];
  await p.click("#nextBox [data-mark=done]");
  await p.click("#nextBox [data-mark=absent]");
  s = await state(p);
  assert.equal(s.stops.find(x => x.id === first).status, "done");
  assert.equal(s.stops.filter(x => x.status === "absent").length, 1);

  await p.reload(); await p.waitForFunction(() => window.L);
  s = await state(p);
  assert.equal(s.stops.filter(x => x.status === "done").length, 1);
  assert.ok(await p.isVisible("#resultCard"));
  assert.deepEqual(errors, []);
  await ctx.close();
});

const SEED = () => ({
  start: { lat: 35.775, lng: 139.805, label: "x" }, seq: 7, plan: null, day: undefined,
  cfg: { base: null, home: null, returnAt: 1080, buffer: 10 },
  stops: Array.from({ length: 6 }, (_, k) => ({ id: k + 1, address: "葛飾区東金町2-" + (k + 1) + "-1", name: "", memo: "", lat: 35.772 + k * 0.002, lng: 139.80 + (k % 3) * 0.004, s: null, e: null, status: "todo" })),
});

test("ピンを押して時間指定・建物名・メモを入れる", async () => {
  const { p, ctx, errors } = await open({ seed: SEED() });
  await p.locator("#map").scrollIntoViewIfNeeded();
  await p.locator(".leaflet-marker-icon").nth(2).click();
  await p.waitForSelector(".pop");
  await p.fill('.pop [data-f="name"]', "コーポ・アライ101");
  await p.fill('.pop [data-f="memo"]', "手前の家と間違えやすい");
  await p.click(".pop [data-save]");
  let s = await state(p);
  await p.locator(".leaflet-marker-icon").nth(2).click();
  await p.waitForSelector(".pop");
  await p.click('.pop [data-slot="3"]');
  s = await state(p);
  assert.equal(s.stops.filter(x => x.s === 840 && x.e === 960).length, 1);
  const m = s.stops.find(x => x.memo);
  assert.equal(m.memo, "手前の家と間違えやすい");
  assert.equal(m.name, "コーポ・アライ101");
  assert.deepEqual([m.s, m.e], [840, 960]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("次の日に開くと片づけの案内が出る", async () => {
  const seed = SEED(); seed.day = "2000-1-1"; seed.stops[0].status = "done"; seed.stops[1].status = "absent";
  const { p, ctx, errors } = await open({ seed });
  await p.waitForSelector("#dayBox:not([hidden])");
  await p.click("#dayKeep");
  const s = await state(p);
  assert.equal(s.stops.length, 5);
  assert.ok(s.stops.every(x => x.status === "todo"));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("画面のエラーは不具合として記録される（住所は消して）", async () => {
  const { p, ctx } = await open();
  await p.evaluate(() => setTimeout(() => { throw new Error("テスト 足立区千住1-2-3 で失敗"); }));
  await p.waitForTimeout(300);
  const log = await p.evaluate(() => JSON.parse(localStorage.getItem("gd-haisoujun-errors")));
  assert.equal(log.list.length, 1);
  assert.equal(log.list[0].kind, "error");
  assert.doesNotMatch(log.list[0].msg, /1-2-3/);
  await ctx.close();
});
