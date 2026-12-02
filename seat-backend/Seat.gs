/**
 * 座位排位後台(給對方單位排座位)
 * ------------------------------------------------------------------
 * 放進報到系統的 Apps Script 專案,新增一個檔案叫 Seat(Seat.gs)。
 * 另外要:
 *   1. 新增 HTML 檔 seat(內容 = seat-backend/seat.html)
 *   2. Code.gs 的 doGet 加一行,讓 ?page=seat 開排位頁(見 DOGET.patch)
 *   3. 「設定」分頁新增一列:項目 = 排位密碼,值 = 要給對方單位的密碼
 *
 * 運作:對方在地圖上把來賓放到某一桌 → 這裡直接改「名單」分頁的桌次欄,
 *       並同步「票券」分頁同一組(本人+攜伴)的桌次 → 報到系統本來就讀同一份,不需要另外同步。
 *       每一次變動寫進「排位紀錄」分頁(誰、何時、從哪桌到哪桌)。
 *
 * 範圍:只處理「名單」分頁(貴賓/來賓)。民眾名冊(可能在另一份試算表)不在這裡改,
 *       也不會傳到排位頁(不含信箱等個資)。
 */

var SEAT_LOG_SHEET = '排位紀錄';
var SEAT_REV_KEY = 'SEAT_REV';

function seatRev_() { return parseInt(PropertiesService.getScriptProperties().getProperty(SEAT_REV_KEY) || '0', 10); }
function seatBump_() { var n = seatRev_() + 1; PropertiesService.getScriptProperties().setProperty(SEAT_REV_KEY, String(n)); return n; }

/** 排位網頁唯一入口:要帶「排位密碼」(「設定」分頁),和報到工作人員密碼分開 */
function seatApi(pin, action, arg) {
  var expected = getSetting_('排位密碼');
  if (!expected) return { ok: false, auth: false, error: '尚未設定「排位密碼」(請在「設定」分頁新增一列:項目=排位密碼)' };
  if (String(pin == null ? '' : pin).trim() !== expected) return { ok: false, auth: false, error: '密碼錯誤' };
  arg = arg || {};
  switch (action) {
    case 'ping':
    case 'rev': return { ok: true, rev: seatRev_() };
    case 'data': return seatData_();
    case 'assign': return withLock_(function () { return seatAssign_(arg); });
    default: return { ok: false, error: '未知操作' };
  }
}

/** 「名單」分頁的來賓(只取代號、姓名、單位、類別、桌次) */
function seatGuestRows_() {
  var sh = ss_().getSheetByName(SHEET.GUESTS), out = [];
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().forEach(function (r, i) {
    var c = String(r[0]).trim();
    if (!c) return;
    out.push({ row: i + 2, code: c, name: String(r[1]).trim(), org: String(r[2]).trim(), type: String(r[3]).trim(), table: tableKey_(r[4]) });
  });
  return out;
}

/** 每一組的人數:依「票券」分頁(本人+攜伴);還沒建票的來賓先當 1 人(est=true) */
function seatSizes_() {
  var by = {}, declined = {};
  readTickets_().list.forEach(function (t) {
    var k = norm_(t.party);
    if (t.flag === DECLINED_FLAG) { declined[k] = true; return; }
    by[k] = (by[k] || 0) + 1;
  });
  return { by: by, declined: declined };
}

function seatData_() {
  var tables = readTables_(), sizes = seatSizes_(), people = seatGuestRows_().map(function (g) {
    var k = norm_(g.code), n = sizes.by[k];
    return { code: g.code, name: g.name, org: g.org, type: g.type, table: g.table,
      size: n || (sizes.declined[k] ? 0 : 1), est: !n && !sizes.declined[k], declined: !!sizes.declined[k] };
  });
  return { ok: true, rev: seatRev_(), tables: tables, people: people, at: new Date().getTime() };
}

/**
 * 把一組來賓排到某一桌(table 空白 = 移出座位)。
 * arg: { code, table, from, who, force }
 *   from  = 畫面上看到的原桌次;和試算表現在的不同 → 回傳 conflict(別人剛改過),不覆蓋
 *   force = 超過座位數仍要排(預設擋下,畫面會問使用者)
 */
function seatAssign_(arg) {
  var code = String(arg.code || '').trim(), to = tableKey_(arg.table), who = String(arg.who || '對方單位').slice(0, 30);
  if (!code) return { ok: false, error: '缺少來賓代號' };
  var rows = seatGuestRows_(), key = norm_(code);
  var me = rows.filter(function (g) { return norm_(g.code) === key; })[0];
  if (!me) return { ok: false, error: '找不到這位來賓(代號 ' + code + ')' };
  if (arg.from !== undefined && tableKey_(arg.from) !== me.table)
    return { ok: false, conflict: true, current: me.table, rev: seatRev_(), error: '這位來賓剛剛已被改到「' + (me.table || '未排座') + '」,畫面已更新,請再試一次' };
  var sizes = seatSizes_(), size = sizes.by[key] || (sizes.declined[key] ? 0 : 1);
  if (to) {
    var tbl = readTables_().filter(function (t) { return t.k === to; })[0];
    if (!tbl) return { ok: false, error: '沒有這個桌次:' + to };
    var used = 0;
    rows.forEach(function (g) { if (g.table === to && norm_(g.code) !== key) used += sizes.by[norm_(g.code)] || (sizes.declined[norm_(g.code)] ? 0 : 1); });
    if (used + size > tbl.seats && !arg.force)
      return { ok: false, full: true, seats: tbl.seats, used: used, size: size, error: to + ' 桌 ' + tbl.seats + ' 席,已有 ' + used + ' 人,再加 ' + size + ' 人會超過 ' + (used + size - tbl.seats) + ' 席' };
  }
  if (me.table === to) return { ok: true, noop: true, rev: seatRev_() };
  var ss = ss_(), g = ss.getSheetByName(SHEET.GUESTS);
  g.getRange(me.row, 5).setNumberFormat('@').setValue(to);
  var tk = ss.getSheetByName(SHEET.TICKETS), t = readTickets_(), moved = 0;
  t.list.forEach(function (x) { if (norm_(x.party) === key && tableKey_(x.table) !== to) { tk.getRange(x.row, 7).setNumberFormat('@').setValue(to); moved++; } });
  var lg = ensureSheet_(ss, SEAT_LOG_SHEET, ['時間', '操作者', '代號', '姓名', '原桌次', '新桌次', '備註']);
  var r = lg.getLastRow() + 1;
  lg.getRange(r, 1, 1, 7).setValues([[new Date(), who, me.code, me.name, me.table || '(未排座)', to || '(移出座位)', arg.force ? '超過座位仍排入' : '']]);
  lg.getRange(r, 1).setNumberFormat('yyyy/MM/dd HH:mm:ss');
  var rev = seatBump_();
  return { ok: true, rev: rev, code: me.code, from: me.table, to: to, tickets: moved };
}
