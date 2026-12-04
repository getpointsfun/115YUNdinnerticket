/**
 * 手機排位頁後台(SeatMobile.gs)
 * ------------------------------------------------------------------
 * 放進報到系統的 Apps Script 專案,新增一個指令碼檔,命名 SeatMobile,貼整份。
 * 另外要:
 *   1. 新增 HTML 檔 seatm(內容 = 同資料夾的 seatm.html,整份貼)
 *   2. Code.gs 要用最新版(doGet 已加 ?page=seatm)
 *   3. (選填)「設定」分頁新增一列:項目 = 排位密碼,值 = 給排位的人用的密碼(不要用報到工作人員密碼)。
 *      不填 = 不用密碼,知道網址的人都能看到名單並改座位。
 *
 * 做的事:手機瀏覽器打開 網址?page=seatm → 輸入排位密碼 → 在場配圖上點桌子、選人排入。
 *   貴賓:寫「名單」桌次欄(票券用公式讀名單,會自動跟著變)。
 *   民眾:寫「民眾來源試算表」的桌次欄,並直接更新「票券」該組的桌次(不用再按 ④ 產生票券)。
 *   每次變動記在「排位操作紀錄」分頁(不是「排位紀錄」,那個分頁是別的功能用的)。
 * 安全:只回傳代號、姓名、單位、類別、桌次、人數;不回傳信箱。桌次只能是「桌位」分頁有的桌號。
 */

var SM_LOG = '排位操作紀錄';

function smApi(pin, action, arg) {
  // 「排位密碼」選填:設定分頁有填才要輸入密碼;沒填 = 知道網址的人都能進(見 README 的風險說明)
  var expected = getSetting_('排位密碼');
  if (expected && String(pin == null ? '' : pin).trim() !== expected) { Utilities.sleep(500); return { ok: false, auth: false, error: pin ? '密碼錯誤' : '請輸入排位密碼' }; }
  arg = arg || {};
  switch (action) {
    case 'ping': return { ok: true };
    case 'data': return smData_();
    case 'assign': { var r_ = withLock_(function () { return smAssign_(arg); }); snapInvalidate_(); return r_; }
    default: return { ok: false, error: '未知操作' };
  }
}

/** 「名單」分頁的來賓 */
function smGuests_() {
  var sh = ss_().getSheetByName(SHEET.GUESTS), out = [];
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().forEach(function (r, i) {
    var c = String(r[0]).trim();
    if (!c) return;
    out.push({ code: c, name: String(r[1]).trim(), org: String(r[2]).trim(), cat: String(r[3]).trim() || '貴賓', table: tableKey_(r[4]), src: 'main', row: i + 2, kind: '貴賓' });
  });
  return out;
}

/** 民眾名冊(可能在另一份試算表):依表頭找欄位,記住列號和「桌次」欄位置 */
function smPublic_() {
  var src = publicSource_(), sh = src.sh;
  if (!sh || sh.getLastRow() < 2) return { sh: sh, cTable: -1, rows: [] };
  var nc = Math.max(sh.getLastColumn(), 7);
  var head = sh.getRange(1, 1, 1, nc).getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
  var col = function (names) { for (var i = 0; i < names.length; i++) { var k = head.indexOf(names[i]); if (k >= 0) return k; } return -1; };
  var cCode = col(['代號', '票號']), cName = col(['姓名']), cOrg = col(['單位']), cTable = col(['桌次']), cStat = col(['狀況', '類別']), cNote = col(['備註', '備注']);
  if (cCode < 0) cCode = 0;
  var at = function (r, c) { return c >= 0 && c < r.length ? String(r[c]).trim() : ''; };
  var rows = [];
  sh.getRange(2, 1, sh.getLastRow() - 1, nc).getValues().forEach(function (r, i) {
    var code = at(r, cCode), name = at(r, cName);
    if (!code || !name) return;   // 沒有姓名的空白 QR 不列入
    rows.push({ code: code, name: name, org: at(r, cOrg), cat: at(r, cStat) || at(r, cNote) || '民眾', table: tableKey_(at(r, cTable)), src: 'pub', row: i + 2, kind: '民眾' });
  });
  return { sh: sh, cTable: cTable, rows: rows };
}

