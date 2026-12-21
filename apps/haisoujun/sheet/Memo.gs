/**
 * 配達順ナビ → 誤配メモの共有（Google Apps Script）
 *
 * 使い方（くわしくは同じフォルダの index.html の手順）：
 *  1. https://script.google.com で「新しいプロジェクト」を作る
 *  2. このファイルの中身を全部貼りつけて保存（書きかえる所はありません）
 *  3. 「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」
 *     実行するユーザー：自分 ／ アクセスできるユーザー：全員 → 「デプロイ」→ 承認
 *  4. 表示された「ウェブアプリのURL」をブラウザで開く
 *     → Googleドライブに「誤配メモ（配達順ナビ）」というスプレッドシートが自動でできる
 *     このURLを apps/config.js の GD_MEMO.url に入れる
 *
 * 会社コードはいりません。そのかわり、アプリに返すのは
 * 「住所を暗号化したキー・建物名・メモ・書いた人」だけで、住所や位置は返しません
 * （住所はこのスプレッドシートにだけ残り、管理者が見られます）。
 * 料金はかかりません（Googleの無料枠で動きます）。
 */

const SHEET = '誤配メモ';
const HEAD = ['キー', '住所', '建物名・名前', 'メモ', '緯度', '経度', '書いた人', '更新日時'];

// メモを保存する（memo と name が空なら、その家のメモを消す）
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    const m = d.memo || {};
    if (!/^[0-9a-f]{64}$/.test(String(m.key || ''))) return out_({ ok: false, error: 'bad_memo' });
    const s = sheet_();
    remove_(s, m.key);
    if (m.memo || m.name) {
      s.appendRow([m.key, m.address, m.name, m.memo, Number(m.lat) || '', Number(m.lng) || '', m.by, m.at].map(safe_));
    }
    return out_({ ok: true });
  } catch (err) {
    return out_({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

// みんなのメモを読む。ブラウザでURLを開くと動作確認にもなる（初回はスプレッドシートを作る）
function doGet() {
  const s = sheet_();
  const last = s.getLastRow();
  const rows = last > 1 ? s.getRange(2, 1, last - 1, HEAD.length).getValues() : [];
  return out_({
    ok: true, app: 'haisou-memo',
    memos: rows.filter(function (r) { return r[0]; }).map(function (r) {
      return { key: String(r[0]), name: String(r[2]), memo: String(r[3]), by: String(r[6]), at: String(r[7]) };
    }),
  });
}

function sheet_() {
  const props = PropertiesService.getScriptProperties();
  let ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) {}
  if (!ss) {
    const id = props.getProperty('SHEET_ID');
    if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) {} }
  }
  if (!ss) {
    ss = SpreadsheetApp.create('誤配メモ（配達順ナビ）');
    props.setProperty('SHEET_ID', ss.getId());
  }
  let s = ss.getSheetByName(SHEET);
  if (!s) {
    s = ss.insertSheet(SHEET);
    s.appendRow(HEAD);
    s.setFrozenRows(1);
    s.getRange(1, 1, 1, HEAD.length).setFontWeight('bold').setBackground('#fbf0d9');
  }
  return s;
}

function remove_(s, key) {
  const last = s.getLastRow();
  if (last < 2) return;
  const keys = s.getRange(2, 1, last - 1, 1).getValues();
  for (let i = keys.length - 1; i >= 0; i--) if (keys[i][0] === key) s.deleteRow(i + 2);
}

// 「=」などで始まる文字を数式として扱わせない。長すぎる文字は切る
function safe_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return v;
  const t = String(v).slice(0, 300);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
