// 配達順ナビ：外のサービスがいつも通り動いているかの確認（毎日GitHubで自動実行）
//   node --test apps/haisoujun/tests/live.test.js
// アプリの中身が正しくても、住所検索や地図の部品の側が変わると使えなくなるため
const test = require("node:test");
const assert = require("node:assert/strict");

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url, { headers: { "User-Agent": "haisoujun-check" } }); if (r.status < 500) return r; } catch (e) { if (i === 2) throw e; }
    await new Promise(r => setTimeout(r, 2000 * (i + 1)));
  }
  return fetch(url);
}
function km(a, b) { const R = 6371, t = Math.PI / 180, x = (b.lng - a.lng) * t * Math.cos((a.lat + b.lat) / 2 * t), y = (b.lat - a.lat) * t; return R * Math.hypot(x, y); }

// 実在する公共施設の住所で、場所がずれずに返ってくるか
const PLACES = [
  { q: "東京都足立区中央本町1-17-1", lat: 35.7750, lng: 139.8045 }, // 足立区役所
  { q: "東京都葛飾区立石5-13-1", lat: 35.7433, lng: 139.8472 },     // 葛飾区役所
];
for (const pl of PLACES) {
  test("住所検索（国土地理院）：" + pl.q, async () => {
    const r = await get("https://msearch.gsi.go.jp/address-search/AddressSearch?q=" + encodeURIComponent(pl.q));
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.ok(Array.isArray(j) && j.length, "答えが空");
    const [lng, lat] = j[0].geometry.coordinates;
    const d = km({ lat, lng }, pl);
    assert.ok(d < 1, "場所が " + d.toFixed(2) + "km ずれている");
  });
}

const URLS = [
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css",
  "https://cyberjapandata.gsi.go.jp/xyz/std/14/14554/6446.png",
  "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js",
  "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js",
  "https://cdn.jsdelivr.net/npm/@tesseract.js-data/jpn@1.0.0/4.0.0_best_int/jpn.traineddata.gz",
  "https://gooddrivehaisou-create.github.io/gd-creative-site/apps/haisoujun/",
];
for (const u of URLS) {
  test("読み込めるか：" + u.replace(/^https:\/\//, ""), async () => {
    const r = await get(u);
    assert.equal(r.status, 200);
  });
}