/** 每一組的人數:依「票券」(本人+攜伴);沒有票券的先估:貴賓 1 人,民眾集滿6點/合作商家 2 人、其他 1 人(est=true) */
function smPeople_() {
  var by = {}, dec = {};
  readTickets_().list.forEach(function (t) {
    var k = norm_(t.party);
    if (t.flag === DECLINED_FLAG) { dec[k] = true; return; }
    by[k] = (by[k] || 0) + 1;
  });
  var all = smGuests_().concat(smPublic_().rows);
  return all.map(function (p) {
    var k = norm_(p.code), n = by[k] || 0, est = false;
    if (p.kind === '民眾') { var e = /6\s*點|六點|商家/.test(p.cat) ? 2 : 1; if (n < e) { n = e; est = true; } }
    else if (!n) { n = dec[k] ? 0 : 1; est = !dec[k]; }
    p.size = n; p.est = est;
    return p;
  });
}

function smData_() {
  return { ok: true, tables: readTables_(), people: smPeople_(), at: new Date().getTime() };
}

/**
 * 把一組來賓排到某一桌(table 空白 = 移出座位)。
 * arg: { code, src('main'|'pub'), row, table, from, who, force }
 */
function smAssign_(arg) {
  var code = String(arg.code || '').trim(), key = norm_(code), to = tableKey_(arg.table), who = String(arg.who || '手機排位').slice(0, 30);
  if (!code) return { ok: false, error: '缺少代號' };
  var cell, cur, name;
  if (arg.src === 'pub') {
    var P = smPublic_();
    if (P.cTable < 0) return { ok: false, error: '民眾名冊沒有「桌次」欄,請先在名冊新增一欄「桌次」' };
    var rec = P.rows.filter(function (r) { return norm_(r.code) === key; })[0];
    if (!rec) return { ok: false, error: '民眾名冊找不到 ' + code + '(名冊可能被更動,請重新讀取)' };
    cell = P.sh.getRange(rec.row, P.cTable + 1); cur = rec.table; name = rec.name;
  } else {
    var g = smGuests_().filter(function (r) { return norm_(r.code) === key; })[0];
    if (!g) return { ok: false, error: '名單找不到 ' + code + '(名單可能被更動,請重新讀取)' };
    cell = ss_().getSheetByName(SHEET.GUESTS).getRange(g.row, 5); cur = g.table; name = g.name;
  }
  if (arg.from !== undefined && tableKey_(arg.from) !== cur)
    return { ok: false, conflict: true, current: cur, error: name + ' 剛剛已被改到「' + (cur || '未排座') + '」,請重新讀取後再試' };
  var tables = readTables_(), seats = null;
  if (to) {
    var tb = tables.filter(function (t) { return t.k === to; })[0];
    if (!tb) return { ok: false, error: '沒有這個桌次:' + to };
    seats = tb.seats;
  }
  var people = smPeople_(), me = people.filter(function (p) { return norm_(p.code) === key && p.src === (arg.src === 'pub' ? 'pub' : 'main'); })[0];
  var size = me ? me.size : 1;
  if (to && !arg.force) {
    var used = 0;
    people.forEach(function (p) { if (p.table === to && !(norm_(p.code) === key)) used += p.size; });
    if (used + size > seats) return { ok: false, full: true, seats: seats, used: used, size: size, error: to + ' 桌 ' + seats + ' 席,已有 ' + used + ' 人,再加 ' + size + ' 人會超過 ' + (used + size - seats) + ' 席' };
  }
  if (cur === to) return { ok: true, noop: true, code: code, to: to };
  cell.setNumberFormat('@').setValue(to);
  // 票券:該組沒有公式的桌次格(民眾票券是直接寫入的值)一併更新;貴賓票券用公式讀「名單」,不用動
  var tk = ss_().getSheetByName(SHEET.TICKETS), moved = 0;
  readTickets_().list.forEach(function (t) {
    if (norm_(t.party) !== key || tableKey_(t.table) === to) return;
    var tc = tk.getRange(t.row, 7);
    if (tc.getFormula && tc.getFormula()) return;
    tc.setNumberFormat('@').setValue(to); moved++;
  });
  var lg = ensureSheet_(ss_(), SM_LOG, ['時間', '操作者', '代號', '姓名', '原桌次', '新桌次', '備註']);
  var r = lg.getLastRow() + 1;
  lg.getRange(r, 1, 1, 7).setValues([[new Date(), who, code, name, cur || '(未排座)', to || '(移出座位)', arg.force ? '超過座位仍排入' : '']]);
  lg.getRange(r, 1).setNumberFormat('yyyy/MM/dd HH:mm:ss');
  SpreadsheetApp.flush();
  return { ok: true, code: code, from: cur, to: to, tickets: moved };
}
